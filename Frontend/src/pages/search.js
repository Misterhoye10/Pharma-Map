// Public page: patients do not sign in.
import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { pageTitle, loading, errorBox } from '../components/ui.js';
import { dateTime } from '../utils/format.js';

const AVAILABILITY = {
  in_stock: ['Reported in stock', 'bg-teal-100 text-brand-dark'],
  low_stock: ['Reported low stock', 'bg-amber-100 text-warning'],
  out_of_stock: ['Reported out of stock', 'bg-red-100 text-danger'],
  unconfirmed: ['Unconfirmed: information is old', 'bg-slate-200 text-slate-700'],
};

const facilityCard = (f) => {
  const [text, classes] = AVAILABILITY[f.availability] ?? AVAILABILITY.unconfirmed;
  return html`
    <li class="card">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-semibold">${f.name}</h3>
        <span class="rounded-full px-2 py-1 text-xs font-semibold ${classes}">${text}</span>
      </div>
      <p class="text-sm text-slate-600">${f.type} · ${f.address}${f.distanceKm !== undefined && ` · about ${f.distanceKm} km (straight line)`}</p>
      <p class="text-sm">Phone: ${f.phone ?? 'not available'}</p>
      <p class="text-sm text-slate-500">Last updated ${dateTime(f.lastUpdatedAt)}</p>
    </li>`;
};

export function searchPage(el) {
  render(el, html`
    ${pageTitle('Find medicine', 'Availability is reported by facilities. Call and confirm before you travel.')}
    <div class="card mb-4 grid gap-3 md:grid-cols-3">
      <div>
        <label for="term" class="mb-1 block text-sm font-medium">Medicine name</label>
        <input id="term" type="search" class="input" placeholder="e.g. amoxicillin" />
      </div>
      <div>
        <label for="type" class="mb-1 block text-sm font-medium">Facility type</label>
        <select id="type" class="input">
          <option value="">All</option><option value="clinic">Clinic</option><option value="pharmacy">Pharmacy</option>
        </select>
      </div>
      <div class="self-end">
        <button type="button" class="btn w-full" data-locate>Use my location (optional)</button>
        <p data-location role="status" class="mt-1 text-sm text-slate-600"></p>
      </div>
    </div>
    <div data-matches class="mb-4 flex flex-wrap gap-2"></div>
    <div data-results aria-live="polite"></div>`);

  const $ = (selector) => el.querySelector(selector);
  let medicineId = null;
  let position = null;
  let searchRun = 0;
  let resultRun = 0;
  let timer;

  async function showFacilities() {
    if (!medicineId) return;
    const mine = ++resultRun;
    render($('[data-results]'), loading());
    try {
      const found = await api.findFacilities({ medicineId, type: $('#type').value, ...position });
      if (mine !== resultRun) return;
      render($('[data-results]'), found.length
        ? html`<ul class="space-y-3">${found.map(facilityCard)}</ul>`
        : html`<p class="card">No participating facility has reported this medicine. That does not mean it is unavailable elsewhere.</p>`);
    } catch (error) {
      if (mine !== resultRun) return;
      render($('[data-results]'), errorBox(error.message));
      $('[data-retry]').addEventListener('click', showFacilities);
    }
  }

  async function search() {
    const mine = ++searchRun;
    const term = $('#term').value.trim();
    medicineId = null;
    resultRun += 1; // drop answers for the previous medicine
    render($('[data-results]'), '');
    if (term.length < 2) return render($('[data-matches]'), '');
    try {
      const medicines = await api.findMedicines(term);
      if (mine !== searchRun) return;
      render($('[data-matches]'), medicines.length
        ? medicines.map((m) => html`<button type="button" aria-pressed="false" data-id="${m.id}"
            class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm aria-pressed:bg-brand aria-pressed:text-white">
            ${m.genericName} ${m.strength} (${m.dosageForm})</button>`)
        : html`<p>No matching medicine in the catalogue.</p>`);
    } catch (error) {
      if (mine === searchRun) render($('[data-matches]'), html`<p role="alert" class="text-danger">${error.message}</p>`);
    }
  }

  $('#term').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 300); });
  $('#type').addEventListener('change', showFacilities);
  $('[data-matches]').addEventListener('click', (event) => {
    const button = event.target.closest('[data-id]');
    if (!button) return;
    medicineId = button.dataset.id;
    el.querySelectorAll('[data-id]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    showFacilities();
  });
  $('[data-locate]').addEventListener('click', () => {
    const status = $('[data-location]');
    if (!navigator.geolocation) { status.textContent = 'Location is not supported here.'; return; }
    status.textContent = 'Finding you…';
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        // Rounded to about 100 m: enough for distance, less precise about the person.
        position = { lat: coords.latitude.toFixed(3), lng: coords.longitude.toFixed(3) };
        status.textContent = 'Location added.';
        showFacilities();
      },
      () => { status.textContent = 'Location unavailable. Search still works.'; },
      { timeout: 10000 },
    );
  });
}
