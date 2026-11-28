import { html } from '../utils/html.js';

export const pageTitle = (title, subtitle) => html`
  <h1 class="text-2xl font-bold" tabindex="-1">${title}</h1>
  <p class="mb-6 text-slate-600">${subtitle}</p>`;

export const statCard = (label, value, tone = 'text-slate-900') => html`
  <div class="card">
    <p class="text-sm text-slate-600">${label}</p>
    <p class="text-3xl font-bold ${tone}">${value}</p>
  </div>`;

export const loading = () => html`<p role="status" class="card">Loading…</p>`;

export const errorBox = (message) => html`
  <div role="alert" class="card border-danger text-danger">
    <p class="font-semibold">Something went wrong</p>
    <p class="mb-3">${message}</p>
    <button type="button" class="btn" data-retry>Try again</button>
  </div>`;
