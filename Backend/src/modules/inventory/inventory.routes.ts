import { Router } from 'express';
import { z } from 'zod';
import type { BatchStatus, TransactionType } from '@prisma/client';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { ok, okList, parsePagination } from '../../lib/response.js';
import {
  computeDaysToExpiry,
  computeUsableQuantity,
  deriveBatchStatus,
  formatDateYMD,
} from '../../lib/calculations.js';
import { NotFoundError, ValidationError } from '../../lib/errors.js';
import { requireAuth, resolveAuthorizedFacility } from '../../middleware/auth.js';

export const inventoryRouter = Router();

const STOCK_MUTATION_ROLES = ['admin', 'facility_manager', 'stock_officer'] as const;

const createBatchSchema = z.object({
  facilityId: z.string().min(1).optional(),
  medicineId: z.string().min(1),
  batchNumber: z.string().trim().min(1),
  quantity: z.number().int().positive('Quantity must be above 0'),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  unitCost: z.number().nonnegative().optional(),
  reference: z.string().trim().optional(),
});

const createTransactionSchema = z.object({
  type: z.enum(['received', 'dispensed', 'adjusted', 'damaged', 'expired', 'transferred']),
  quantityDelta: z.number().int().refine((n) => n !== 0, 'quantityDelta cannot be 0'),
  reason: z.string().trim().min(2, 'Reason is required for stock changes'),
  reference: z.string().trim().optional(),
});

function formatMedicineDisplay(m: { genericName: string; strength: string; brand: string | null }) {
  return `${m.genericName} ${m.strength}`;
}

function serializeBatch(
  b: {
    id: string;
    facilityId: string;
    medicineId: string;
    batchNumber: string;
    quantity: number;
    quarantinedQuantity: number;
    damagedQuantity: number;
    reservedQuantity: number;
    expiryDate: Date;
    unitCost: number | null;
    status: BatchStatus;
    createdAt: Date;
    updatedAt: Date;
    medicine: { genericName: string; brand: string | null; strength: string; unit: string };
  },
  now = new Date(),
) {
  const effectiveStatus = deriveBatchStatus(b, now);
  return {
    id: b.id,
    facilityId: b.facilityId,
    medicineId: b.medicineId,
    medicineName: formatMedicineDisplay(b.medicine),
    unit: b.medicine.unit,
    batchNumber: b.batchNumber,
    quantity: b.quantity,
    usableQuantity: computeUsableQuantity({ ...b, status: effectiveStatus }, now),
    quarantinedQuantity: b.quarantinedQuantity,
    damagedQuantity: b.damagedQuantity,
    reservedQuantity: b.reservedQuantity,
    expiryDate: formatDateYMD(b.expiryDate),
    daysToExpiry: computeDaysToExpiry(b.expiryDate, now),
    unitCost: b.unitCost,
    status: effectiveStatus,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

inventoryRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
    );
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);

    const [batches, total] = await Promise.all([
      prisma.inventoryBatch.findMany({
        where: { facilityId },
        include: {
          medicine: { select: { genericName: true, brand: true, strength: true, unit: true } },
        },
        skip,
        take: pageSize,
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
      }),
      prisma.inventoryBatch.count({ where: { facilityId } }),
    ]);

    const now = new Date();
    okList(
      res,
      batches.map((b) => serializeBatch(b, now)),
      { page, pageSize, total },
    );
  } catch (err) {
    next(err);
  }
});

async function buildFacilityAlerts(facilityId: string, windowDays: number) {
  const now = new Date();
  const [facility, batches, policies] = await Promise.all([
    prisma.facility.findUnique({
      where: { id: facilityId },
      select: { id: true, lastInventoryAt: true, updatedAt: true },
    }),
    prisma.inventoryBatch.findMany({
      where: { facilityId },
      include: {
        medicine: { select: { id: true, genericName: true, brand: true, strength: true, unit: true } },
      },
      orderBy: { expiryDate: 'asc' },
    }),
    prisma.stockPolicy.findMany({
      where: { facilityId },
      include: {
        medicine: { select: { id: true, genericName: true, brand: true, strength: true, unit: true } },
      },
    }),
  ]);

  if (!facility) throw new NotFoundError('Facility not found');

  const medicineMap = new Map<
    string,
    { medicineId: string; name: string; unit: string; minStock: number; usableQuantity: number }
  >();

  for (const policy of policies) {
    medicineMap.set(policy.medicineId, {
      medicineId: policy.medicineId,
      name: formatMedicineDisplay(policy.medicine),
      unit: policy.medicine.unit,
      minStock: policy.minStock,
      usableQuantity: 0,
    });
  }

  const expiring: Array<{
    batchId: string;
    batchNumber: string;
    medicineName: string;
    quantity: number;
    expiryDate: string;
    daysToExpiry: number;
  }> = [];

  const expired: typeof expiring = [];

  for (const batch of batches) {
    const effectiveStatus = deriveBatchStatus(batch, now);
    const usable = computeUsableQuantity({ ...batch, status: effectiveStatus }, now);
    const daysToExpiry = computeDaysToExpiry(batch.expiryDate, now);
    const medicineName = formatMedicineDisplay(batch.medicine);

    const existing = medicineMap.get(batch.medicineId);
    if (existing) {
      existing.usableQuantity += usable;
    } else {
      medicineMap.set(batch.medicineId, {
        medicineId: batch.medicineId,
        name: medicineName,
        unit: batch.medicine.unit,
        minStock: 0,
        usableQuantity: usable,
      });
    }

    if (batch.quantity > 0) {
      const alertEntry = {
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        medicineName,
        quantity: batch.quantity,
        value:
          batch.unitCost !== null ? Number((batch.quantity * batch.unitCost).toFixed(2)) : null,
        expiryDate: formatDateYMD(batch.expiryDate),
        daysToExpiry,
      };
      if (daysToExpiry <= 0 || effectiveStatus === 'expired') {
        expired.push(alertEntry);
      } else if (daysToExpiry <= windowDays) {
        expiring.push(alertEntry);
      }
    }
  }

  const allMedicines = Array.from(medicineMap.values());
  const lowStock = allMedicines.filter(
    (m) => m.minStock > 0 && m.usableQuantity < m.minStock,
  );

  return {
    trackedMedicines: allMedicines.length,
    lowStock,
    expiring,
    expired,
    lastUpdatedAt: (facility.lastInventoryAt ?? facility.updatedAt).toISOString(),
  };
}

inventoryRouter.get('/alerts', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
    );
    const windowDays = Number(req.query.days ?? env.expiryAlertDays);
    const alerts = await buildFacilityAlerts(
      facilityId,
      Number.isFinite(windowDays) && windowDays > 0 ? windowDays : env.expiryAlertDays,
    );
    ok(res, alerts);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/expiring', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
    );
    const windowDays = Number(req.query.days ?? env.expiryAlertDays);
    const alerts = await buildFacilityAlerts(
      facilityId,
      Number.isFinite(windowDays) && windowDays > 0 ? windowDays : env.expiryAlertDays,
    );
    ok(res, { expiring: alerts.expiring, expired: alerts.expired });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/low-stock', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
    );
    const alerts = await buildFacilityAlerts(facilityId, env.expiryAlertDays);
    ok(res, alerts.lowStock);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/batches', requireAuth, async (req, res, next) => {
  try {
    const input = createBatchSchema.parse(req.body);
    const facilityId = resolveAuthorizedFacility(req, input.facilityId, [
      ...STOCK_MUTATION_ROLES,
    ]);

    const medicine = await prisma.medicine.findUnique({ where: { id: input.medicineId } });
    if (!medicine) throw new NotFoundError('Medicine not found in catalogue');

    const expiryDate = new Date(`${input.expiryDate}T00:00:00.000Z`);
    const now = new Date();
    if (computeDaysToExpiry(expiryDate, now) <= 0) {
      throw new ValidationError('Expiry date must be after today', {
        expiryDate: 'Must be after today',
      });
    }

    const existingBatch = await prisma.inventoryBatch.findFirst({
      where: {
        facilityId,
        medicineId: input.medicineId,
        batchNumber: { equals: input.batchNumber, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existingBatch) {
      throw new ValidationError('This batch is already recorded', {
        batchNumber: 'This batch is already recorded',
      });
    }

    const reference = input.reference && input.reference.length > 0 ? input.reference : undefined;
    const initialStatus: BatchStatus = 'available';

    const batch = await prisma.$transaction(async (tx) => {
      const created = await tx.inventoryBatch.create({
        data: {
          facilityId,
          medicineId: input.medicineId,
          batchNumber: input.batchNumber,
          quantity: input.quantity,
          expiryDate,
          unitCost: input.unitCost,
          status: initialStatus,
        },
        include: {
          medicine: { select: { genericName: true, brand: true, strength: true, unit: true } },
        },
      });

      await tx.inventoryTransaction.create({
        data: {
          batchId: created.id,
          actorId: req.user!.id,
          type: 'received',
          quantityDelta: input.quantity,
          reason: 'Initial batch receipt',
          reference: reference ?? input.batchNumber,
        },
      });

      await tx.facility.update({
        where: { id: facilityId },
        data: { lastInventoryAt: now },
      });

      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          facilityId,
          action: 'inventory.batch.created',
          entity: 'InventoryBatch',
          entityId: created.id,
          metadata: { batchNumber: input.batchNumber, quantity: input.quantity },
        },
      });

      return created;
    });

    ok(res, serializeBatch(batch, now), 201);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/batches/:id', requireAuth, async (req, res, next) => {
  try {
    const batch = await prisma.inventoryBatch.findUnique({
      where: { id: req.params.id },
      include: {
        medicine: { select: { genericName: true, brand: true, strength: true, unit: true } },
        transactions: {
          orderBy: { createdAt: 'desc' },
          include: { actor: { select: { id: true, name: true } } },
        },
      },
    });
    if (!batch) throw new NotFoundError('Inventory batch not found');

    resolveAuthorizedFacility(req, batch.facilityId);

    const serialized = serializeBatch(batch);
    ok(res, {
      ...serialized,
      transactions: batch.transactions.map((t) => ({
        id: t.id,
        batchId: t.batchId,
        type: t.type,
        quantityDelta: t.quantityDelta,
        reason: t.reason,
        reference: t.reference,
        actor: t.actor.name,
        createdAt: t.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

function validateTransactionSign(type: TransactionType, delta: number) {
  if (type === 'received' && delta <= 0) {
    throw new ValidationError('Received transaction must have a positive quantityDelta', {
      quantityDelta: 'Must be above 0 for received stock',
    });
  }
  if (
    (type === 'dispensed' || type === 'damaged' || type === 'expired' || type === 'transferred') &&
    delta >= 0
  ) {
    throw new ValidationError(`${type} transaction must have a negative quantityDelta`, {
      quantityDelta: `Must be negative for ${type}`,
    });
  }
}

inventoryRouter.post('/batches/:id/transactions', requireAuth, async (req, res, next) => {
  try {
    const input = createTransactionSchema.parse(req.body);
    validateTransactionSign(input.type, input.quantityDelta);

    const existing = await prisma.inventoryBatch.findUnique({
      where: { id: req.params.id },
      select: { id: true, facilityId: true },
    });
    if (!existing) throw new NotFoundError('Inventory batch not found');

    resolveAuthorizedFacility(req, existing.facilityId, [...STOCK_MUTATION_ROLES]);

    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      // Lock the batch row to prevent concurrent stock races (PRD Section 8).
      await tx.$queryRaw`SELECT id FROM "InventoryBatch" WHERE id = ${existing.id} FOR UPDATE`;

      const locked = await tx.inventoryBatch.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          medicine: { select: { genericName: true, brand: true, strength: true, unit: true } },
        },
      });

      const nextQuantity = locked.quantity + input.quantityDelta;
      if (nextQuantity < 0) {
        throw new ValidationError('Insufficient stock in batch for this transaction', {
          quantityDelta: `Available physical quantity is ${locked.quantity}`,
        });
      }

      if (
        (input.type === 'received' || input.type === 'dispensed' || input.type === 'transferred') &&
        computeDaysToExpiry(locked.expiryDate, now) <= 0
      ) {
        throw new ValidationError(`Cannot ${input.type} stock on an expired batch`, {
          type: 'Expired batches can only be marked expired, damaged, or adjusted',
        });
      }

      if (
        (input.type === 'dispensed' || input.type === 'transferred') &&
        computeUsableQuantity(locked, now) < Math.abs(input.quantityDelta)
      ) {
        throw new ValidationError('Cannot dispense or transfer expired/quarantined/insufficient stock', {
          quantityDelta: `Usable quantity is ${computeUsableQuantity(locked, now)}`,
        });
      }

      const reference = input.reference && input.reference.length > 0 ? input.reference : undefined;

      const nextStatus = deriveBatchStatus({ ...locked, quantity: nextQuantity }, now);

      const updatedBatch = await tx.inventoryBatch.update({
        where: { id: locked.id },
        data: {
          quantity: nextQuantity,
          status: nextStatus,
        },
        include: {
          medicine: { select: { genericName: true, brand: true, strength: true, unit: true } },
        },
      });

      const transaction = await tx.inventoryTransaction.create({
        data: {
          batchId: locked.id,
          actorId: req.user!.id,
          type: input.type,
          quantityDelta: input.quantityDelta,
          reason: input.reason,
          reference,
        },
      });

      await tx.facility.update({
        where: { id: locked.facilityId },
        data: { lastInventoryAt: now },
      });

      if (input.type === 'adjusted' || input.type === 'damaged' || input.type === 'expired') {
        await tx.auditLog.create({
          data: {
            actorId: req.user!.id,
            facilityId: locked.facilityId,
            action: `inventory.batch.${input.type}`,
            entity: 'InventoryBatch',
            entityId: locked.id,
            metadata: {
              quantityDelta: input.quantityDelta,
              reason: input.reason,
              reference: reference ?? null,
            },
          },
        });
      }

      return { transaction, updatedBatch };
    });

    ok(
      res,
      {
        transaction: {
          id: result.transaction.id,
          batchId: result.transaction.batchId,
          type: result.transaction.type,
          quantityDelta: result.transaction.quantityDelta,
          reason: result.transaction.reason,
          reference: result.transaction.reference,
          actor: req.user!.name,
          createdAt: result.transaction.createdAt.toISOString(),
        },
        batch: serializeBatch(result.updatedBatch, now),
      },
      201,
    );
  } catch (err) {
    next(err);
  }
});
