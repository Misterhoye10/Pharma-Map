// Safe HTML: every ${value} is escaped unless it was itself built with html``.
// Rules: always quote attributes, and never put user data into href/src without checking it.
class SafeHtml {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

function toSafe(value) {
  if (value instanceof SafeHtml) return value.text;
  if (Array.isArray(value)) return value.map(toSafe).join('');
  if (value === null || value === undefined || value === false) return '';
  return escape(value);
}

export function html(strings, ...values) {
  const text = strings.reduce((out, part, i) => out + part + (i < values.length ? toSafe(values[i]) : ''), '');
  return new SafeHtml(text);
}

export function render(element, content) {
  element.innerHTML = toSafe(content); // the only innerHTML in the app
}
