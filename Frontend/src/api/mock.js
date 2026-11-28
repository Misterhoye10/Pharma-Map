// Fake backend. It follows docs/API_CONTRACT.md so the real one can replace it.
// All names and numbers are invented demo data.
const daysFromNow = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

const medicines = [
  { id: 'm1', genericName: 'Amoxicillin', strength: '500 mg', dosageForm: 'capsule', unit: 'capsule', minStock: 200 },
  { id: 'm2', genericName: 'Paracetamol', strength: '500 mg', dosageForm: 'tablet', unit: 'tablet', minStock: 500 },
  { id: 'm3', genericName: 'Oral rehydration salts', strength: '20.5 g', dosageForm: 'sachet', unit: 'sachet', minStock: 100 },
];

const batches = [
  { id: 'b1', medicineId: 'm1', batchNumber: 'DEMO-001', quantity: 120, expiryDate: daysFromNow(25) },
  { id: 'b2', medicineId: 'm2', batchNumber: 'DEMO-002', quantity: 1400, expiryDate: daysFromNow(300) },
  { id: 'b3', medicineId: 'm3', batchNumber: 'DEMO-003', quantity: 60, expiryDate: daysFromNow(75) },
  { id: 'b4', medicineId: 'm3', batchNumber: 'DEMO-004', quantity: 15, expiryDate: daysFromNow(-3) },
];

const daysLeft = (date) => Math.round((Date.parse(date) - Date.parse(daysFromNow(0))) / 86_400_000);

// The REAL backend must do these calculations. They live here only to imitate it.
function getAlerts() {
  const stock = medicines.map((m) => ({
    medicineId: m.id,
    name: `${m.genericName} ${m.strength}`,
    unit: m.unit,
    minStock: m.minStock,
    usableQuantity: batches
      .filter((b) => b.medicineId === m.id && daysLeft(b.expiryDate) > 0)
      .reduce((sum, b) => sum + b.quantity, 0),
  }));

  const flagged = batches.map((b) => ({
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

const routes = { 'GET /inventory/alerts': getAlerts };

export async function mockRequest(method, path) {
  await new Promise((resolve) => setTimeout(resolve, 300)); // so loading states are visible
  const handler = routes[`${method} ${path.split('?')[0]}`];
  if (!handler) throw new Error(`No mock for ${method} ${path}`);
  return { data: handler() };
}
