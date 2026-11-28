import type { BatchStatus } from '@prisma/client';

const MS_PER_DAY = 86_400_000;

export function formatDateYMD(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Days from `now` (truncated to UTC date) until `expiryDate` (UTC date).
 * <= 0 means expired on or before today.
 */
export function computeDaysToExpiry(expiryDate: Date, now = new Date()): number {
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const expiryUtc = Date.UTC(
    expiryDate.getUTCFullYear(),
    expiryDate.getUTCMonth(),
    expiryDate.getUTCDate(),
  );
  return Math.round((expiryUtc - todayUtc) / MS_PER_DAY);
}

export interface BatchQuantities {
  quantity: number;
  quarantinedQuantity: number;
  damagedQuantity: number;
  reservedQuantity: number;
  expiryDate: Date;
  status: BatchStatus;
}

/**
 * PRD Section 8: Usable stock = physical - (expired + quarantined + damaged + reserved).
 * Expired or quarantined batches always yield 0 usable stock.
 */
export function computeUsableQuantity(batch: BatchQuantities, now = new Date()): number {
  if (batch.status === 'expired' || batch.status === 'quarantined' || batch.status === 'depleted') {
    return 0;
  }
  if (computeDaysToExpiry(batch.expiryDate, now) <= 0) {
    return 0;
  }
  const usable =
    batch.quantity - batch.quarantinedQuantity - batch.damagedQuantity - batch.reservedQuantity;
  return Math.max(0, usable);
}

export function deriveBatchStatus(batch: BatchQuantities, now = new Date()): BatchStatus {
  if (batch.status === 'quarantined') return 'quarantined';
  if (computeDaysToExpiry(batch.expiryDate, now) <= 0) return 'expired';
  if (batch.quantity <= 0) return 'depleted';
  return 'available';
}

export interface ReorderCalculationInput {
  usableStock: number;
  minStock: number;
  targetStock: number;
  safetyStock: number;
  leadTimeDays: number;
  incomingQuantity: number;
  consumedInPeriod: number;
  periodDays: number;
}

export interface ReorderCalculationResult {
  averageDailyConsumption: number | null;
  estimatedDaysOfStock: number | null;
  reorderPoint: number;
  suggestedQuantity: number;
  needsReorder: boolean;
  explanation: string;
}

/**
 * PRD Section 8: Stock coverage and reorder suggestion.
 * Returns null ADC when usage data is zero/unavailable instead of inventing a forecast.
 */
export function calculateReorderRecommendation(
  input: ReorderCalculationInput,
): ReorderCalculationResult {
  const adc =
    input.periodDays > 0 && input.consumedInPeriod > 0
      ? Number((input.consumedInPeriod / input.periodDays).toFixed(2))
      : null;

  const estimatedDaysOfStock =
    adc !== null && adc > 0 ? Number((input.usableStock / adc).toFixed(1)) : null;

  const reorderPoint =
    adc !== null
      ? Math.ceil(adc * input.leadTimeDays + input.safetyStock)
      : input.minStock;

  const netPosition = input.usableStock + input.incomingQuantity;
  const rawSuggested = Math.max(0, input.targetStock - netPosition);
  const needsReorder = netPosition <= reorderPoint || input.usableStock < input.minStock;
  const suggestedQuantity = needsReorder ? rawSuggested : 0;

  const usageNote =
    adc !== null
      ? `ADC ${adc}/day (~${estimatedDaysOfStock} days of stock left)`
      : 'insufficient usage data (using minimum stock threshold)';

  const explanation = needsReorder
    ? `Usable stock (${input.usableStock}) + incoming (${input.incomingQuantity}) is at/below reorder point (${reorderPoint}); ${usageNote}. Suggested order brings stock to target (${input.targetStock}).`
    : `Usable stock (${input.usableStock}) + incoming (${input.incomingQuantity}) covers reorder point (${reorderPoint}); ${usageNote}.`;

  return {
    averageDailyConsumption: adc,
    estimatedDaysOfStock,
    reorderPoint,
    suggestedQuantity,
    needsReorder,
    explanation,
  };
}

export type PublicAvailability = 'in_stock' | 'low_stock' | 'out_of_stock' | 'unconfirmed';

export function classifyPublicAvailability(
  usableQuantity: number,
  minStock: number,
  isStale: boolean,
): PublicAvailability {
  if (isStale) return 'unconfirmed';
  if (usableQuantity <= 0) return 'out_of_stock';
  if (usableQuantity < minStock) return 'low_stock';
  return 'in_stock';
}

export function isInventoryStale(
  lastInventoryAt: Date | null,
  staleHours: number,
  now = new Date(),
): boolean {
  if (!lastInventoryAt) return true;
  const ageHours = (now.getTime() - lastInventoryAt.getTime()) / 3_600_000;
  return ageHours > staleHours;
}

/**
 * Haversine great-circle distance in kilometres.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}
