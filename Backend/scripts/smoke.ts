import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

async function main() {
  const app = createApp();
  const server = app.listen(0);

  const createdIds: { batchId?: string; medicineId?: string; poId?: string; apptId?: string } = {};

  try {
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    const base = `http://127.0.0.1:${address.port}`;

    // 1. Health
    const health = await fetch(`${base}/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');

    // 2. Auth login
    const loginRes = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@pharmamap.demo', password: 'DemoPass123!' }),
    });
    assert.equal(loginRes.status, 200);
    const login = await loginRes.json();
    const token: string = login.data.token;
    const facilityId: string = login.data.user.facilities[0].facilityId;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    // 3. Catalogue search + create medicine (with empty brand)
    const medsBefore = await fetch(`${base}/api/v1/medicines?search=Amox`, { headers }).then((r) =>
      r.json(),
    );
    assert.ok(medsBefore.data.length >= 1);

    const uniqueSuffix = Date.now();
    const medRes = await fetch(`${base}/api/v1/medicines`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        genericName: `SmokeTestMed-${uniqueSuffix}`,
        brand: '',
        strength: '250 mg',
        dosageForm: 'tablet',
        unit: 'tablet',
      }),
    });
    assert.equal(medRes.status, 201);
    const createdMed = (await medRes.json()).data;
    createdIds.medicineId = createdMed.id;

    // 4. Create batch + list inventory + get batch detail + stock transaction
    const nextMonth = new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10);
    const batchRes = await fetch(`${base}/api/v1/inventory/batches`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        facilityId,
        medicineId: createdMed.id,
        batchNumber: `SMK-${uniqueSuffix}`,
        quantity: 100,
        expiryDate: nextMonth,
        unitCost: 1.5,
      }),
    });
    assert.equal(batchRes.status, 201);
    const createdBatch = (await batchRes.json()).data;
    createdIds.batchId = createdBatch.id;
    assert.equal(createdBatch.usableQuantity, 100);

    const invList = await fetch(`${base}/api/v1/inventory?facilityId=${facilityId}`, {
      headers,
    }).then((r) => r.json());
    assert.ok(invList.data.some((b: { id: string }) => b.id === createdBatch.id));

    const txRes = await fetch(`${base}/api/v1/inventory/batches/${createdBatch.id}/transactions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'dispensed',
        quantityDelta: -25,
        reason: 'Smoke test dispensing',
        reference: '',
      }),
    });
    assert.equal(txRes.status, 201);
    const txPayload = (await txRes.json()).data;
    assert.equal(txPayload.batch.quantity, 75);
    assert.equal(typeof txPayload.transaction.actor, 'string');

    const batchDetail = await fetch(`${base}/api/v1/inventory/batches/${createdBatch.id}`, {
      headers,
    }).then((r) => r.json());
    assert.equal(batchDetail.data.transactions.length, 2);
    assert.equal(typeof batchDetail.data.transactions[0].actor, 'string');

    // 5. Alerts (includes value field on expiring batches)
    const alerts = await fetch(`${base}/api/v1/inventory/alerts?facilityId=${facilityId}`, {
      headers,
    }).then((r) => r.json());
    assert.ok(alerts.data.expiring.every((e: Record<string, unknown>) => 'value' in e));

    // 6. Procurement recommendations + request + status transition
    const recs = await fetch(
      `${base}/api/v1/procurement/recommendations?facilityId=${facilityId}`,
      { headers },
    ).then((r) => r.json());
    assert.ok(recs.data.length >= 3);
    assert.ok('unit' in recs.data[0]);
    assert.ok('nearExpiryQuantity' in recs.data[0]);
    assert.ok('needsReview' in recs.data[0]);
    assert.ok('openRequests' in recs.data[0]);

    const poRes = await fetch(`${base}/api/v1/procurement/requests`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        facilityId,
        medicineId: createdMed.id,
        quantity: 200,
        supplier: 'Smoke Supplier Ltd',
      }),
    });
    assert.equal(poRes.status, 201);
    const createdPo = (await poRes.json()).data;
    createdIds.poId = createdPo.id;
    assert.deepEqual(createdPo.nextStatuses, ['approved', 'rejected', 'deferred']);

    const poPatch = await fetch(`${base}/api/v1/procurement/${createdPo.id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'approved', quantity: 180, note: 'Approved in smoke test' }),
    });
    assert.equal(poPatch.status, 200);
    const approvedPo = (await poPatch.json()).data;
    assert.equal(approvedPo.quantity, 180);
    assert.deepEqual(approvedPo.nextStatuses, ['ordered']);

    // 7. Public discovery (verify distanceKm omitted when coords omitted) + appointment booking + dataset analytics
    const discoveryNoCoords = await fetch(`${base}/api/v1/discovery/facilities`).then((r) =>
      r.json(),
    );
    assert.equal(discoveryNoCoords.data[0].distanceKm, undefined);

    const discovery = await fetch(`${base}/api/v1/discovery/facilities?lat=6.55&lng=3.35`).then(
      (r) => r.json(),
    );
    assert.ok(discovery.data.length >= 2);
    assert.equal(typeof discovery.data[0].distanceKm, 'number');

    const slots = await fetch(`${base}/api/v1/appointment-slots`).then((r) => r.json());
    assert.ok(slots.data.length >= 1);

    const apptRes = await fetch(`${base}/api/v1/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slotId: slots.data[0].id,
        patientName: 'Smoke Patient',
        patientPhone: '+2348001234567',
      }),
    });
    assert.equal(apptRes.status, 201);
    createdIds.apptId = (await apptRes.json()).data.id;

    const strain = await fetch(`${base}/api/v1/analytics/system-strain`).then((r) => r.json());
    assert.equal(strain.data.isSyntheticCaseStudy, true);
    assert.equal(strain.data.countriesCount, 32);

    console.log(
      JSON.stringify(
        {
          health: health.status,
          loginUser: login.data.user.email,
          createdBatchQtyAfterDispense: txPayload.batch.quantity,
          alertsExpiringCount: alerts.data.expiring.length,
          procurementRecs: recs.data.length,
          discoveryFacilities: discovery.data.length,
          slotsAvailable: slots.data.length,
          strainCountries: strain.data.countriesCount,
          latestQuarter: strain.data.latestQuarter,
          allChecksPassed: true,
        },
        null,
        2,
      ),
    );
  } finally {
    // Clean up smoke-test records so demo DB stays clean
    if (createdIds.apptId) {
      await prisma.appointment.delete({ where: { id: createdIds.apptId } }).catch(() => {});
    }
    if (createdIds.poId) {
      await prisma.purchaseOrder.delete({ where: { id: createdIds.poId } }).catch(() => {});
    }
    if (createdIds.batchId) {
      await prisma.inventoryBatch.delete({ where: { id: createdIds.batchId } }).catch(() => {});
    }
    if (createdIds.medicineId) {
      await prisma.medicine.delete({ where: { id: createdIds.medicineId } }).catch(() => {});
    }
    server.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
