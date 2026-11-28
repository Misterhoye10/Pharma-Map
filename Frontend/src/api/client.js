// Every page talks to the backend through this one file.
import { mockRequest } from './mock.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== 'false';
const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1';

async function request(method, path, body) {
  if (USE_MOCKS) return (await mockRequest(method, path, body)).data;

  const token = sessionStorage.getItem('token');
  const response = await fetch(BASE_URL + path, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    throw new Error(payload?.error?.message ?? `Request failed (${response.status})`);
  }
  return payload.data;
}

export const api = {
  getAlerts: () => request('GET', '/inventory/alerts'),
};
