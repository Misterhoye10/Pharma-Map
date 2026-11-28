import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ok, okList, parsePagination } from '../../lib/response.js';
import { ConflictError, ForbiddenError } from '../../lib/errors.js';
import { requireAuth } from '../../middleware/auth.js';

export const medicinesRouter = Router();

const CATALOGUE_WRITE_ROLES = ['admin', 'facility_manager', 'stock_officer'] as const;

const optionalNonEmpty = z
  .string()
  .trim()
  .transform((v) => (v === '' ? undefined : v))
  .optional();

const createMedicineSchema = z.object({
  genericName: z.string().trim().min(2),
  brand: optionalNonEmpty,
  strength: z.string().trim().min(1),
  dosageForm: z.string().trim().min(2),
  unit: z.string().trim().min(1),
  productCode: optionalNonEmpty,
});

medicinesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);

    const where = search
      ? {
          OR: [
            { genericName: { contains: search, mode: 'insensitive' as const } },
            { brand: { contains: search, mode: 'insensitive' as const } },
            { strength: { contains: search, mode: 'insensitive' as const } },
            { productCode: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      prisma.medicine.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ genericName: 'asc' }, { strength: 'asc' }],
      }),
      prisma.medicine.count({ where }),
    ]);

    okList(res, items, { page, pageSize, total });
  } catch (err) {
    next(err);
  }
});

medicinesRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const canWriteCatalogue =
      req.user!.globalRole === 'admin' ||
      req.user!.facilities.some((f) =>
        (CATALOGUE_WRITE_ROLES as readonly string[]).includes(f.role),
      );
    if (!canWriteCatalogue) {
      throw new ForbiddenError(
        'Only stock officers, facility managers, or admins can add medicines to the catalogue',
      );
    }

    const input = createMedicineSchema.parse(req.body);

    const duplicate = await prisma.medicine.findFirst({
      where: {
        genericName: { equals: input.genericName, mode: 'insensitive' },
        strength: { equals: input.strength, mode: 'insensitive' },
        dosageForm: { equals: input.dosageForm, mode: 'insensitive' },
        unit: { equals: input.unit, mode: 'insensitive' },
        ...(input.brand
          ? { brand: { equals: input.brand, mode: 'insensitive' } }
          : { OR: [{ brand: null }, { brand: '' }] }),
      },
    });
    if (duplicate) {
      throw new ConflictError('This medicine is already in the catalogue.');
    }

    const medicine = await prisma.$transaction(async (tx) => {
      const created = await tx.medicine.create({ data: input });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'medicine.created',
          entity: 'Medicine',
          entityId: created.id,
        },
      });
      return created;
    });
    ok(res, medicine, 201);
  } catch (err) {
    next(err);
  }
});
