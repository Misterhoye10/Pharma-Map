import { html, render } from '../utils/html.js';
import { getUser } from '../utils/session.js';

const features = [
  ['See your stock', 'Track medicines by batch, with expiry dates, low-stock alerts and a history of every change.'],
  ['Review before reordering', 'Compare usable stock and incoming orders before a person decides what to request.'],
  ['Help patients look', 'Show which participating facilities report a medicine, and how fresh that report is.'],
];

export function homePage(el) {
  render(el, html`
    <section class="rounded-2xl bg-brand px-6 py-12 text-white md:px-12 md:py-20">
      <h1 class="max-w-2xl text-3xl font-bold md:text-5xl" tabindex="-1">Smarter medicine distribution. Better healthcare.</h1>
      <p class="mt-4 max-w-xl text-lg">Pharma Map helps facilities manage medicine stock and helps patients find where medicine is reported available.</p>
      <div class="mt-8 flex flex-wrap gap-3">
        <a href="#/search" class="rounded-lg bg-white px-5 py-3 font-semibold text-brand-dark hover:bg-slate-100">Find medicine</a>
        <a href="${getUser() ? '#/dashboard' : '#/login'}" class="rounded-lg border border-white px-5 py-3 font-semibold hover:bg-brand-dark">
          ${getUser() ? 'Open dashboard' : 'Staff sign in'}</a>
      </div>
    </section>
    <div class="mt-6 grid gap-4 md:grid-cols-3">
      ${features.map(([title, text]) => html`<section class="card"><h2 class="mb-1 font-semibold">${title}</h2><p class="text-slate-600">${text}</p></section>`)}
    </div>
    <p class="mt-6 text-sm text-slate-600">Availability is reported by facilities and may change. Call and confirm before you travel.</p>`);
}
