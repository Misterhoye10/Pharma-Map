// Hash routing (#/inventory): the browser handles Back/Forward and hosting needs no extra setup.
import { renderHeader } from './components/layout.js';
import { getUser, getFacility } from './utils/session.js';
import { can } from './utils/permissions.js';
import { messagePage } from './pages/message.js';
import { homePage } from './pages/home.js';
import { dashboardPage } from './pages/dashboard.js';
import { loginPage } from './pages/login.js';
import { medicinesPage } from './pages/medicines.js';
import { inventoryPage } from './pages/inventory.js';
import { receivePage } from './pages/receive.js';
import { batchPage } from './pages/batch.js';
import { procurementPage } from './pages/procurement.js';
import { searchPage } from './pages/search.js';

const routes = {
  '/': { page: homePage, public: true },
  '/login': { page: loginPage, public: true },
  '/search': { page: searchPage, public: true },
  '/dashboard': { page: dashboardPage, needs: 'inventory.view' },
  '/medicines': { page: medicinesPage, needs: 'inventory.view' },
  '/inventory': { page: inventoryPage, needs: 'inventory.view' },
  '/inventory/batch': { page: batchPage, needs: 'inventory.view' },
  '/inventory/new': { page: receivePage, needs: 'stock.edit' },
  '/procurement': { page: procurementPage, needs: 'procurement.view' },
};
const notFound = { page: messagePage('Page not found', 'Check the address, or use the menu.'), public: true };
const noFacility = messagePage('No facility yet', 'Your account is not linked to a facility. Ask an administrator.');
const denied = messagePage('Access restricted', 'Your role cannot view this page.');

function showCurrentPage() {
  const [path, queryString] = (location.hash.slice(1) || '/').split('?');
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
  let { page } = route;
  if (!route.public && !getFacility()) page = noFacility;
  else if (route.needs && !can(route.needs)) page = denied;
  page(container, new URLSearchParams(queryString));
  container.querySelector('h1')?.focus();
}

export function startRouter() {
  window.addEventListener('hashchange', showCurrentPage);
  showCurrentPage();
}
