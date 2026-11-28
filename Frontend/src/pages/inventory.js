import { can } from '../utils/permissions.js';
import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { getFacility } from '../utils/session.js';
import { pageTitle, loading, errorBox, statusBadge } from '../components/ui.js';

const FILTERS = [
  ['all', 'All batches', () => true],
  ['30', 'Expiring within 30 days', (b) => b.status === 'available' && b.daysToExpiry <= 30],
  ['60', 'Expiring within 60 days', (b) => b.status === 'available' && b.daysToExpiry <= 60],
  ['90', 'Expiring within 90 days', (b) => b.status === 'available' && b.daysToExpiry <= 90],
  ['expired', 'Expired', (b) => b.status === 'expired'],
  ['depleted', 'Depleted', (b) => b.status === 'depleted'],
];

const table = (rows) => html`
  <div class="overflow-x-auto">
    <table class="w-full text-left text-sm">
      <thead class="border-b border-slate-200 text-slate-600">
        <tr>${['Medicine', 'Batch', 'On hand', 'Usable', 'Expiry', 'Status'].map((h) => html`<th scope="col" class="p-2">${h}</th>`)}</tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${rows.map((b) => html`
          <tr>
            <th scope="row" class="p-2 font-medium">${b.medicineName}</th>
            <td class="p-2"><a class="text-brand underline" href="#/inventory/batch?id=${encodeURIComponent(b.id)}">${b.batchNumber}</a></td>
            <td class="p-2">${b.quantity}</td>
            <td class="p-2">${b.usableQuantity}</td>
            <td class="p-2 whitespace-nowrap">${b.expiryDate}</td>
            <td class="p-2 whitespace-nowrap">${statusBadge(b)}</td>
          </tr>`)}
      </tbody>
    </table>
  </div>`;

export async function inventoryPage(el) {
  const facility = getFacility();
  const header = pageTitle('Inventory', `Stock by batch at ${facility.name}, earliest expiry first`);
  render(el, [header, loading()]);

  let batches;
  try {
    batches = await api.getInventory(facility.facilityId);
  } catch (error) {
    render(el, [header, errorBox(error.message)]);
    el.querySelector('[data-retry]').addEventListener('click', () => inventoryPage(el));
    return;
  }

  render(el, [header, html`
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <div class="grow">
        <label for="find" class="mb-1 block text-sm font-medium">Search medicine or batch</label>
        <input id="find" type="search" class="input" />
      </div>
      <div>
        <label for="filter" class="mb-1 block text-sm font-medium">Show</label>
        <select id="filter" class="input">${FILTERS.map(([value, text]) => html`<option value="${value}">${text}</option>`)}</select>
      </div>
      ${can('stock.edit') && html`<a class="btn" href="#/inventory/new">Receive stock</a>`}
    </div>
    <section class="card" data-results aria-live="polite"></section>`]);

  const find = el.querySelector('#find');
  const filter = el.querySelector('#filter');
  function update() {
    const term = find.value.trim().toLowerCase();
    const [, , keep] = FILTERS.find(([value]) => value === filter.value);
    const rows = batches.filter((b) => keep(b) && `${b.medicineName} ${b.batchNumber}`.toLowerCase().includes(term));
    render(el.querySelector('[data-results]'), rows.length ? table(rows) : html`<p class="text-slate-500">No batches match.</p>`);
  }
  find.addEventListener('input', update);
  filter.addEventListener('change', update);
  update();
}
