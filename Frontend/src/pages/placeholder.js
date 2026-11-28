import { html, render } from '../utils/html.js';
import { pageTitle } from '../components/ui.js';

export const placeholderPage = (title, stage) => (el) =>
  render(el, [pageTitle(title, `Coming in ${stage}`), html`<div class="card text-slate-500">Not built yet.</div>`]);
