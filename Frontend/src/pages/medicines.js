import { can } from '../utils/permissions.js';
import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { pageTitle, loading, errorBox } from '../components/ui.js';
import { field, formMessage, onSubmit } from '../components/form.js';

const row = (m) => html`
  <li class="flex flex-wrap items-center justify-between gap-2 py-3">
    <div>
      <p class="font-medium">${m.genericName} ${m.strength}</p>
      <p class="text-sm text-slate-600">${m.brand || 'No brand'} · ${m.dosageForm} · unit: ${m.unit}</p>
    </div>
    ${can('stock.edit') && html`
      <a class="text-sm font-medium text-brand underline" href="#/inventory/new?medicineId=${encodeURIComponent(m.id)}">Add batch</a>`}
  </li>`;

export function medicinesPage(el) {
  render(el, html`
    ${pageTitle('Medicine catalogue', 'Search before you add, to avoid duplicates')}
    <div class="grid items-start gap-4 ${can('medicines.add') ? 'md:grid-cols-[2fr_1fr]' : ''}">
      <section class="card">
        <label for="search" class="mb-1 block text-sm font-medium">Search by name, brand or strength</label>
        <input id="search" type="search" class="input" />
        <div data-results class="mt-2"></div>
      </section>
      ${can('medicines.add') && html`
        <form class="card space-y-3">
          <h2 class="font-semibold">Add a medicine</h2>
          ${field('genericName', 'Generic name')}
          ${field('brand', 'Brand (optional)', { required: false })}
          ${field('strength', 'Strength, e.g. 500 mg')}
          ${field('dosageForm', 'Dosage form, e.g. tablet')}
          ${field('unit', 'Stock unit, e.g. tablet')}
          <button type="submit" class="btn w-full">Add medicine</button>
          ${formMessage()}
        </form>`}
    </div>`);

  const search = el.querySelector('#search');
  const results = el.querySelector('[data-results]');
  let latest = 0;
  let timer;

  async function load() {
    const mine = ++latest;
    render(results, loading());
    try {
      const medicines = await api.getMedicines(search.value);
      if (mine !== latest) return; // a newer search has started: ignore this old answer
      render(results, medicines.length
        ? html`<ul class="divide-y divide-slate-100">${medicines.map(row)}</ul>`
        : html`<p class="py-3 text-slate-500">No medicines found.</p>`);
    } catch (error) {
      if (mine !== latest) return;
      render(results, errorBox(error.message));
      results.querySelector('[data-retry]').addEventListener('click', load);
    }
  }

  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(load, 300); // wait until typing pauses
  });

  const form = el.querySelector('form');
  if (form) {
    onSubmit(form, async (values) => {
      const trimmed = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
      const medicine = await api.createMedicine(trimmed);
      form.reset();
      load();
      return `Added ${medicine.genericName} ${medicine.strength}.`;
    });
  }
  load();
}
