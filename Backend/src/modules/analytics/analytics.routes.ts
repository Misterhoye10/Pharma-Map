import { Router } from 'express';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { ok } from '../../lib/response.js';
import {
  computeDaysToExpiry,
  computeUsableQuantity,
  deriveBatchStatus,
  isInventoryStale,
} from '../../lib/calculations.js';
import { requireAuth, resolveAuthorizedFacility } from '../../middleware/auth.js';

export const analyticsRouter = Router();

const INVENTORY_ANALYTICS_ROLES = [
  'admin',
  'facility_manager',
  'stock_officer',
  'procurement_officer',
] as const;

analyticsRouter.get('/stock', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
      [...INVENTORY_ANALYTICS_ROLES],
    );
    const now = new Date();

    const [facility, batches, policies, ordersCount, reviewedOrdersCount] = await Promise.all([
      prisma.facility.findUniqueOrThrow({
        where: { id: facilityId },
        select: { lastInventoryAt: true },
      }),
      prisma.inventoryBatch.findMany({ where: { facilityId } }),
      prisma.stockPolicy.findMany({ where: { facilityId } }),
      prisma.purchaseOrder.count({ where: { facilityId } }),
      prisma.purchaseOrder.count({
        where: { facilityId, status: { not: 'pending' } },
      }),
    ]);

    let totalPhysicalUnits = 0;
    let totalUsableUnits = 0;
    let expiringSoonUnits = 0;
    let expiringSoonValue = 0;

    for (const b of batches) {
      const status = deriveBatchStatus(b, now);
      const usable = computeUsableQuantity({ ...b, status }, now);
      const daysLeft = computeDaysToExpiry(b.expiryDate, now);

      totalPhysicalUnits += b.quantity;
      totalUsableUnits += usable;
      if (daysLeft > 0 && daysLeft <= env.expiryAlertDays && b.quantity > 0) {
        expiringSoonUnits += b.quantity;
        expiringSoonValue += b.quantity * (b.unitCost ?? 0);
      }
    }

    ok(res, {
      label: 'Pilot / demo facility metrics',
      facilityId,
      totalBatches: batches.length,
      trackedPolicies: policies.length,
      totalPhysicalUnits,
      totalUsableUnits,
      expiringSoonUnits,
      expiringSoonValue: Number(expiringSoonValue.toFixed(2)),
      procurementReviewCoverage:
        ordersCount > 0 ? Number((reviewedOrdersCount / ordersCount).toFixed(2)) : null,
      isStale: isInventoryStale(facility.lastInventoryAt, env.staleInventoryHours, now),
      lastUpdatedAt: facility.lastInventoryAt?.toISOString() ?? null,
    });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/waste', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
      [...INVENTORY_ANALYTICS_ROLES],
    );
    const now = new Date();

    const [batches, wasteTx] = await Promise.all([
      prisma.inventoryBatch.findMany({
        where: { facilityId },
        include: { medicine: { select: { genericName: true, strength: true } } },
      }),
      prisma.inventoryTransaction.findMany({
        where: {
          batch: { facilityId },
          type: { in: ['damaged', 'expired'] },
        },
        include: { batch: { select: { unitCost: true } } },
      }),
    ]);

    let expiredUnits = 0;
    let expiredValue = 0;
    let atRiskUnits30d = 0;
    let atRiskValue30d = 0;

    for (const b of batches) {
      const days = computeDaysToExpiry(b.expiryDate, now);
      const unitCost = b.unitCost ?? 0;
      if (days <= 0 && b.quantity > 0) {
        expiredUnits += b.quantity;
        expiredValue += b.quantity * unitCost;
      } else if (days > 0 && days <= 30 && b.quantity > 0) {
        atRiskUnits30d += b.quantity;
        atRiskValue30d += b.quantity * unitCost;
      }
    }

    let writtenOffUnits = 0;
    let writtenOffValue = 0;
    for (const tx of wasteTx) {
      const qty = Math.abs(tx.quantityDelta);
      writtenOffUnits += qty;
      writtenOffValue += qty * (tx.batch.unitCost ?? 0);
    }

    ok(res, {
      label: 'Recorded waste and expiry risk (pilot / demo data)',
      expiredUnits,
      expiredValue: Number(expiredValue.toFixed(2)),
      writtenOffUnits,
      writtenOffValue: Number(writtenOffValue.toFixed(2)),
      atRiskUnits30d,
      atRiskValue30d: Number(atRiskValue30d.toFixed(2)),
    });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/shortages', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
      [...INVENTORY_ANALYTICS_ROLES],
    );
    const now = new Date();

    const [policies, batches] = await Promise.all([
      prisma.stockPolicy.findMany({
        where: { facilityId },
        include: { medicine: { select: { id: true, genericName: true, strength: true, unit: true } } },
      }),
      prisma.inventoryBatch.findMany({ where: { facilityId } }),
    ]);

    const usableByMed = new Map<string, number>();
    for (const b of batches) {
      const status = deriveBatchStatus(b, now);
      usableByMed.set(
        b.medicineId,
        (usableByMed.get(b.medicineId) ?? 0) + computeUsableQuantity({ ...b, status }, now),
      );
    }

    const shortages = policies
      .map((p) => {
        const usableQuantity = usableByMed.get(p.medicineId) ?? 0;
        return {
          medicineId: p.medicineId,
          name: `${p.medicine.genericName} ${p.medicine.strength}`,
          unit: p.medicine.unit,
          usableQuantity,
          minStock: p.minStock,
          deficit: Math.max(0, p.minStock - usableQuantity),
          isStockout: usableQuantity === 0,
          isLowStock: usableQuantity < p.minStock,
        };
      })
      .filter((item) => item.isLowStock);

    ok(res, {
      trackedPolicies: policies.length,
      shortageCount: shortages.length,
      stockoutCount: shortages.filter((s) => s.isStockout).length,
      items: shortages,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Serves insights from the 10Alytics Health Track Case Study Dataset (2018-2024).
 * Always carries the synthetic-data disclaimer required by DATA_DICTIONARY.md.
 */
analyticsRouter.get('/system-strain', async (req, res, next) => {
  try {
    const iso3 = typeof req.query.iso3 === 'string' ? req.query.iso3.trim().toUpperCase() : undefined;
    const whoRegion =
      typeof req.query.whoRegion === 'string' ? req.query.whoRegion.trim() : undefined;

    const countryWhere = {
      ...(iso3 ? { iso3 } : {}),
      ...(whoRegion ? { whoRegion } : {}),
    };

    const countries = await prisma.datasetCountry.findMany({
      where: countryWhere,
      orderBy: { countryName: 'asc' },
    });

    if (countries.length === 0) {
      ok(res, {
        isSyntheticCaseStudy: true,
        disclaimer:
          'Synthetic training dataset (2018-2024) from 10Alytics Track 1. Do not cite as real-world evidence.',
        countriesCount: 0,
        phaseSummary: [],
        topStrainedCountriesLatest: [],
      });
      return;
    }

    const countryIds = countries.map((c) => c.countryId);

    const [dates, perfRows, workforceRows] = await Promise.all([
      prisma.datasetDate.findMany({ orderBy: { dateId: 'asc' } }),
      prisma.datasetHealthPerformance.findMany({
        where: { countryId: { in: countryIds } },
        select: {
          countryId: true,
          dateId: true,
          icuOccupancyPct: true,
          ed4hrPct: true,
          electiveWaitWeeks: true,
          bedsPer1000: true,
          healthSpendPerCapitaUsd: true,
          avgLengthOfStayDays: true,
        },
      }),
      prisma.datasetWorkforce.findMany({
        where: { countryId: { in: countryIds } },
        select: {
          countryId: true,
          surveyYear: true,
          burnoutIndex: true,
          vacancyRatePct: true,
          doctorsPer1000: true,
          nursesPer1000: true,
        },
      }),
    ]);

    const dateById = new Map(dates.map((d) => [d.dateId, d]));
    const countryById = new Map(countries.map((c) => [c.countryId, c]));

    const phaseAgg = new Map<
      string,
      { count: number; icuSum: number; edSum: number; waitSum: number; spendSum: number }
    >();

    for (const row of perfRows) {
      const phase = dateById.get(row.dateId)?.pandemicPhase ?? 'Unknown';
      const agg = phaseAgg.get(phase) ?? {
        count: 0,
        icuSum: 0,
        edSum: 0,
        waitSum: 0,
        spendSum: 0,
      };
      agg.count += 1;
      agg.icuSum += row.icuOccupancyPct;
      agg.edSum += row.ed4hrPct;
      agg.waitSum += row.electiveWaitWeeks;
      agg.spendSum += row.healthSpendPerCapitaUsd;
      phaseAgg.set(phase, agg);
    }

    const phaseOrder = ['Pre-Pandemic', 'Acute Pandemic', 'Recovery', 'Post-Pandemic'];
    const phaseSummary = phaseOrder
      .filter((p) => phaseAgg.has(p))
      .map((phase) => {
        const a = phaseAgg.get(phase)!;
        return {
          pandemicPhase: phase,
          avgIcuOccupancyPct: Number((a.icuSum / a.count).toFixed(1)),
          avgEd4hrPct: Number((a.edSum / a.count).toFixed(1)),
          avgElectiveWaitWeeks: Number((a.waitSum / a.count).toFixed(1)),
          avgHealthSpendPerCapitaUsd: Math.round(a.spendSum / a.count),
        };
      });

    const latestDateId = dates[dates.length - 1]?.dateId;
    const latestYear = workforceRows.reduce((max, r) => Math.max(max, r.surveyYear), 0);

    const countryLatest = new Map<
      number,
      { count: number; icuSum: number; waitSum: number; edSum: number; bedsSum: number }
    >();
    for (const row of perfRows) {
      if (row.dateId !== latestDateId) continue;
      const agg = countryLatest.get(row.countryId) ?? {
        count: 0,
        icuSum: 0,
        waitSum: 0,
        edSum: 0,
        bedsSum: 0,
      };
      agg.count += 1;
      agg.icuSum += row.icuOccupancyPct;
      agg.waitSum += row.electiveWaitWeeks;
      agg.edSum += row.ed4hrPct;
      agg.bedsSum += row.bedsPer1000;
      countryLatest.set(row.countryId, agg);
    }

    const wfLatest = new Map<number, { count: number; burnoutSum: number; vacancySum: number }>();
    for (const row of workforceRows) {
      if (row.surveyYear !== latestYear) continue;
      const agg = wfLatest.get(row.countryId) ?? { count: 0, burnoutSum: 0, vacancySum: 0 };
      agg.count += 1;
      agg.burnoutSum += row.burnoutIndex;
      agg.vacancySum += row.vacancyRatePct;
      wfLatest.set(row.countryId, agg);
    }

    const countrySnapshots = Array.from(countryLatest.entries())
      .map(([countryId, perf]) => {
        const c = countryById.get(countryId)!;
        const wf = wfLatest.get(countryId);
        return {
          iso3: c.iso3,
          countryName: c.countryName,
          whoRegion: c.whoRegion,
          incomeGroup: c.incomeGroup,
          icuOccupancyPct: Number((perf.icuSum / perf.count).toFixed(1)),
          electiveWaitWeeks: Number((perf.waitSum / perf.count).toFixed(1)),
          ed4hrPct: Number((perf.edSum / perf.count).toFixed(1)),
          bedsPer1000: Number((perf.bedsSum / perf.count).toFixed(2)),
          burnoutIndex: wf ? Number((wf.burnoutSum / wf.count).toFixed(1)) : null,
          vacancyRatePct: wf ? Number((wf.vacancySum / wf.count).toFixed(1)) : null,
        };
      })
      .sort((a, b) => b.icuOccupancyPct - a.icuOccupancyPct);

    ok(res, {
      isSyntheticCaseStudy: true,
      disclaimer:
        'Synthetic dataset (UK and Global Health System Performance, 2018-2024). Simulated for training; do not cite as real-world evidence.',
      latestQuarter: dates[dates.length - 1]?.yearQuarter ?? null,
      latestWorkforceYear: latestYear || null,
      countriesCount: countries.length,
      phaseSummary,
      countrySnapshots,
    });
  } catch (err) {
    next(err);
  }
});
