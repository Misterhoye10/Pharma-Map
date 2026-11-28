import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { canEditStock, getFacility } from '../utils/session.js';
import { pageTitle, loading, errorBox } from '../components/ui.js';
import { field, formMessage, onSubmit } from '../components/form.js';

// Tomorrow in the user's local time, as YYYY-MM-DD (the format date inputs use).
const tomorrow = () => new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA');

export async function inventoryPage(el, params) {
  const facility = getFacility();
  const header = pageTitle('Receive stock', `Record a new batch at ${facility.name}. The inventory table comes in Stage 2.`);

  if (!canEditStock()) {
    render(el, [header, html`<p class="card">Your role cannot record stock.</p>`]);
    return;
  }

  render(el, [header, loading()]);
  let medicines;
  try {
    medicines = await api.getMedicines();
  } catch (error) {
    render(el, [header, errorBox(error.message)]);
    el.querySelector('[data-retry]').addEventListener('click', () => inventoryPage(el, params));
    return;
  }

  render(el, [header, html`
    <form class="card max-w-lg space-y-3">
      <div>
        <label for="medicineId" class="mb-1 block text-sm font-medium">Medicine</label>
        <select id="medicineId" name="medicineId" class="input" required>
          <option value="">Choose a medicine</option>
          ${medicines.map((m) => html`
            <option value="${m.id}" ${m.id === params.get('medicineId') && html`selected`}>
              ${m.genericName} ${m.strength} (${m.dosageForm}${m.brand ? `, ${m.brand}` : ''})</option>`)}
        </select>
        <p data-error="medicineId" class="mt-1 text-sm text-danger"></p>
        <a href="#/medicines" class="text-sm text-brand underline">Not listed? Add it to the catalogue</a>
      </div>
      ${field('batchNumber', 'Batch number')}
      ${field('quantity', 'Quantity received', { type: 'number', min: 1, step: 1 })}
      ${field('expiryDate', 'Expiry date', { type: 'date', min: tomorrow() })}
      ${field('unitCost', 'Unit cost (optional)', { type: 'number', min: 0, step: '0.01', required: false })}
      <button type="submit" class="btn">Save batch</button>
      ${formMessage()}
    </form>`]);

  const form = el.querySelector('form');
  onSubmit(form, async (values) => {
    const batch = await api.createBatch({
      facilityId: facility.facilityId,
      medicineId: values.medicineId,
      batchNumber: values.batchNumber.trim(),
      quantity: Number(values.quantity), // form values are always text
      expiryDate: values.expiryDate,
      ...(values.unitCost !== '' && { unitCost: Number(values.unitCost) }),
    });
    form.reset();
    return `Batch ${batch.batchNumber} saved. Check the dashboard.`;
  });
}
