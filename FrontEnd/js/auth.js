// auth.js - signup, login, logout and the route guard for internal pages.
import { MOCK_MODE, TOKEN_KEY, USER_KEY } from './config.js';
import { authApi } from './api.js';
import { db, kv } from './db.js';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function currentUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  location.href = 'login.html';
}

// If a different shop logs in on this device, drop the previous shop's local
// copy so its records are never synced into the new account.
async function bindDeviceToShop(shopId) {
  if (!shopId) return;
  const owner = await kv.get('shop_id');
  if (owner && owner !== shopId) {
    await Promise.all([db.clear('products'), db.clear('orders'), db.clear('kv')]);
  }
  await kv.set('shop_id', shopId);
}

function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export async function signup({ shopName, ownerName, phone, password }) {
  if (MOCK_MODE) {
    // Demo mode: accept anything, keep a fake session.
    saveSession('mock-token', { shop_name: shopName, owner_name: ownerName, phone });
    return { ok: true };
  }
  const res = await authApi.signup({ shop_name: shopName, owner_name: ownerName, phone, password });
  await bindDeviceToShop(res.shop && res.shop.id);
  saveSession(res.token, res.user || { shop_name: shopName, owner_name: ownerName, phone });
  return res;
}

export async function login(phone, password) {
  if (MOCK_MODE) {
    saveSession('mock-token', { phone, shop_name: 'Demo Shop', owner_name: 'Demo Owner' });
    return { ok: true };
  }
  const res = await authApi.login({ phone, password });
  await bindDeviceToShop(res.shop && res.shop.id);
  saveSession(res.token, res.user || { phone });
  return res;
}

// Call at the top of every internal page script.
// Returns the saved user, or redirects to login.html if there is no token.
// The token lives in localStorage, so an already-logged-in user keeps
// working while offline.
export function requireAuth() {
  if (!getToken()) {
    location.replace('login.html');
    return null;
  }
  return currentUser();
}
