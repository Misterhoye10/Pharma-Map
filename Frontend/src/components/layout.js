import { html, render } from '../utils/html.js';
import { getUser, getFacility, setFacility, signOut } from '../utils/session.js';
import { can, roleLabel } from '../utils/permissions.js';

// [address, label, permission needed]
const staffLinks = [
  ['/dashboard', 'Dashboard', 'inventory.view'], ['/medicines', 'Medicines', 'inventory.view'],
  ['/inventory', 'Inventory', 'inventory.view'], ['/procurement', 'Procurement', 'procurement.view'],
  ['/search', 'Find medicine'],
];
const publicLinks = [['/', 'Home'], ['/search', 'Find medicine'], ['/login', 'Staff sign in']];

export function renderLayout(root) {
  render(root, html`
    <header class="border-b border-slate-200 bg-white"></header>
    <main id="page" class="mx-auto max-w-6xl px-4 py-6"></main>`);
}

export function renderHeader(path, onFacilityChange) {
  const user = getUser();
  const facility = getFacility();
  const header = document.querySelector('header');

  render(header, html`
    <div class="mx-auto max-w-6xl px-4 py-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <a href="#/" class="text-lg font-bold text-brand">Pharma Map</a>
        <div class="flex flex-wrap items-center gap-3 text-sm">
          <span class="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-warning">Demo data</span>
          ${user && html`
            ${user.facilities.length > 1
              ? html`<select aria-label="Facility" data-facility class="input w-auto">
                  ${user.facilities.map((f) => html`
                    <option value="${f.facilityId}" ${f.facilityId === facility.facilityId && html`selected`}>${f.name}</option>`)}
                </select>`
              : html`<span>${facility?.name}</span>`}
            <span class="capitalize text-slate-600">${roleLabel(facility?.role)}</span>
            <button type="button" data-signout class="font-medium text-brand underline">Sign out</button>`}
        </div>
      </div>
      <nav aria-label="Main" class="mt-2 flex flex-wrap gap-1">
        ${(user ? staffLinks.filter(([, , needs]) => !needs || can(needs)) : publicLinks).map(([link, label]) => html`
          <a href="#${link}" ${(path === link || path.startsWith(`${link}/`)) && html`aria-current="page"`}
             class="rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 aria-[current=page]:bg-brand aria-[current=page]:text-white">${label}</a>`)}
      </nav>
    </div>`);

  header.querySelector('[data-facility]')?.addEventListener('change', (event) => {
    setFacility(event.target.value);
    onFacilityChange();
  });
  header.querySelector('[data-signout]')?.addEventListener('click', () => {
    signOut();
    location.hash = '/login';
  });
}
