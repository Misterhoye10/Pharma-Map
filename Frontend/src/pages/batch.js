import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { canEditStock } from '../utils/session.js';
import { pageTitle, loading, errorBox, statCard, statusBadge } from '../components/ui.js';
import { field, formMessage, onSubmit } from '../components/form.js';
import { TYPE_LABELS, dateTime, signed } from '../utils/format.js';

// Which actions make sense. The server checks this again.
const typesFor = (batch) => (batch.daysToExpiry <= 0
  ? ['expired', 'damaged', 'adjusted']
  : ['dispensed', 'received', 'damaged', 'transferred', 'adjusted']);

const updateForm = (batch) => html`
  <form class="card space-y-3">
    <h2 class="font-semibold">Update stock</h2>
    <div>
      <label for="type" class="mb-1 block text-sm font-medium">What happened?</label>
      <select id="type" name="type" class="input" required>
        <option value="">Choose one</option>
        ${typesFor(batch).map((t) => html`<option value="${t}">${TYPE_LABELS[t]}</option>`)}
      </select>
      <p data-error="type" class="mt-1 text-sm text-danger"></p>
    </div>
    <div data-direction hidden>
      <label for="direction" class="mb-1 block text-sm font-medium">Adjustment direction</label>
      <select id="direction" name="direction" class="input">
        <option value="-1">Decrease</option>
        <option value="1">Increase</option>
      </select>
    </div>
    ${field('quantity', `Quantity (${batch.unit}s)`, { type: 'number', min: 1, step: 1 })}
    ${field('reason', 'Reason')}
    ${field('reference', 'Reference (optional)', { required: false })}
    <p data-preview class="text-sm text-slate-600" aria-live="polite"></p>
    <button type="submit" class="btn w-full">Record change</button>
    ${formMessage()}
  </form>`;

const history = (items) => html`
  <section class="card">
    <h2 class="mb-2 font-semibold">Movement history</h2>
    <ul class="divide-y divide-slate-100">
      ${items.map((t) => html`
        <li class="py-2">
          <p class="font-medium">${TYPE_LABELS[t.type] ?? t.type}: ${signed(t.quantityDelta)}</p>
          <p class="text-sm break-words text-slate-600">${t.reason}${t.reference && ` · Ref: ${t.reference}`}</p>
          <p class="text-sm text-slate-500">${t.actor} · ${dateTime(t.createdAt)}</p>
        </li>`)}
    </ul>
  </section>`;

export async function batchPage(el, params, notice = '') {
  const back = html`<a href="#/inventory" class="text-sm text-brand underline">Back to inventory</a>`;
  render(el, [back, loading()]);

  let batch;
  try {
    batch = await api.getBatch(params.get('id') ?? '');
  } catch (error) {
    render(el, [back, errorBox(error.message)]);
    el.querySelector('[data-retry]').addEventListener('click', () => batchPage(el, params, notice));
    return;
  }

  const editable = canEditStock();
  render(el, [back, pageTitle(batch.medicineName, `Batch ${batch.batchNumber}`), html`
    <p role="status" class="mb-3 font-medium text-brand">${notice}</p>
    <p class="mb-3">${statusBadge(batch)}</p>
    <div class="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
      ${statCard('On hand', batch.quantity)}
      ${statCard('Usable', batch.usableQuantity)}
      ${statCard('Expiry date', batch.expiryDate)}
      ${statCard('Unit cost', batch.unitCost ?? 'Not recorded')}
    </div>
    <div class="grid items-start gap-4 ${editable ? 'md:grid-cols-2' : ''}">
      ${editable && updateForm(batch)}
      ${history(batch.transactions)}
    </div>`]);

  const form = el.querySelector('form');
  if (!form) return;
  const { type, direction, quantity } = form.elements;

  // Staff type a positive number; the action decides whether it adds or removes.
  const delta = () => {
    const sign = type.value === 'received' ? 1 : type.value === 'adjusted' ? Number(direction.value) : -1;
    return sign * Number(quantity.value);
  };

  form.addEventListener('input', () => {
    el.querySelector('[data-direction]').hidden = type.value !== 'adjusted';
    el.querySelector('[data-preview]').textContent = type.value && quantity.value
      ? `On hand will change from ${batch.quantity} to ${batch.quantity + delta()}.` : '';
  });

  onSubmit(form, async (values) => {
    await api.createTransaction(batch.id, {
      type: values.type,
      quantityDelta: delta(),
      reason: values.reason.trim(),
      reference: values.reference.trim(),
    });
    await batchPage(el, params, 'Change recorded.');
  });
}
