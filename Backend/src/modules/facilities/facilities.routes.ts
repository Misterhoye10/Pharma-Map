import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ok, okList, parsePagination } from '../../lib/response.js';
import { ForbiddenError, NotFoundError } from '../../lib/errors.js';
import {
  requireAuth,
  requireGlobalRole,
  resolveAuthorizedFacility,
} from '../../middleware/auth.js';

export const facilitiesRouter = Router();

const createFacilitySchema = z.object({
  name: z.string().trim().min(2),
  type: z.string().trim().min(2),
  address: z.string().trim().min(3),
  country: z.string().trim().min(2),
  region: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  timezone: z.string().trim().default('UTC'),
});

const verifySchema = z.object({
  verificationStatus: z.enum(['pending', 'verified', 'rejected', 'suspended']),
  verificationNotes: z.string().trim().optional(),
});

const addMemberSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  role: z.enum([
    'admin',
    'facility_manager',
    'stock_officer',
    'procurement_officer',
    'provider',
  ]),
});

facilitiesRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const input = createFacilitySchema.parse(req.body);
    const userId = req.user!.id;

    const facility = await prisma.$transaction(async (tx) => {
      const created = await tx.facility.create({
        data: {
          ...input,
          verificationStatus: 'pending',
        },
      });

      await tx.facilityMember.create({
        data: {
          userId,
          facilityId: created.id,
          role: 'facility_manager',
          status: 'active',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          facilityId: created.id,
          action: 'facility.registered',
          entity: 'Facility',
          entityId: created.id,
        },
      });

      return created;
    });

    ok(res, facility, 201);
  } catch (err) {
    next(err);
  }
});

facilitiesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const isAdminOrReviewer =
      req.user!.globalRole === 'admin' || req.user!.globalRole === 'verification_reviewer';

    const where = isAdminOrReviewer
      ? {}
      : { id: { in: req.user!.facilities.map((f) => f.facilityId) } };

    const [items, total] = await Promise.all([
      prisma.facility.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { name: 'asc' },
      }),
      prisma.facility.count({ where }),
    ]);

    okList(res, items, { page, pageSize, total });
  } catch (err) {
    next(err);
  }
});

facilitiesRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const facilityId = req.params.id;
    const isAdminOrReviewer =
      req.user!.globalRole === 'admin' || req.user!.globalRole === 'verification_reviewer';
    if (!isAdminOrReviewer) {
      resolveAuthorizedFacility(req, facilityId);
    }

    const facility = await prisma.facility.findUnique({
      where: { id: facilityId },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
      },
    });
    if (!facility) throw new NotFoundError('Facility not found');

    ok(res, facility);
  } catch (err) {
    next(err);
  }
});

facilitiesRouter.patch(
  '/:id/verification',
  requireAuth,
  requireGlobalRole(['admin', 'verification_reviewer']),
  async (req, res, next) => {
    try {
      const input = verifySchema.parse(req.body);
      const facility = await prisma.$transaction(async (tx) => {
        const updated = await tx.facility.update({
          where: { id: req.params.id },
          data: {
            verificationStatus: input.verificationStatus,
            verificationNotes: input.verificationNotes,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: req.user!.id,
            facilityId: updated.id,
            action: `facility.verification.${input.verificationStatus}`,
            entity: 'Facility',
            entityId: updated.id,
            metadata: { notes: input.verificationNotes ?? null },
          },
        });

        return updated;
      });

      ok(res, facility);
    } catch (err) {
      next(err);
    }
  },
);

facilitiesRouter.post('/:id/members', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(req, req.params.id, [
      'admin',
      'facility_manager',
    ]);
    const input = addMemberSchema.parse(req.body);

    const targetUser = await prisma.user.findUnique({ where: { email: input.email } });
    if (!targetUser) {
      throw new NotFoundError('No registered user found with that email');
    }

    if (req.user!.globalRole !== 'admin' && input.role === 'admin') {
      throw new ForbiddenError('Only platform admins can assign admin facility role');
    }

    const membership = await prisma.facilityMember.upsert({
      where: { userId_facilityId: { userId: targetUser.id, facilityId } },
      update: { role: input.role, status: 'active' },
      create: {
        userId: targetUser.id,
        facilityId,
        role: input.role,
        status: 'active',
      },
    });

    ok(res, membership, 201);
  } catch (err) {
    next(err);
  }
});
