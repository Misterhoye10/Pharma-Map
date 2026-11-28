import { html } from '../utils/html.js';

export const field = (name, label, { type = 'text', required = true, min, step, autocomplete = 'off', value, id = name } = {}) => html`
  <div>
    <label for="${id}" class="mb-1 block text-sm font-medium">${label}</label>
    <input id="${id}" name="${name}" type="${type}" class="input" autocomplete="${autocomplete}"
      ${required && html`required`} ${min !== undefined && html`min="${min}"`} ${step && html`step="${step}"`} ${value !== undefined && html`value="${value}"`}
      aria-describedby="${id}-error" />
    <p id="${id}-error" data-error="${name}" class="mt-1 text-sm text-danger"></p>
  </div>`;

export const formMessage = () => html`<p data-message role="status" class="font-medium"></p>`;

function showErrors(form, fields) {
  form.querySelectorAll('[data-error]').forEach((p) => {
    p.textContent = fields[p.dataset.error] ?? '';
    form.elements[p.dataset.error]?.setAttribute('aria-invalid', String(Boolean(fields[p.dataset.error])));
  });
}

// Shared submit behaviour: no double clicks, show server errors, confirm success.
export function onSubmit(form, action) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    const message = form.querySelector('[data-message]');
    const values = Object.fromEntries(new FormData(form));

    button.disabled = true;
    message.textContent = 'Saving…';
    message.className = 'font-medium';
    showErrors(form, {});
    try {
      message.textContent = (await action(values)) ?? '';
      message.className = 'font-medium text-brand';
    } catch (error) {
      message.textContent = error.message;
      message.className = 'font-medium text-danger';
      showErrors(form, error.fields ?? {});
    } finally {
      button.disabled = false;
    }
  });
}
