import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ok, okList, parsePagination } from '../../lib/response.js';
import {
  calculateReorderRecommendation,
  computeUsableQuantity,
  deriveBatchStatus,
} from '../../lib/calculations.js';
import { NotFoundError, ValidationError } from '../../lib/errors.js';
import { requireAuth, resolveAuthorizedFacility } from '../../middleware/auth.js';

export const procurementRouter = Router();

const PROCUREMENT_ROLES = ['admin', 'facility_manager', 'procurement_officer'] as const;

const createRequestSchema = z.object({
  facilityId: z.string().min(1).optional(),
  medicineId: z.string().min(1),
  quantity: z.number().int().positive('Quantity must be above 0'),
  supplier: z.string().trim().min(2),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().trim().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum([
    'pending',
    'approved',
    'rejected',
    'deferred',
    'ordered',
    'partially_received',
    'received',
  ]),
  quantity: z.number().int().positive().optional(),
  receivedQuantity: z.number().int().nonnegative().optional(),
});

const policySchema = z.object({
  facilityId: z.string().min(1).optional(),
  medicineId: z.string().min(1),
  minStock: z.number().int().nonnegative(),
  targetStock: z.number().int().positive(),
  maxStock: z.number().int().positive(),
  safetyStock: z.number().int().nonnegative().default(0),
  leadTimeDays: z.number().int().positive().default(7),
});

procurementRouter.put('/policies', requireAuth, async (req, res, next) => {
  try {
    const input = policySchema.parse(req.body);
    const facilityId = resolveAuthorizedFacility(req, input.facilityId, [...PROCUREMENT_ROLES]);

    if (input.targetStock < input.minStock || input.maxStock < input.targetStock) {
      throw new ValidationError('Invalid stock thresholds: ensure min <= target <= max');
    }

    const policy = await prisma.stockPolicy.upsert({
      where: { facilityId_medicineId: { facilityId, medicineId: input.medicineId } },
      update: {
        minStock: input.minStock,
        targetStock: input.targetStock,
        maxStock: input.maxStock,
        safetyStock: input.safetyStock,
        leadTimeDays: input.leadTimeDays,
      },
      create: {
        facilityId,
        medicineId: input.medicineId,
        minStock: input.minStock,
        targetStock: input.targetStock,
        maxStock: input.maxStock,
        safetyStock: input.safetyStock,
        leadTimeDays: input.leadTimeDays,
      },
    });

    ok(res, policy);
  } catch (err) {
    next(err);
  }
});

procurementRouter.get('/recommendations', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
    );
    const periodDays = 30;
    const now = new Date();
    const periodStart = new Date(now.getTime() - periodDays * 86_400_000);

    const [policies, batches, outgoingTx, incomingLines] = await Promise.all([
      prisma.stockPolicy.findMany({
        where: { facilityId },
        include: { medicine: true },
      }),
      prisma.inventoryBatch.findMany({
        where: { facilityId },
        include: { medicine: true },
      }),
      prisma.inventoryTransaction.findMany({
        where: {
          type: 'dispensed',
          createdAt: { gte: periodStart },
          batch: { facilityId },
        },
        include: { batch: { select: { medicineId: true } } },
      }),
      prisma.purchaseOrderLine.findMany({
        where: {
          purchaseOrder: {
            facilityId,
            status: { in: ['approved', 'ordered', 'partially_received'] },
          },
        },
      }),
    ]);

    const medicineCatalog = new Map<
      string,
      {
        name: string;
        minStock: number;
        targetStock: number;
        safetyStock: number;
        leadTimeDays: number;
      }
    >();

    for (const p of policies) {
      medicineCatalog.set(p.medicineId, {
        name: `${p.medicine.genericName} ${p.medicine.strength}`,
        minStock: p.minStock,
        targetStock: p.targetStock,
        safetyStock: p.safetyStock,
        leadTimeDays: p.leadTimeDays,
      });
    }

    const usableByMed = new Map<string, number>();
    for (const b of batches) {
      const effectiveStatus = deriveBatchStatus(b, now);
      const usable = computeUsableQuantity({ ...b, status: effectiveStatus }, now);
      usableByMed.set(b.medicineId, (usableByMed.get(b.medicineId) ?? 0) + usable);

      if (!medicineCatalog.has(b.medicineId)) {
        medicineCatalog.set(b.medicineId, {
          name: `${b.medicine.genericName} ${b.medicine.strength}`,
          minStock: 100,
          targetStock: 300,
          safetyStock: 50,
          leadTimeDays: 7,
        });
      }
    }

    const consumedByMed = new Map<string, number>();
    for (const tx of outgoingTx) {
      const medId = tx.batch.medicineId;
      consumedByMed.set(medId, (consumedByMed.get(medId) ?? 0) + Math.abs(tx.quantityDelta));
    }

    const incomingByMed = new Map<string, number>();
    for (const line of incomingLines) {
      const targetQty = line.approvedQuantity ?? line.requestedQuantity;
      const remaining = Math.max(0, targetQty - line.receivedQuantity);
      incomingByMed.set(line.medicineId, (incomingByMed.get(line.medicineId) ?? 0) + remaining);
    }

    const recommendations = Array.from(medicineCatalog.entries()).map(([medicineId, meta]) => {
      const usableStock = usableByMed.get(medicineId) ?? 0;
      const incomingQuantity = incomingByMed.get(medicineId) ?? 0;
      const consumedInPeriod = consumedByMed.get(medicineId) ?? 0;

      const calc = calculateReorderRecommendation({
        usableStock,
        minStock: meta.minStock,
        targetStock: meta.targetStock,
        safetyStock: meta.safetyStock,
        leadTimeDays: meta.leadTimeDays,
        incomingQuantity,
        consumedInPeriod,
        periodDays,
      });

      return {
        medicineId,
        name: meta.name,
        usableStock,
        minStock: meta.minStock,
        targetStock: meta.targetStock,
        incomingQuantity,
        averageDailyConsumption: calc.averageDailyConsumption,
        estimatedDaysOfStock: calc.estimatedDaysOfStock,
        reorderPoint: calc.reorderPoint,
        suggestedQuantity: calc.suggestedQuantity,
        needsReorder: calc.needsReorder,
        explanation: calc.explanation,
      };
    });

    recommendations.sort((a, b) => Number(b.needsReorder) - Number(a.needsReorder));
    ok(res, recommendations);
  } catch (err) {
    next(err);
  }
});

procurementRouter.get('/requests', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
    );
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);

    const [orders, total] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where: { facilityId },
        include: {
          lines: {
            include: {
              medicine: { select: { genericName: true, strength: true, unit: true } },
            },
          },
          createdBy: { select: { id: true, name: true } },
          reviewedBy: { select: { id: true, name: true } },
        },
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.purchaseOrder.count({ where: { facilityId } }),
    ]);

    okList(
      res,
      orders.map((po) => ({
        ...po,
        expectedDate: po.expectedDate ? po.expectedDate.toISOString().slice(0, 10) : null,
      })),
      { page, pageSize, total },
    );
  } catch (err) {
    next(err);
  }
});

procurementRouter.post('/requests', requireAuth, async (req, res, next) => {
  try {
    const input = createRequestSchema.parse(req.body);
    const facilityId = resolveAuthorizedFacility(req, input.facilityId, [...PROCUREMENT_ROLES]);

    const medicine = await prisma.medicine.findUnique({ where: { id: input.medicineId } });
    if (!medicine) throw new NotFoundError('Medicine not found');

    const po = await prisma.$transaction(async (tx) => {
      const created = await tx.purchaseOrder.create({
        data: {
          facilityId,
          supplier: input.supplier,
          status: 'pending',
          expectedDate: input.expectedDate ? new Date(`${input.expectedDate}T00:00:00.000Z`) : null,
          notes: input.notes,
          createdById: req.user!.id,
          lines: {
            create: {
              medicineId: input.medicineId,
              requestedQuantity: input.quantity,
            },
          },
        },
        include: { lines: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          facilityId,
          action: 'procurement.request.created',
          entity: 'PurchaseOrder',
          entityId: created.id,
          metadata: { medicineId: input.medicineId, quantity: input.quantity },
        },
      });

      return created;
    });

    ok(
      res,
      {
        ...po,
        expectedDate: po.expectedDate ? po.expectedDate.toISOString().slice(0, 10) : null,
      },
      201,
    );
  } catch (err) {
    next(err);
  }
});

procurementRouter.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const input = updateStatusSchema.parse(req.body);
    const existing = await prisma.purchaseOrder.findUnique({
      where: { id: req.params.id },
      include: { lines: true },
    });
    if (!existing) throw new NotFoundError('Purchase order not found');

    resolveAuthorizedFacility(req, existing.facilityId, [...PROCUREMENT_ROLES]);

    const updated = await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          status: input.status,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
        include: { lines: true },
      });

      const primaryLine = po.lines[0];
      if (primaryLine && (input.quantity !== undefined || input.receivedQuantity !== undefined)) {
        await tx.purchaseOrderLine.update({
          where: { id: primaryLine.id },
          data: {
            ...(input.quantity !== undefined ? { approvedQuantity: input.quantity } : {}),
            ...(input.receivedQuantity !== undefined
              ? { receivedQuantity: input.receivedQuantity }
              : {}),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          facilityId: existing.facilityId,
          action: `procurement.status.${input.status}`,
          entity: 'PurchaseOrder',
          entityId: existing.id,
          metadata: {
            quantity: input.quantity ?? null,
            receivedQuantity: input.receivedQuantity ?? null,
          },
        },
      });

      return tx.purchaseOrder.findUniqueOrThrow({
        where: { id: po.id },
        include: { lines: true },
      });
    });

    ok(res, {
      ...updated,
      expectedDate: updated.expectedDate
        ? updated.expectedDate.toISOString().slice(0, 10)
        : null,
    });
  } catch (err) {
    next(err);
  }
});
