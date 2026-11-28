// Every page talks to the backend through this one file.
import { mockRequest } from './mock.js';
import { ApiError } from './errors.js';
import { getToken, signOut } from '../utils/session.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== 'false';
const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1';

async function send(method, path, body) {
  const token = getToken();
  if (USE_MOCKS) return (await mockRequest(method, path, body, token)).data;

  let response;
  try {
    response = await fetch(BASE_URL + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection.');
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    throw new ApiError(payload?.error?.message ?? `Request failed (${response.status})`,
      response.status, payload?.error?.fields);
  }
  return payload.data;
}

async function request(method, path, body) {
  try {
    return await send(method, path, body);
  } catch (error) {
    // An expired session sends the user back to the login page.
    if (error.status === 401 && getToken()) {
      signOut();
      location.hash = '/login';
    }
    throw error;
  }
}

const query = (params) => new URLSearchParams(params).toString();

// The backend returns 20 items unless asked; 100 is its maximum.
const list = (path, params = {}) => request('GET', `${path}?${query({ ...params, pageSize: 100 })}`);

export const api = {
  getRecommendations: (facilityId) => request('GET', `/procurement/recommendations?${query({ facilityId })}`),
  getRequests: (facilityId) => list('/procurement/requests', { facilityId }),
  createRequest: (body) => request('POST', '/procurement/requests', body),
  updateRequest: (id, body) => request('PATCH', `/procurement/${encodeURIComponent(id)}/status`, body),
  findMedicines: (search) => list('/discovery/medicines', { search }),
  findFacilities: (params) => request('GET', `/discovery/facilities?${query(params)}`),
  login: (credentials) => request('POST', '/auth/login', credentials),
  getAlerts: (facilityId) => request('GET', `/inventory/alerts?${query({ facilityId })}`),
  getMedicines: (search = '') => list('/medicines', { search }),
  createMedicine: (medicine) => request('POST', '/medicines', medicine),
  createBatch: (batch) => request('POST', '/inventory/batches', batch),
  getInventory: (facilityId) => list('/inventory', { facilityId }),
  getBatch: (id) => request('GET', `/inventory/batches/${encodeURIComponent(id)}`),
  async createTransaction(batchId, transaction) {
    try {
      return await request('POST', `/inventory/batches/${encodeURIComponent(batchId)}/transactions`, transaction);
    } catch (error) {
      // The server calls it quantityDelta; our form field is called quantity.
      if (error.fields?.quantityDelta) error.fields.quantity = error.fields.quantityDelta;
      throw error;
    }
  },
};
