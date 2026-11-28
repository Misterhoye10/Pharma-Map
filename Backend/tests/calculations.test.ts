import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateReorderRecommendation,
  classifyPublicAvailability,
  computeDaysToExpiry,
  computeUsableQuantity,
  deriveBatchStatus,
  haversineDistanceKm,
} from '../src/lib/calculations.js';

const fixedNow = new Date('2026-11-28T12:00:00.000Z');

test('computeDaysToExpiry and deriveBatchStatus handle expired vs active batches', () => {
  const expiredDate = new Date('2026-11-25T00:00:00.000Z');
  const activeDate = new Date('2026-12-28T00:00:00.000Z');

  assert.equal(computeDaysToExpiry(expiredDate, fixedNow), -3);
  assert.equal(computeDaysToExpiry(activeDate, fixedNow), 30);

  assert.equal(
    deriveBatchStatus(
      {
        quantity: 20,
        quarantinedQuantity: 0,
        damagedQuantity: 0,
        reservedQuantity: 0,
        expiryDate: expiredDate,
        status: 'available',
      },
      fixedNow,
    ),
    'expired',
  );
});

test('computeUsableQuantity subtracts quarantined/damaged/reserved and zeros expired stock', () => {
  const activeDate = new Date('2026-12-28T00:00:00.000Z');
  const expiredDate = new Date('2026-11-20T00:00:00.000Z');

  assert.equal(
    computeUsableQuantity(
      {
        quantity: 100,
        quarantinedQuantity: 10,
        damagedQuantity: 5,
        reservedQuantity: 15,
        expiryDate: activeDate,
        status: 'available',
      },
      fixedNow,
    ),
    70,
  );

  assert.equal(
    computeUsableQuantity(
      {
        quantity: 100,
        quarantinedQuantity: 0,
        damagedQuantity: 0,
        reservedQuantity: 0,
        expiryDate: expiredDate,
        status: 'available',
      },
      fixedNow,
    ),
    0,
  );
});

test('calculateReorderRecommendation returns null ADC when usage data is absent', () => {
  const res = calculateReorderRecommendation({
    usableStock: 120,
    minStock: 200,
    targetStock: 600,
    safetyStock: 80,
    leadTimeDays: 7,
    incomingQuantity: 100,
    consumedInPeriod: 0,
    periodDays: 30,
  });

  assert.equal(res.averageDailyConsumption, null);
  assert.equal(res.estimatedDaysOfStock, null);
  assert.equal(res.needsReorder, true);
  assert.equal(res.suggestedQuantity, 380);
  assert.match(res.explanation, /insufficient usage data/i);
});

test('calculateReorderRecommendation uses ADC and incoming stock when usage exists', () => {
  const res = calculateReorderRecommendation({
    usableStock: 150,
    minStock: 100,
    targetStock: 600,
    safetyStock: 50,
    leadTimeDays: 10,
    incomingQuantity: 0,
    consumedInPeriod: 600,
    periodDays: 30,
  });

  assert.equal(res.averageDailyConsumption, 20);
  assert.equal(res.estimatedDaysOfStock, 7.5);
  assert.equal(res.reorderPoint, 250);
  assert.equal(res.needsReorder, true);
  assert.equal(res.suggestedQuantity, 450);
});

test('classifyPublicAvailability respects stale flag and thresholds', () => {
  assert.equal(classifyPublicAvailability(500, 100, true), 'unconfirmed');
  assert.equal(classifyPublicAvailability(0, 100, false), 'out_of_stock');
  assert.equal(classifyPublicAvailability(80, 100, false), 'low_stock');
  assert.equal(classifyPublicAvailability(100, 100, false), 'in_stock');
});

test('haversineDistanceKm computes realistic Lagos-Abuja distance', () => {
  const km = haversineDistanceKm(6.6018, 3.3515, 9.0765, 7.4793);
  assert.ok(km > 500 && km < 560, `Expected ~532 km, got ${km}`);
});
