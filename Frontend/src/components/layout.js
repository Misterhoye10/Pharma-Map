import { html, render } from '../utils/html.js';

const links = [
  ['/dashboard', 'Dashboard'], ['/medicines', 'Medicines'], ['/inventory', 'Inventory'],
  ['/procurement', 'Procurement'], ['/search', 'Find medicine'], ['/appointments', 'Appointments'],
];

export function renderLayout(root) {
  render(root, html`
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto max-w-6xl px-4 py-3">
        <div class="flex items-center justify-between">
          <a href="#/dashboard" class="text-lg font-bold text-brand">Pharma Map</a>
          <span class="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-warning">Demo data</span>
        </div>
        <nav aria-label="Main" class="mt-2 flex flex-wrap gap-1">
          ${links.map(([path, label]) => html`
            <a href="#${path}" data-path="${path}"
               class="rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 aria-[current=page]:bg-brand aria-[current=page]:text-white">${label}</a>`)}
        </nav>
      </div>
    </header>
    <main id="page" class="mx-auto max-w-6xl px-4 py-6"></main>`);
}

export function highlightLink(path) {
  document.querySelectorAll('[data-path]').forEach((link) => {
    if (link.dataset.path === path) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
