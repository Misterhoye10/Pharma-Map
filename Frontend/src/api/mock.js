// Fake backend. It follows docs/API_CONTRACT.md so the real one can replace it.
// All names and numbers are invented demo data. Anything you add is lost when the page reloads.
import { ApiError } from './errors.js';

const daysFromNow = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

const users = [
  { email: 'stock@demo.test', name: 'Demo Stock Officer',
    facilities: [{ facilityId: 'f1', name: 'Demo Clinic A', role: 'stock_officer' }] },
  { email: 'manager@demo.test', name: 'Demo Manager',
    facilities: [
      { facilityId: 'f1', name: 'Demo Clinic A', role: 'facility_manager' },
      { facilityId: 'f2', name: 'Demo Pharmacy B', role: 'facility_manager' },
    ] },
  { email: 'provider@demo.test', name: 'Demo Provider',
    facilities: [{ facilityId: 'f1', name: 'Demo Clinic A', role: 'provider' }] },
];
const DEMO_PASSWORD = 'demo1234'; // fake, mock only

const medicines = [
  { id: 'm1', genericName: 'Amoxicillin', strength: '500 mg', dosageForm: 'capsule', unit: 'capsule', minStock: 200 },
  { id: 'm2', genericName: 'Paracetamol', strength: '500 mg', dosageForm: 'tablet', unit: 'tablet', minStock: 500 },
  { id: 'm3', genericName: 'Oral rehydration salts', strength: '20.5 g', dosageForm: 'sachet', unit: 'sachet', minStock: 100 },
];

const batches = [
  { id: 'b1', facilityId: 'f1', medicineId: 'm1', batchNumber: 'DEMO-001', quantity: 120, expiryDate: daysFromNow(25) },
  { id: 'b2', facilityId: 'f1', medicineId: 'm2', batchNumber: 'DEMO-002', quantity: 1400, expiryDate: daysFromNow(300) },
  { id: 'b3', facilityId: 'f1', medicineId: 'm3', batchNumber: 'DEMO-003', quantity: 60, expiryDate: daysFromNow(75) },
  { id: 'b4', facilityId: 'f1', medicineId: 'm3', batchNumber: 'DEMO-004', quantity: 15, expiryDate: daysFromNow(-3) },
  { id: 'b5', facilityId: 'f2', medicineId: 'm2', batchNumber: 'DEMO-005', quantity: 90, expiryDate: daysFromNow(40) },
];

const daysLeft = (date) => Math.round((Date.parse(date) - Date.parse(daysFromNow(0))) / 86_400_000);

// The REAL backend must do these calculations and checks. They live here only to imitate it.
const label = (m) => `${m.genericName} ${m.strength}`;

function getAlerts({ params }) {
  const own = batches.filter((b) => b.facilityId === params.get('facilityId'));
  const tracked = medicines.filter((m) => own.some((b) => b.medicineId === m.id));

  const stock = tracked.map((m) => ({
    medicineId: m.id,
    name: label(m),
    unit: m.unit,
    minStock: m.minStock,
    usableQuantity: own
      .filter((b) => b.medicineId === m.id && daysLeft(b.expiryDate) > 0)
      .reduce((sum, b) => sum + b.quantity, 0),
  }));

  const flagged = own.map((b) => ({
    batchId: b.id,
    batchNumber: b.batchNumber,
    medicineName: stock.find((s) => s.medicineId === b.medicineId).name,
    quantity: b.quantity,
    expiryDate: b.expiryDate,
    daysToExpiry: daysLeft(b.expiryDate),
  }));

  return {
    trackedMedicines: stock.length,
    lowStock: stock.filter((s) => s.usableQuantity < s.minStock),
    expiring: flagged.filter((b) => b.daysToExpiry > 0 && b.daysToExpiry <= 90),
    expired: flagged.filter((b) => b.daysToExpiry <= 0),
    lastUpdatedAt: new Date().toISOString(),
  };
}

function invalid(fields) {
  if (Object.keys(fields).length) throw new ApiError('Please fix the highlighted fields.', 400, fields);
}

const missing = (body, names) =>
  Object.fromEntries(names.filter((n) => !String(body[n] ?? '').trim()).map((n) => [n, 'Required']));

function login({ body }) {
  const user = users.find((u) => u.email === String(body.email).trim().toLowerCase());
  if (!user || body.password !== DEMO_PASSWORD) throw new ApiError('Email or password is incorrect.', 401);
  return { token: 'mock-token', user };
}

function getMedicines({ params }) {
  const term = (params.get('search') ?? '').trim().toLowerCase();
  return medicines.filter((m) => `${m.genericName} ${m.brand ?? ''} ${m.strength}`.toLowerCase().includes(term));
}

function createMedicine({ body }) {
  invalid(missing(body, ['genericName', 'strength', 'dosageForm', 'unit']));
  const same = (m) => ['genericName', 'brand', 'strength', 'dosageForm', 'unit']
    .every((k) => (m[k] ?? '').toLowerCase() === (body[k] ?? '').toLowerCase());
  if (medicines.some(same)) throw new ApiError('This medicine is already in the catalogue.', 409);
  const medicine = { ...body, id: crypto.randomUUID(), minStock: 0 };
  medicines.push(medicine);
  return medicine;
}

function createBatch({ body }) {
  const fields = missing(body, ['facilityId', 'medicineId', 'batchNumber', 'quantity', 'expiryDate']);
  if (!fields.quantity && !(Number.isInteger(body.quantity) && body.quantity > 0)) fields.quantity = 'Enter a whole number above 0';
  if (!fields.expiryDate && !(daysLeft(body.expiryDate) > 0)) fields.expiryDate = 'Must be after today';
  if (body.unitCost !== undefined && !(body.unitCost >= 0)) fields.unitCost = 'Cannot be negative';
  if (batches.some((b) => b.facilityId === body.facilityId && b.medicineId === body.medicineId
    && b.batchNumber.toLowerCase() === String(body.batchNumber).toLowerCase())) {
    fields.batchNumber = 'This batch is already recorded';
  }
  invalid(fields);
  const batch = { ...body, id: crypto.randomUUID() };
  batches.push(batch);
  return batch;
}

const routes = {
  'POST /auth/login': login,
  'GET /inventory/alerts': getAlerts,
  'GET /medicines': getMedicines,
  'POST /medicines': createMedicine,
  'POST /inventory/batches': createBatch,
};

export async function mockRequest(method, path, body) {
  await new Promise((resolve) => setTimeout(resolve, 300)); // so loading states are visible
  const url = new URL(path, 'http://mock');
  const handler = routes[`${method} ${url.pathname}`];
  if (!handler) throw new ApiError(`No mock for ${method} ${url.pathname}`, 404);
  return { data: structuredClone(handler({ params: url.searchParams, body })) };
}
