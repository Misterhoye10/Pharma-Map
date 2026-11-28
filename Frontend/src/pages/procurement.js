import { can } from '../utils/permissions.js';
import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { getFacility } from '../utils/session.js';
import { pageTitle, loading, errorBox } from '../components/ui.js';
import { field, formMessage, onSubmit } from '../components/form.js';

const STATUS = {
  pending: 'Pending review', approved: 'Approved', rejected: 'Rejected', deferred: 'Deferred',
  ordered: 'Ordered', partially_received: 'Partially received', received: 'Received',
};

const fact = (label, value) => html`<div><dt class="text-slate-500">${label}</dt><dd class="font-semibold">${value}</dd></div>`;

const recommendation = (r) => html`
  <article class="card">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 class="font-semibold">${r.name}</h3>
      <span class="rounded-full px-2 py-1 text-xs font-semibold ${r.needsReview ? 'bg-amber-100 text-warning' : 'bg-slate-100 text-slate-700'}">
        ${r.needsReview ? 'Needs review' : 'No urgent need'}</span>
    </div>
    <dl class="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
      ${fact('Usable stock', r.usableStock)} ${fact('Minimum', r.minStock)}
      ${fact('Target', r.targetStock)} ${fact('Incoming', r.incomingQuantity)}
      ${fact('Daily use', r.averageDailyConsumption === null ? 'Insufficient usage data' : r.averageDailyConsumption.toFixed(1))}
      ${fact('Days of stock', r.daysOfStock ?? 'Insufficient usage data')}
      ${fact('Reorder point', r.reorderPoint ?? 'Insufficient usage data')}
      ${fact('Expiring in 90 days', r.nearExpiryQuantity)}
    </dl>
    <p class="mt-3 text-sm"><strong>Suggested to review: ${r.suggestedQuantity} ${r.unit}s.</strong> ${r.explanation}</p>
    ${r.openRequests > 0 && html`<p class="mt-1 text-sm font-medium text-warning">Open request already exists. Check below before adding another.</p>`}
    ${can('procurement.decide') && html`
      <details class="mt-3">
        <summary class="cursor-pointer font-medium text-brand">Create request</summary>
        <form data-create="${r.medicineId}" class="mt-3 grid gap-3 md:grid-cols-3">
          ${field('quantity', 'Quantity', { id: `q-${r.medicineId}`, type: 'number', min: 1, step: 1, value: r.suggestedQuantity })}
          ${field('supplier', 'Supplier', { id: `s-${r.medicineId}` })}
          ${field('expectedDate', 'Expected delivery (optional)', { id: `d-${r.medicineId}`, type: 'date', required: false })}
          <div><button type="submit" class="btn">Submit for review</button></div>
          ${formMessage()}
        </form>
      </details>`}
  </article>`;

const order = (o) => html`
  <article class="card">
    <h3 class="font-semibold">${o.medicineName}: ${o.quantity} ${o.unit}s</h3>
    <p class="text-sm text-slate-600">${o.supplier} · <strong>${STATUS[o.status] ?? o.status}</strong>
      · received ${o.receivedQuantity} of ${o.quantity}${o.expectedDate && ` · expected ${o.expectedDate}`}</p>
    ${o.note && html`<p class="text-sm break-words">Note: ${o.note}</p>`}
    ${['partially_received', 'received'].includes(o.status) && html`
      <a class="text-sm text-brand underline" href="#/inventory/new?medicineId=${encodeURIComponent(o.medicineId)}">Record the delivered batch in inventory</a>`}
    ${can('procurement.decide') && o.nextStatuses.length > 0 && html`
      <form data-order="${o.id}" class="mt-3 grid items-start gap-3 md:grid-cols-3">
        <div>
          <label for="st-${o.id}" class="mb-1 block text-sm font-medium">Decision</label>
          <select id="st-${o.id}" name="status" class="input" required>
            <option value="">Choose</option>
            ${o.nextStatuses.map((s) => html`<option value="${s}">${STATUS[s]}</option>`)}
          </select>
          <p data-error="status" class="mt-1 text-sm text-danger"></p>
        </div>
        <div data-when="approved" hidden>
          ${field('quantity', 'Approved quantity', { id: `aq-${o.id}`, type: 'number', min: 1, step: 1, value: o.quantity, required: false })}
        </div>
        <div data-when="partially_received received" hidden>
          ${field('receivedQuantity', 'Quantity that arrived', { id: `rq-${o.id}`, type: 'number', min: 1, step: 1, required: false })}
        </div>
        <div data-when="approved rejected deferred" hidden>
          ${field('note', 'Note (required to reject or defer)', { id: `n-${o.id}`, required: false })}
        </div>
        <div class="md:col-span-3"><button type="submit" class="btn">Save decision</button></div>
        ${formMessage()}
      </form>`}
  </article>`;

export async function procurementPage(el, params, notice = '') {
  const facility = getFacility();
  const header = pageTitle('Procurement review', `Planning aid for ${facility.name}. Nothing is ordered automatically.`);
  render(el, [header, loading()]);

  let recommendations;
  let requests;
  try {
    [recommendations, requests] = await Promise.all([
      api.getRecommendations(facility.facilityId), api.getRequests(facility.facilityId),
    ]);
  } catch (error) {
    render(el, [header, errorBox(error.message)]);
    el.querySelector('[data-retry]').addEventListener('click', () => procurementPage(el, params));
    return;
  }

  recommendations.sort((a, b) => b.needsReview - a.needsReview);
  render(el, [header, html`
    <p role="status" class="mb-3 font-medium text-brand">${notice}</p>
    <h2 class="mb-2 text-lg font-semibold">Stock position</h2>
    <div class="mb-8 space-y-3">
      ${recommendations.length ? recommendations.map(recommendation) : html`<p class="card">No medicines with reorder settings.</p>`}
    </div>
    <h2 class="mb-2 text-lg font-semibold">Requests</h2>
    <div class="space-y-3">${requests.length ? requests.map(order) : html`<p class="card">No requests yet.</p>`}</div>`]);

  el.querySelectorAll('[data-create]').forEach((form) => onSubmit(form, async (v) => {
    await api.createRequest({
      facilityId: facility.facilityId, medicineId: form.dataset.create,
      quantity: Number(v.quantity), supplier: v.supplier.trim(),
      ...(v.expectedDate && { expectedDate: v.expectedDate }),
    });
    await procurementPage(el, params, 'Request submitted for review.');
  }));

  el.querySelectorAll('[data-order]').forEach((form) => {
    form.elements.status.addEventListener('change', (event) => {
      form.querySelectorAll('[data-when]').forEach((box) => {
        box.hidden = !box.dataset.when.split(' ').includes(event.target.value);
      });
    });
    onSubmit(form, async (v) => {
      await api.updateRequest(form.dataset.order, {
        status: v.status, note: v.note.trim(),
        ...(v.status === 'approved' && { quantity: Number(v.quantity) }),
        ...(v.status.endsWith('received') && { receivedQuantity: Number(v.receivedQuantity) }),
      });
      await procurementPage(el, params, 'Decision saved.');
    });
  });
}
