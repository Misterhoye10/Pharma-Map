import { html, render } from '../utils/html.js';
import { pageTitle } from '../components/ui.js';

export const messagePage = (title, text) => (el) => render(el, pageTitle(title, text));
