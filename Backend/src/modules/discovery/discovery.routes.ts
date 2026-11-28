import { Router } from 'express';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { ok, okList, parsePagination } from '../../lib/response.js';
import {
  classifyPublicAvailability,
  computeUsableQuantity,
  deriveBatchStatus,
  haversineDistanceKm,
  isInventoryStale,
} from '../../lib/calculations.js';

export const discoveryRouter = Router();

// Public medicine search (no login required, PRD Module D & API_CONTRACT.md)
discoveryRouter.get('/medicines', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);

    const where = search
      ? {
          OR: [
            { genericName: { contains: search, mode: 'insensitive' as const } },
            { brand: { contains: search, mode: 'insensitive' as const } },
            { strength: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      prisma.medicine.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ genericName: 'asc' }, { strength: 'asc' }],
        select: {
          id: true,
          genericName: true,
          brand: true,
          strength: true,
          dosageForm: true,
          unit: true,
        },
      }),
      prisma.medicine.count({ where }),
    ]);

    okList(res, items, { page, pageSize, total });
  } catch (err) {
    next(err);
  }
});

// Public participating facility discovery (only approved public availability fields; never raw stock counts)
discoveryRouter.get('/facilities', async (req, res, next) => {
  try {
    const medicineId =
      typeof req.query.medicineId === 'string' ? req.query.medicineId.trim() : undefined;
    const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : undefined;
    const countryFilter =
      typeof req.query.country === 'string' ? req.query.country.trim() : undefined;

    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
    const hasCoords =
      lat !== undefined && lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng);

    const facilities = await prisma.facility.findMany({
      where: {
        verificationStatus: 'verified',
        ...(typeFilter ? { type: { equals: typeFilter, mode: 'insensitive' } } : {}),
        ...(countryFilter ? { country: { equals: countryFilter, mode: 'insensitive' } } : {}),
      },
      include: {
        batches: medicineId ? { where: { medicineId } } : true,
        stockPolicies: medicineId ? { where: { medicineId } } : false,
      },
    });

    const now = new Date();
    const results = facilities.map((facility) => {
      const lastUpdated = facility.lastInventoryAt ?? facility.updatedAt;
      const isStale = isInventoryStale(facility.lastInventoryAt, env.staleInventoryHours, now);

      let availability: 'in_stock' | 'low_stock' | 'out_of_stock' | 'unconfirmed' = 'unconfirmed';
      if (medicineId) {
        const usableQuantity = facility.batches.reduce((sum, b) => {
          const status = deriveBatchStatus(b, now);
          return sum + computeUsableQuantity({ ...b, status }, now);
        }, 0);
        const minStock = facility.stockPolicies?.[0]?.minStock ?? 50;
        availability = classifyPublicAvailability(usableQuantity, minStock, isStale);
      } else if (!isStale) {
        const anyUsable = facility.batches.some((b) => {
          const status = deriveBatchStatus(b, now);
          return computeUsableQuantity({ ...b, status }, now) > 0;
        });
        availability = anyUsable ? 'in_stock' : 'out_of_stock';
      }

      const distanceKm =
        hasCoords && facility.latitude !== null && facility.longitude !== null
          ? haversineDistanceKm(lat!, lng!, facility.latitude, facility.longitude)
          : undefined;

      return {
        facilityId: facility.id,
        name: facility.name,
        type: facility.type,
        address: facility.address,
        country: facility.country,
        phone: facility.phone,
        latitude: facility.latitude,
        longitude: facility.longitude,
        ...(distanceKm !== undefined ? { distanceKm } : {}),
        availability,
        lastUpdatedAt: lastUpdated.toISOString(),
        isStale,
        advisoryNote: 'Reported availability only — please call the facility to confirm before travelling.',
      };
    });

    results.sort((a, b) => {
      if (a.distanceKm !== undefined && b.distanceKm !== undefined) {
        return a.distanceKm - b.distanceKm;
      }
      return a.name.localeCompare(b.name);
    });

    ok(res, results);
  } catch (err) {
    next(err);
  }
});
