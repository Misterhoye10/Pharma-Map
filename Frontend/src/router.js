// Hash routing (#/inventory): the browser handles Back/Forward and hosting needs no extra setup.
import { renderHeader } from './components/layout.js';
import { getUser } from './utils/session.js';
import { dashboardPage } from './pages/dashboard.js';
import { loginPage } from './pages/login.js';
import { medicinesPage } from './pages/medicines.js';
import { inventoryPage } from './pages/inventory.js';
import { receivePage } from './pages/receive.js';
import { batchPage } from './pages/batch.js';
import { procurementPage } from './pages/procurement.js';
import { searchPage } from './pages/search.js';
import { placeholderPage } from './pages/placeholder.js';

const routes = {
  '/login': { page: loginPage, public: true },
  '/dashboard': { page: dashboardPage },
  '/medicines': { page: medicinesPage },
  '/inventory': { page: inventoryPage },
  '/inventory/new': { page: receivePage },
  '/inventory/batch': { page: batchPage },
  '/procurement': { page: procurementPage },
  '/search': { page: searchPage, public: true },
  '/appointments': { page: placeholderPage('Appointments', 'Stage 4') },
};
const notFound = { page: placeholderPage('Page not found', 'no stage: check the address'), public: true };

function showCurrentPage() {
  const [path, queryString] = (location.hash.slice(1) || '/dashboard').split('?');
  const route = Object.hasOwn(routes, path) ? routes[path] : notFound;

  // Convenience only: real protection is the backend rejecting requests.
  if (!route.public && !getUser()) {
    location.hash = '/login';
    return;
  }

  // A fresh container per visit, so a slow earlier page cannot overwrite the new one.
  const container = document.createElement('div');
  document.querySelector('#page').replaceChildren(container);
  renderHeader(path, showCurrentPage);
  route.page(container, new URLSearchParams(queryString));
  container.querySelector('h1')?.focus();
}

export function startRouter() {
  window.addEventListener('hashchange', showCurrentPage);
  showCurrentPage();
}
