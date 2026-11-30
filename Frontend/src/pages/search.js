// Public page: patients do not sign in.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { pageTitle, loading, errorBox } from '../components/ui.js';
import { dateTime } from '../utils/format.js';

const AVAILABILITY = {
  in_stock: ['Reported in stock', 'bg-teal-100 text-brand-dark', '#0f766e'],
  low_stock: ['Reported low stock', 'bg-amber-100 text-warning', '#b45309'],
  out_of_stock: ['Reported out of stock', 'bg-red-100 text-danger', '#b91c1c'],
  unconfirmed: ['Unconfirmed: information is old', 'bg-slate-200 text-slate-700', '#64748b'],
};

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC_MAP[c]);

const facilityCard = (f) => {
  const [text, classes] = AVAILABILITY[f.availability] ?? AVAILABILITY.unconfirmed;
  const hasCoords = typeof f.latitude === 'number' && typeof f.longitude === 'number';
  return html`
    <li class="card">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-semibold">${f.name}</h3>
        <span class="rounded-full px-2 py-1 text-xs font-semibold ${classes}">${text}</span>
      </div>
      <p class="text-sm text-slate-600">${f.type} · ${f.address}${f.distanceKm !== undefined && ` · about ${f.distanceKm} km (straight line)`}</p>
      <div class="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p>Phone: ${f.phone ?? 'not available'}</p>
        ${hasCoords && html`
          <button type="button" data-focus="${f.facilityId}" class="font-medium text-brand underline">Show on map</button>`}
      </div>
      <p class="text-sm text-slate-500">Last updated ${dateTime(f.lastUpdatedAt)}</p>
    </li>`;
};

export function searchPage(el) {
  render(el, html`
    ${pageTitle('Find medicine', 'Availability is reported by participating facilities. Call and confirm before you travel.')}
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
    <section class="mb-4">
      <div id="pharma-map" class="z-0 h-80 w-full rounded-xl border border-slate-200 bg-slate-100 shadow-sm"
           role="region" aria-label="Participating facilities map"></div>
      <div class="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
        <span class="inline-flex items-center gap-1"><span class="inline-block h-2.5 w-2.5 rounded-full bg-[#0f766e]"></span>In stock</span>
        <span class="inline-flex items-center gap-1"><span class="inline-block h-2.5 w-2.5 rounded-full bg-[#b45309]"></span>Low stock</span>
        <span class="inline-flex items-center gap-1"><span class="inline-block h-2.5 w-2.5 rounded-full bg-[#b91c1c]"></span>Out of stock</span>
        <span class="inline-flex items-center gap-1"><span class="inline-block h-2.5 w-2.5 rounded-full bg-[#64748b]"></span>Unconfirmed</span>
        <span class="inline-flex items-center gap-1"><span class="inline-block h-2.5 w-2.5 rounded-full bg-[#1d4ed8]"></span>Your location</span>
      </div>
    </section>
    <div data-results aria-live="polite"></div>`);

  const $ = (selector) => el.querySelector(selector);
  let medicineId = null;
  let position = null;
  let searchRun = 0;
  let resultRun = 0;
  let timer;

  // Initialize Leaflet + OpenStreetMap with a global view before bounds fit returned facilities.
  const map = L.map($('#pharma-map')).setView([20, 0], 2);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  const markerLayer = L.layerGroup().addTo(map);
  const markerByFacility = new Map();

  function updateMap(facilities) {
    markerLayer.clearLayers();
    markerByFacility.clear();
    const points = [];

    if (position) {
      const lat = Number(position.lat);
      const lng = Number(position.lng);
      points.push([lat, lng]);
      L.circleMarker([lat, lng], {
        radius: 8,
        color: '#1e3a8a',
        fillColor: '#1d4ed8',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup('<strong>Your approximate location</strong>')
        .addTo(markerLayer);
    }

    for (const f of facilities) {
      if (typeof f.latitude !== 'number' || typeof f.longitude !== 'number') continue;
      const [statusLabel, , color] = AVAILABILITY[f.availability] ?? AVAILABILITY.unconfirmed;
      const marker = L.circleMarker([f.latitude, f.longitude], {
        radius: 9,
        color: '#ffffff',
        fillColor: color,
        fillOpacity: 0.92,
        weight: 2,
      });
      const distLine = f.distanceKm !== undefined ? `<br/>~${esc(f.distanceKm)} km away` : '';
      marker.bindPopup(
        `<strong>${esc(f.name)}</strong><br/>${esc(statusLabel)}<br/>${esc(f.address)}${distLine}<br/>Phone: ${esc(f.phone ?? 'not available')}`,
      );
      marker.addTo(markerLayer);
      markerByFacility.set(f.facilityId, marker);
      points.push([f.latitude, f.longitude]);
    }

    if (points.length === 1) {
      map.setView(points[0], 13);
    } else if (points.length > 1) {
      map.fitBounds(points, { padding: [36, 36], maxZoom: 14 });
    }
  }

  async function showFacilities() {
    const mine = ++resultRun;
    render($('[data-results]'), loading());
    try {
      const params = {
        ...(medicineId && { medicineId }),
        ...($('#type').value && { type: $('#type').value }),
        ...position,
      };
      const found = await api.findFacilities(params);
      if (mine !== resultRun) return;
      updateMap(found);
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
    if (term.length < 2) {
      render($('[data-matches]'), '');
      showFacilities();
      return;
    }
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
  $('[data-results]').addEventListener('click', (event) => {
    const button = event.target.closest('[data-focus]');
    if (!button) return;
    const marker = markerByFacility.get(button.dataset.focus);
    if (!marker) return;
    map.setView(marker.getLatLng(), 13, { animate: true });
    marker.openPopup();
    $('#pharma-map').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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

  // Load participating facilities on initial visit so the map is immediately populated.
  showFacilities();
}
