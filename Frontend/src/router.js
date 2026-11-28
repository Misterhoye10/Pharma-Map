// Hash routing (#/inventory): the browser handles Back/Forward and hosting needs no extra setup.
import { highlightLink } from './components/layout.js';
import { dashboardPage } from './pages/dashboard.js';
import { placeholderPage } from './pages/placeholder.js';

const routes = {
  '/dashboard': dashboardPage,
  '/medicines': placeholderPage('Medicine catalogue', 'Stage 1'),
  '/inventory': placeholderPage('Inventory', 'Stage 2'),
  '/procurement': placeholderPage('Procurement review', 'Stage 3'),
  '/search': placeholderPage('Find medicine', 'Stage 3'),
  '/appointments': placeholderPage('Appointments', 'Stage 4'),
};

function showCurrentPage() {
  const path = location.hash.slice(1) || '/dashboard';
  const page = Object.hasOwn(routes, path) ? routes[path] : placeholderPage('Page not found', 'no stage: check the address');

  // A fresh container per visit, so a slow earlier page cannot overwrite the new one.
  const container = document.createElement('div');
  document.querySelector('#page').replaceChildren(container);
  highlightLink(path);
  page(container);
  container.querySelector('h1')?.focus();
}

export function startRouter() {
  window.addEventListener('hashchange', showCurrentPage);
  showCurrentPage();
}
