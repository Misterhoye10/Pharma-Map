import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { getFacility } from '../utils/session.js';
import { pageTitle, statCard, loading, errorBox } from '../components/ui.js';

const list = (title, items, empty, row) => html`
  <section class="card">
    <h2 class="mb-2 font-semibold">${title}</h2>
    ${items.length
      ? html`<ul class="divide-y divide-slate-100">${items.map((item) => html`<li class="py-2">${row(item)}</li>`)}</ul>`
      : html`<p class="text-slate-500">${empty}</p>`}
  </section>`;

export async function dashboardPage(el) {
  const header = pageTitle('Facility dashboard', `Stock that needs attention at ${getFacility().name}`);
  render(el, [header, loading()]);

  try {
    const data = await api.getAlerts(getFacility().facilityId);
    render(el, [header, html`
      <div class="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        ${statCard('Tracked medicines', data.trackedMedicines)}
        ${statCard('Low stock', data.lowStock.length, 'text-warning')}
        ${statCard('Expiring in 90 days', data.expiring.length, 'text-warning')}
        ${statCard('Expired batches', data.expired.length, 'text-danger')}
      </div>
      <div class="grid gap-4 md:grid-cols-3">
        ${list('Low stock', data.lowStock, 'No low-stock medicines.', (m) => html`
          <p class="font-medium">${m.name}</p>
          <p class="text-sm text-slate-600">${m.usableQuantity} usable ${m.unit}s (minimum ${m.minStock})</p>`)}
        ${list('Expiring soon', data.expiring, 'Nothing expiring within 90 days.', (b) => html`
          <p class="font-medium">${b.medicineName}</p>
          <p class="text-sm text-slate-600">${b.batchNumber}: ${b.quantity} units, ${b.daysToExpiry} days left</p>`)}
        ${list('Expired', data.expired, 'No expired stock.', (b) => html`
          <p class="font-medium">${b.medicineName}</p>
          <p class="text-sm text-danger">${b.batchNumber}: ${b.quantity} units, expired ${b.expiryDate}</p>`)}
      </div>
      <p class="mt-4 text-sm text-slate-500">Last updated ${new Date(data.lastUpdatedAt).toLocaleString()}</p>`]);
  } catch (error) {
    render(el, [header, errorBox(error.message)]);
    el.querySelector('[data-retry]').addEventListener('click', () => dashboardPage(el));
  }
}
