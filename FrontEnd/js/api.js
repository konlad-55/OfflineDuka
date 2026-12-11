// api.js - all backend calls live here so they are easy to change.
// Reads/writes use the token saved at login. Writes are normally done
// through IndexedDB + sync.js; only /api/sync and /api/recommendations
// are called directly from the pages.
import { API_BASE, MOCK_MODE, TOKEN_KEY } from './config.js';

async function request(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 401 && !path.startsWith('/api/auth/')) {
    localStorage.removeItem(TOKEN_KEY);
    location.href = 'login.html';
    throw new Error('Session expired. Please log in again.');
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || `Request failed (${res.status})`);
  return data;
}

// ---- Auth ----
export const authApi = {
  signup: (data) => request('POST', '/api/auth/signup', data),
  login: (data) => request('POST', '/api/auth/login', data),
};

// ---- Products ----
export const productsApi = {
  list: () => request('GET', '/api/products'),
  create: (p) => request('POST', '/api/products', p),
  update: (id, p) => request('PUT', `/api/products/${id}`, p),
  remove: (id) => request('DELETE', `/api/products/${id}`),
};

// ---- Orders ----
export const ordersApi = {
  list: () => request('GET', '/api/orders'),
  create: (o) => request('POST', '/api/orders', o),
  update: (id, o) => request('PUT', `/api/orders/${id}`, o),
};

// ---- Sync + recommendations ----
export const syncApi = {
  // payload: [{ type: 'order'|'product', action: 'create'|'update'|'delete', record }]
  push: (payload) => request('POST', '/api/sync', payload),
};

export const recApi = {
  get: async () => {
    if (MOCK_MODE) return mockRecommendations();
    return request('GET', '/api/recommendations');
  },
};

// Simple realistic sample data for MOCK_MODE.
function mockRecommendations() {
  const names = ['Cement (50kg bag)', 'Steel bar 12mm', 'Paint 20L', 'Nails 2"', 'Binding wire'];
  return names.map((name, i) => ({
    product_id: `mock-${i}`,
    name,
    expected_demand_2_weeks: 8 + i * 5,
    suggested_reorder_qty: 10 + i * 6,
    current_stock: 4 + i * 3,
  }));
}
