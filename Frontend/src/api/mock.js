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
users.push({ email: 'procurement@demo.test', name: 'Demo Procurement Officer',
  facilities: [{ facilityId: 'f1', name: 'Demo Clinic A', role: 'procurement_officer' }] });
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

// Demo unit costs (no currency agreed yet).
const COSTS = { m1: 8, m2: 2, m3: 15 };
batches.forEach((b) => { b.unitCost = COSTS[b.medicineId]; });

// Stock history. Entries are only ever added, never edited or deleted.
const transactions = batches.map((b) => ({
  id: `t-${b.id}`, batchId: b.id, type: 'received', quantityDelta: b.quantity,
  reason: 'Opening demo stock', reference: '', actor: 'Demo seed',
  createdAt: new Date(Date.now() - 7 * 86_400_000).toISOString(),
}));

// Usage history for one medicine, so its consumption can be estimated.
transactions[0].quantityDelta += 60;
transactions.push({ id: 't-use', batchId: 'b1', type: 'dispensed', quantityDelta: -60, reason: 'Demo dispensing',
  reference: '', actor: 'Demo seed', createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString() });

// Reorder settings per medicine (one shared set in this demo).
const policies = {
  m1: { targetStock: 500, safetyStock: 100, leadTimeDays: 14 },
  m2: { targetStock: 1500, safetyStock: 250, leadTimeDays: 14 },
  m3: { targetStock: 300, safetyStock: 50, leadTimeDays: 7 },
};

const orders = [
  { id: 'po1', facilityId: 'f1', medicineId: 'm3', quantity: 100, receivedQuantity: 0, supplier: 'Demo Supplier Ltd',
    status: 'ordered', expectedDate: daysFromNow(5), note: '' },
];

const daysLeft = (date) => Math.round((Date.parse(date) - Date.parse(daysFromNow(0))) / 86_400_000);

// The REAL backend must do these calculations and checks. They live here only to imitate it.
const label = (m) => `${m.genericName} ${m.strength}`;

function getAlerts({ params }) {
  const all = batches.filter((b) => b.facilityId === params.get('facilityId'));
  const tracked = medicines.filter((m) => all.some((b) => b.medicineId === m.id));
  const own = all.filter((b) => b.quantity > 0); // empty batches need no expiry alert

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
    value: b.unitCost === undefined ? null : b.quantity * b.unitCost,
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

// A batch plus the fields the server works out for the screen.
function describe(b) {
  const m = medicines.find((item) => item.id === b.medicineId);
  const days = daysLeft(b.expiryDate);
  const status = b.quantity === 0 ? 'depleted' : days <= 0 ? 'expired' : 'available';
  return { ...b, medicineName: label(m), unit: m.unit, daysToExpiry: days, status,
    usableQuantity: status === 'available' ? b.quantity : 0 };
}

// Like a real server: work out who is asking from the token, then check their role.
function requireStaff(token, facilityId, roles) {
  const user = users.find((u) => token === `mock:${u.email}`);
  if (!user) throw new ApiError('Please sign in again.', 401);
  const member = user.facilities.find((f) => f.facilityId === facilityId);
  if (!member || (roles && !roles.includes(member.role))) throw new ApiError('You are not allowed to do this.', 403);
  return user;
}
const STOCK_ROLES = ['admin', 'facility_manager', 'stock_officer'];

function getInventory({ params, token }) {
  requireStaff(token, params.get('facilityId'));
  return batches.filter((b) => b.facilityId === params.get('facilityId'))
    .map(describe).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

function findBatch(id) {
  const batch = batches.find((b) => b.id === id);
  if (!batch) throw new ApiError('Batch not found.', 404);
  return batch;
}

function getBatch({ ids, token }) {
  const batch = findBatch(ids[0]);
  requireStaff(token, batch.facilityId);
  return { ...describe(batch), transactions: transactions.filter((t) => t.batchId === batch.id).reverse() };
}

function createTransaction({ ids, body, token }) {
  const batch = findBatch(ids[0]);
  const user = requireStaff(token, batch.facilityId, STOCK_ROLES);
  const { type, quantityDelta: delta } = body;
  const expired = daysLeft(batch.expiryDate) <= 0;
  const fields = missing(body, ['type', 'reason']);

  if (type && !['received', 'dispensed', 'adjusted', 'damaged', 'expired', 'transferred'].includes(type)) fields.type = 'Unknown type';
  else if (expired && ['received', 'dispensed', 'transferred'].includes(type)) fields.type = 'Not allowed: this batch has expired';
  else if (!expired && type === 'expired') fields.type = 'This batch has not expired';

  const wrongSign = type !== 'adjusted' && (type === 'received') !== (delta > 0);
  if (!Number.isInteger(delta) || delta === 0 || wrongSign) fields.quantity = 'Enter a whole number above 0';
  else if (batch.quantity + delta < 0) fields.quantity = `Only ${batch.quantity} in this batch`;
  invalid(fields);

  batch.quantity += delta;
  const transaction = { id: crypto.randomUUID(), batchId: batch.id, type, quantityDelta: delta,
    reason: body.reason, reference: body.reference ?? '', actor: user.name, createdAt: new Date().toISOString() };
  transactions.push(transaction);
  return { transaction, batch: describe(batch) };
}

const BUYER_ROLES = ['admin', 'facility_manager', 'procurement_officer'];
const NEXT_STATUS = {
  pending: ['approved', 'rejected', 'deferred'],
  deferred: ['approved', 'rejected'],
  approved: ['ordered'],
  ordered: ['partially_received', 'received'],
  partially_received: ['partially_received', 'received'],
};
const describeOrder = (o) => {
  const m = medicines.find((item) => item.id === o.medicineId);
  return { ...o, medicineName: label(m), unit: m.unit, nextStatuses: NEXT_STATUS[o.status] ?? [] };
};

function getRecommendations({ params, token }) {
  const facilityId = params.get('facilityId');
  requireStaff(token, facilityId, [...BUYER_ROLES, 'stock_officer']);
  const own = batches.filter((b) => b.facilityId === facilityId);

  return medicines.filter((m) => policies[m.id] && own.some((b) => b.medicineId === m.id)).map((m) => {
    const { targetStock, safetyStock, leadTimeDays } = policies[m.id];
    const mine = own.filter((b) => b.medicineId === m.id).map(describe);
    const usableStock = mine.reduce((sum, b) => sum + b.usableQuantity, 0);
    const mineOrders = orders.filter((o) => o.facilityId === facilityId && o.medicineId === m.id);
    const incomingQuantity = mineOrders.filter((o) => ['ordered', 'partially_received'].includes(o.status))
      .reduce((sum, o) => sum + o.quantity - o.receivedQuantity, 0);
    const since = Date.now() - 30 * 86_400_000;
    const used = transactions.filter((t) => t.type === 'dispensed' && Date.parse(t.createdAt) >= since
      && mine.some((b) => b.id === t.batchId)).reduce((sum, t) => sum - t.quantityDelta, 0);
    const adc = used > 0 ? used / 30 : null;
    const reorderPoint = adc === null ? null : Math.ceil(adc * leadTimeDays + safetyStock);
    const suggestedQuantity = Math.max(0, targetStock - usableStock - incomingQuantity);

    return {
      medicineId: m.id, name: label(m), unit: m.unit, usableStock, minStock: m.minStock, targetStock,
      incomingQuantity, averageDailyConsumption: adc, reorderPoint,
      daysOfStock: adc === null ? null : Math.floor(usableStock / adc),
      nearExpiryQuantity: mine.filter((b) => b.usableQuantity && b.daysToExpiry <= 90)
        .reduce((sum, b) => sum + b.quantity, 0),
      needsReview: usableStock < m.minStock || (reorderPoint !== null && usableStock <= reorderPoint),
      openRequests: mineOrders.filter((o) => ['pending', 'deferred', 'approved'].includes(o.status)).length,
      suggestedQuantity,
      explanation: `Target ${targetStock} - usable ${usableStock} - incoming ${incomingQuantity}, never below 0 = ${suggestedQuantity}`,
    };
  });
}

function getRequests({ params, token }) {
  requireStaff(token, params.get('facilityId'), [...BUYER_ROLES, 'stock_officer']);
  return orders.filter((o) => o.facilityId === params.get('facilityId')).map(describeOrder).reverse();
}

const wholeAboveZero = (n) => Number.isInteger(n) && n > 0;

function createRequest({ body, token }) {
  requireStaff(token, body.facilityId, BUYER_ROLES);
  const fields = missing(body, ['medicineId', 'quantity', 'supplier']);
  if (!fields.quantity && !wholeAboveZero(body.quantity)) fields.quantity = 'Enter a whole number above 0';
  invalid(fields);
  const order = { ...body, id: crypto.randomUUID(), status: 'pending', receivedQuantity: 0, note: '' };
  orders.push(order);
  return describeOrder(order);
}

function updateRequest({ ids, body, token }) {
  const order = orders.find((o) => o.id === ids[0]);
  if (!order) throw new ApiError('Request not found.', 404);
  requireStaff(token, order.facilityId, BUYER_ROLES);
  const { status, quantity, receivedQuantity, note = '' } = body;
  const fields = {};
  const receiving = ['partially_received', 'received'].includes(status);

  if (!NEXT_STATUS[order.status]?.includes(status)) fields.status = 'Not allowed from the current status';
  if (status === 'approved' && !wholeAboveZero(quantity)) fields.quantity = 'Enter the approved quantity';
  if (['rejected', 'deferred'].includes(status) && !note.trim()) fields.note = 'Give a reason';
  if (receiving) {
    const total = order.receivedQuantity + receivedQuantity;
    if (!wholeAboveZero(receivedQuantity)) fields.receivedQuantity = 'Enter the quantity that arrived';
    else if (status === 'partially_received' && total >= order.quantity) fields.receivedQuantity = 'That completes the order: choose Received';
    else if (status === 'received' && total !== order.quantity) fields.receivedQuantity = `Expected ${order.quantity - order.receivedQuantity} to complete`;
  }
  invalid(fields);

  if (status === 'approved') order.quantity = quantity;
  if (receiving) order.receivedQuantity += receivedQuantity;
  Object.assign(order, { status, note });
  return describeOrder(order);
}

// ---- Public discovery: never return quantities or procurement records ----
const sites = [
  { facilityId: 'f1', name: 'Demo Clinic A', type: 'clinic', address: 'Demo address, Nairobi', lat: -1.2864, lng: 36.8172, hoursOld: 2 },
  { facilityId: 'f2', name: 'Demo Pharmacy B', type: 'pharmacy', address: 'Demo address, Westlands', lat: -1.2675, lng: 36.8108, hoursOld: 5 },
  { facilityId: 'f3', name: 'Demo Pharmacy C', type: 'pharmacy', address: 'Demo address, Thika', lat: -1.0396, lng: 37.09, hoursOld: 240 },
];
batches.push({ id: 'b6', facilityId: 'f3', medicineId: 'm1', batchNumber: 'DEMO-006', quantity: 300, expiryDate: daysFromNow(200), unitCost: 8 });

function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

function findFacilities({ params }) {
  const medId = params.get('medicineId');
  const medicine = medId ? medicines.find((m) => m.id === medId) : null;
  if (medId && !medicine) throw new ApiError('Medicine not found.', 404);
  const here = params.has('lat') ? { lat: Number(params.get('lat')), lng: Number(params.get('lng')) } : null;

  return sites.filter((s) => !params.get('type') || s.type === params.get('type')).flatMap((s) => {
    const mine = batches.filter((b) => b.facilityId === s.facilityId && (!medicine || b.medicineId === medicine.id)).map(describe);
    if (medicine && !mine.length) return [];
    const usable = mine.reduce((sum, b) => sum + b.usableQuantity, 0);
    const isStale = s.hoursOld > 48;
    const threshold = medicine ? medicine.minStock : 1;
    const availability = isStale ? 'unconfirmed' : usable === 0 ? 'out_of_stock'
      : usable < threshold ? 'low_stock' : 'in_stock';
    return [{ facilityId: s.facilityId, name: s.name, type: s.type, address: s.address, phone: null,
      latitude: s.lat, longitude: s.lng,
      availability, isStale, lastUpdatedAt: new Date(Date.now() - s.hoursOld * 3_600_000).toISOString(),
      ...(here && { distanceKm: distanceKm(here, s) }) }];
  }).sort((a, b) => a.isStale - b.isStale || (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
}

function login({ body }) {
  const user = users.find((u) => u.email === String(body.email).trim().toLowerCase());
  if (!user || body.password !== DEMO_PASSWORD) throw new ApiError('Email or password is incorrect.', 401);
  return { token: `mock:${user.email}`, user };
}

function getMedicines({ params }) {
  const term = (params.get('search') ?? '').trim().toLowerCase();
  return medicines.filter((m) => `${m.genericName} ${m.brand ?? ''} ${m.strength}`.toLowerCase().includes(term));
}

function createMedicine({ body, token }) {
  const user = users.find((u) => token === `mock:${u.email}`);
  if (!user?.facilities.some((f) => ['facility_manager', 'stock_officer'].includes(f.role))) {
    throw new ApiError('You are not allowed to do this.', 403);
  }
  invalid(missing(body, ['genericName', 'strength', 'dosageForm', 'unit']));
  const same = (m) => ['genericName', 'brand', 'strength', 'dosageForm', 'unit']
    .every((k) => (m[k] ?? '').toLowerCase() === (body[k] ?? '').toLowerCase());
  if (medicines.some(same)) throw new ApiError('This medicine is already in the catalogue.', 409);
  const medicine = { ...body, id: crypto.randomUUID(), minStock: 0 };
  medicines.push(medicine);
  return medicine;
}

function createBatch({ body, token }) {
  const user = requireStaff(token, body.facilityId, STOCK_ROLES);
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
  transactions.push({ id: crypto.randomUUID(), batchId: batch.id, type: 'received', quantityDelta: batch.quantity,
    reason: 'New batch received', reference: '', actor: user.name, createdAt: new Date().toISOString() });
  return batch;
}

const routes = {
  'POST /auth/login': login,
  'GET /procurement/recommendations': getRecommendations,
  'GET /procurement/requests': getRequests,
  'POST /procurement/requests': createRequest,
  'PATCH /procurement/:id/status': updateRequest,
  'GET /discovery/medicines': getMedicines,
  'GET /discovery/facilities': findFacilities,
  'GET /inventory/alerts': getAlerts,
  'GET /medicines': getMedicines,
  'POST /medicines': createMedicine,
  'POST /inventory/batches': createBatch,
  'GET /inventory': getInventory,
  'GET /inventory/batches/:id': getBatch,
  'POST /inventory/batches/:id/transactions': createTransaction,
};

function match(method, pathname) {
  for (const [route, handler] of Object.entries(routes)) {
    const found = `${method} ${pathname}`.match(new RegExp(`^${route.replace(':id', '([^/]+)')}$`));
    if (found) return { handler, ids: found.slice(1).map(decodeURIComponent) };
  }
  throw new ApiError(`No mock for ${method} ${pathname}`, 404);
}

export async function mockRequest(method, path, body, token) {
  await new Promise((resolve) => setTimeout(resolve, 300)); // so loading states are visible
  const url = new URL(path, 'http://mock');
  const { handler, ids } = match(method, url.pathname);
  return { data: structuredClone(handler({ params: url.searchParams, body, token, ids })) };
}
