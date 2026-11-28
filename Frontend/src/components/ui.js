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

const BADGES = {
  available: ['Available', 'bg-teal-100 text-brand-dark'],
  expiring: ['Expiring soon', 'bg-amber-100 text-warning'],
  expired: ['Expired', 'bg-red-100 text-danger'],
  depleted: ['Depleted', 'bg-slate-200 text-slate-700'],
  quarantined: ['Quarantined', 'bg-red-100 text-danger'],
};

// The words carry the meaning; colour only supports them.
export function statusBadge({ status, daysToExpiry }) {
  const key = status === 'available' && daysToExpiry <= 90 ? 'expiring' : status;
  const [label, classes] = BADGES[key] ?? [status, 'bg-slate-200 text-slate-700'];
  return html`<span class="inline-block rounded-full px-2 py-1 text-xs font-semibold ${classes}">${label}</span>`;
}
