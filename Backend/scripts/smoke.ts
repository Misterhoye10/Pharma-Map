import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

async function loginAs(base: string, email: string) {
  const res = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'DemoPass123!' }),
  });
  assert.equal(res.status, 200, `Expected 200 login for ${email}`);
  return (await res.json()).data as {
    token: string;
    user: { id: string; email: string; facilities: Array<{ facilityId: string; role: string }> };
  };
}

async function main() {
  const app = createApp();
  const server = app.listen(0);

  const createdIds: {
    batchId?: string;
    medicineId?: string;
    poId?: string;
    slotId?: string;
    apptIds: string[];
  } = { apptIds: [] };

  try {
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    const base = `http://127.0.0.1:${address.port}`;

    // 1. Health
    const health = await fetch(`${base}/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');

    // 2. Login all 4 roles
    const [admin, stock, procurement, provider] = await Promise.all([
      loginAs(base, 'admin@pharmamap.demo'),
      loginAs(base, 'stock@pharmamap.demo'),
      loginAs(base, 'procurement@pharmamap.demo'),
      loginAs(base, 'provider@pharmamap.demo'),
    ]);

    const facilityId = admin.user.facilities[0].facilityId;
    const adminH = { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' };
    const stockH = { Authorization: `Bearer ${stock.token}`, 'Content-Type': 'application/json' };
    const procH = { Authorization: `Bearer ${procurement.token}`, 'Content-Type': 'application/json' };
    const provH = { Authorization: `Bearer ${provider.token}`, 'Content-Type': 'application/json' };

    // 3. RBAC enforcement checks (403 Forbidden)
    const medsBefore = await fetch(`${base}/api/v1/medicines?search=Amox`, { headers: adminH }).then(
      (r) => r.json(),
    );
    assert.ok(medsBefore.data.length >= 1);
    const existingMedId = medsBefore.data[0].id as string;

    const procTriesBatch = await fetch(`${base}/api/v1/inventory/batches`, {
      method: 'POST',
      headers: procH,
      body: JSON.stringify({
        facilityId,
        medicineId: existingMedId,
        batchNumber: 'SHOULD-FAIL',
        quantity: 10,
        expiryDate: '2027-01-01',
      }),
    });
    assert.equal(procTriesBatch.status, 403, 'Procurement officer must not create batches');

    const stockTriesPo = await fetch(`${base}/api/v1/procurement/requests`, {
      method: 'POST',
      headers: stockH,
      body: JSON.stringify({
        facilityId,
        medicineId: existingMedId,
        quantity: 10,
        supplier: 'Blocked Supplier',
      }),
    });
    assert.equal(stockTriesPo.status, 403, 'Stock officer must not create purchase orders');

    const provTriesBatch = await fetch(`${base}/api/v1/inventory/batches`, {
      method: 'POST',
      headers: provH,
      body: JSON.stringify({
        facilityId,
        medicineId: existingMedId,
        batchNumber: 'SHOULD-FAIL-2',
        quantity: 10,
        expiryDate: '2027-01-01',
      }),
    });
    assert.equal(provTriesBatch.status, 403, 'Provider must not create batches');

    const provTriesMed = await fetch(`${base}/api/v1/medicines`, {
      method: 'POST',
      headers: provH,
      body: JSON.stringify({
        genericName: 'UnauthorizedMed',
        strength: '10 mg',
        dosageForm: 'tablet',
        unit: 'tablet',
      }),
    });
    assert.equal(provTriesMed.status, 403, 'Provider must not add medicines to catalogue');

    const provTriesProc = await fetch(
      `${base}/api/v1/procurement/recommendations?facilityId=${facilityId}`,
      { headers: provH },
    );
    assert.equal(provTriesProc.status, 403, 'Provider must not view procurement');

    const provTriesProcReq = await fetch(
      `${base}/api/v1/procurement/requests?facilityId=${facilityId}`,
      { headers: provH },
    );
    assert.equal(provTriesProcReq.status, 403, 'Provider must not view procurement requests');

    // Cross-facility isolation: procurement officer belongs only to Ikeja, not Abuja
    const crossFacility = await fetch(
      `${base}/api/v1/inventory?facilityId=demo-facility-abuja-2`,
      { headers: procH },
    );
    assert.equal(crossFacility.status, 403, 'Must reject unpermitted facilityId');

    // 4. Create medicine + batch + dispense transaction
    const uniqueSuffix = Date.now();
    const medRes = await fetch(`${base}/api/v1/medicines`, {
      method: 'POST',
      headers: stockH,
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

    const nextMonth = new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10);
    const batchRes = await fetch(`${base}/api/v1/inventory/batches`, {
      method: 'POST',
      headers: stockH,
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

    const txRes = await fetch(`${base}/api/v1/inventory/batches/${createdBatch.id}/transactions`, {
      method: 'POST',
      headers: stockH,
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

    // 5. Alerts + Procurement workflow
    const alerts = await fetch(`${base}/api/v1/inventory/alerts?facilityId=${facilityId}`, {
      headers: stockH,
    }).then((r) => r.json());
    assert.ok(alerts.data.expiring.every((e: Record<string, unknown>) => 'value' in e));

    const poRes = await fetch(`${base}/api/v1/procurement/requests`, {
      method: 'POST',
      headers: procH,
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

    const rejectWithoutNote = await fetch(`${base}/api/v1/procurement/${createdPo.id}/status`, {
      method: 'PATCH',
      headers: procH,
      body: JSON.stringify({ status: 'rejected' }),
    });
    assert.equal(rejectWithoutNote.status, 400, 'Rejecting without note must fail validation');

    const poPatch = await fetch(`${base}/api/v1/procurement/${createdPo.id}/status`, {
      method: 'PATCH',
      headers: procH,
      body: JSON.stringify({ status: 'approved', quantity: 180, note: 'Approved in smoke test' }),
    });
    assert.equal(poPatch.status, 200);

    // 6. Discovery + Concurrency-safe appointment booking (capacity=1 with 2 parallel requests)
    const discoveryNoCoords = await fetch(`${base}/api/v1/discovery/facilities`).then((r) =>
      r.json(),
    );
    assert.equal(discoveryNoCoords.data[0].distanceKm, undefined);

    const slotStart = new Date(Date.now() + 72 * 3_600_000).toISOString();
    const slotEnd = new Date(Date.now() + 72.5 * 3_600_000).toISOString();
    const slotRes = await fetch(`${base}/api/v1/appointment-slots`, {
      method: 'POST',
      headers: provH,
      body: JSON.stringify({
        facilityId,
        service: 'Concurrency Smoke Check',
        startsAt: slotStart,
        endsAt: slotEnd,
        capacity: 1,
      }),
    });
    assert.equal(slotRes.status, 201);
    const slotId = (await slotRes.json()).data.id as string;
    createdIds.slotId = slotId;

    const [book1, book2] = await Promise.all([
      fetch(`${base}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slotId,
          patientName: 'Patient One',
          patientPhone: '+2348000000001',
        }),
      }),
      fetch(`${base}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slotId,
          patientName: 'Patient Two',
          patientPhone: '+2348000000002',
        }),
      }),
    ]);

    const statuses = [book1.status, book2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409], 'Concurrent booking must allow 1 and reject 1');
    for (const r of [book1, book2]) {
      if (r.status === 201) {
        const body = await r.json();
        createdIds.apptIds.push(body.data.id);
      }
    }

    // 7. Analytics endpoints (facility + dataset)
    const [stockAn, wasteAn, shortAn, strainAn] = await Promise.all([
      fetch(`${base}/api/v1/analytics/stock?facilityId=${facilityId}`, { headers: adminH }).then(
        (r) => r.json(),
      ),
      fetch(`${base}/api/v1/analytics/waste?facilityId=${facilityId}`, { headers: adminH }).then(
        (r) => r.json(),
      ),
      fetch(`${base}/api/v1/analytics/shortages?facilityId=${facilityId}`, {
        headers: adminH,
      }).then((r) => r.json()),
      fetch(`${base}/api/v1/analytics/system-strain`).then((r) => r.json()),
    ]);

    assert.equal(typeof stockAn.data.totalUsableUnits, 'number');
    assert.equal(typeof wasteAn.data.expiredUnits, 'number');
    assert.equal(typeof shortAn.data.shortageCount, 'number');
    assert.equal(strainAn.data.isSyntheticCaseStudy, true);
    assert.equal(strainAn.data.countriesCount, 32);

    console.log(
      JSON.stringify(
        {
          rbacChecksPassed: true,
          concurrentBookingStatuses: statuses,
          batchQtyAfterDispense: txPayload.batch.quantity,
          analyticsStockUsable: stockAn.data.totalUsableUnits,
          strainCountries: strainAn.data.countriesCount,
          allChecksPassed: true,
        },
        null,
        2,
      ),
    );
  } finally {
    for (const id of createdIds.apptIds) {
      await prisma.appointment.delete({ where: { id } }).catch(() => {});
    }
    if (createdIds.slotId) {
      await prisma.appointmentSlot.delete({ where: { id: createdIds.slotId } }).catch(() => {});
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
