import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { env, resetAll, openPage, setVal, click, submit, settle, goOffline, goOnline } from './harness.mjs';

const { db } = await import('../js/db.js');
const auth = await import('../js/auth.js');
const sync = await import('../js/sync.js');

const PHONE = '0755123456';
beforeEach(resetAll);

async function signupShop(name = 'Mwanjelwa Hardware', phone = PHONE) {
  await auth.signup({ shopName: name, ownerName: 'Asha', phone, password: 'secret1' });
}

async function addProductViaPage({ name = 'Cement', qty = 10, sell = 12000, reorder = 2 } = {}) {
  await openPage('products');
  await click('#add-btn');
  setVal('#f-name', name); setVal('#f-category', 'Building'); setVal('#f-unit', 'bag');
  setVal('#f-buy', 10000); setVal('#f-sell', sell); setVal('#f-qty', qty); setVal('#f-reorder', reorder);
  await submit('#product-form');
}

async function sellViaPage(productId, qty) {
  await openPage('new-order');
  setVal('#pick-product', productId); setVal('#pick-qty', qty);
  await click('#add-item');
  await click('#save-order');
}

const localProducts = async () => (await db.all('products')).filter((p) => !p.deleted);
const serverShop = () => env.server.shopOf(PHONE);

test('signup sends the fields the API expects and login with a wrong password shows the error (no redirect)', async () => {
  await signupShop();
  assert.ok(auth.getToken());
  await assert.rejects(auth.login(PHONE, 'wrong-pass'), /Invalid phone or password/);
  assert.equal(location.href, 'http://localhost:3000/'); // not bounced to login.html
});

test('offline: add product, sell, then sync once online -> server and device agree', async () => {
  await signupShop();
  goOffline();
  await addProductViaPage();
  const [p] = await localProducts();
  assert.equal(p.sync_status, 'pending');
  assert.equal(p.pending_action, 'create');

  await sellViaPage(p.id, 2);
  assert.equal((await localProducts())[0].quantity, 8);
  const [order] = await db.all('orders');
  assert.equal(order.sync_status, 'pending');
  assert.equal(serverShop().products.size, 0); // nothing reached the server while offline

  goOnline();
  assert.equal(await sync.syncPending(), 2);
  assert.equal(serverShop().products.get(p.id).quantity, 8); // 10 in stock - 2 sold, counted once
  assert.equal(serverShop().orders.get(order.id).total, 24000);
  assert.equal(await sync.pendingCount(), 0);
  assert.ok((await db.all('products')).every((x) => x.sync_status === 'synced'));
  assert.ok((await db.all('orders')).every((x) => x.sync_status === 'synced'));

  const calls = env.server.calls.length;
  await sync.syncPending(); // nothing pending -> no request
  assert.equal(env.server.calls.length, calls);
});

test('cannot sell more than the stock on the device', async () => {
  await signupShop();
  await addProductViaPage({ qty: 10 });
  const [p] = await localProducts();
  await sellViaPage(p.id, 11);
  assert.match(document.querySelector('#cart-table').textContent, /No items yet/);
  assert.equal((await db.all('orders')).length, 0);
});

test('an order the server refuses is marked rejected, not lost or marked synced, and stock is corrected', async () => {
  await signupShop();
  await addProductViaPage({ qty: 10 });
  await sync.syncPending();
  const [p] = await localProducts();
  serverShop().products.get(p.id).quantity = 1; // another device sold the rest

  goOffline();
  await sellViaPage(p.id, 3); // this device still believes 10 are in stock
  goOnline();
  await sync.syncPending();

  const [order] = await db.all('orders');
  assert.equal(order.sync_status, 'rejected');
  assert.match(order.sync_error, /Insufficient stock for Cement/);
  assert.equal((await localProducts())[0].quantity, 1); // server's number replaced the local guess
  assert.equal(await sync.pendingCount(), 0); // not retried forever
  assert.equal(serverShop().orders.size, 0);
});

test('editing stock is sent as a change amount, so sales made elsewhere are kept, and a retry applies once', async () => {
  await signupShop();
  await addProductViaPage({ qty: 8 });
  await sync.syncPending();
  const [p] = await localProducts();
  serverShop().products.get(p.id).quantity = 5; // sold 3 on another device

  goOffline();
  await openPage('products');
  await click(`[data-edit="${p.id}"]`);
  setVal('#f-qty', 20); // owner restocks: 8 -> 20 on this device
  await submit('#product-form');
  const edited = (await localProducts())[0];
  assert.equal(edited.quantity_adjustment, 12);
  assert.ok(edited.adjustment_id);

  goOnline();
  await sync.syncPending();
  assert.equal(serverShop().products.get(p.id).quantity, 17); // 5 + 12, not 20
  assert.equal((await localProducts())[0].quantity, 17);
  assert.equal((await localProducts())[0].quantity_adjustment, undefined);

  // The response was "lost": the same request arrives again.
  const lastPush = env.server.calls.at(-1);
  await env.server.fetch('http://localhost:8080/api/sync', {
    method: 'POST', headers: { Authorization: `Bearer ${auth.getToken()}` }, body: JSON.stringify(lastPush),
  });
  assert.equal(serverShop().products.get(p.id).quantity, 17);
});

test('editing or cancelling before the first sync stays a create, and stock ends up right', async () => {
  await signupShop();
  goOffline();
  await addProductViaPage({ qty: 10 });
  let [p] = await localProducts();

  await openPage('products');
  await click(`[data-edit="${p.id}"]`);
  setVal('#f-name', 'Cement 50kg'); setVal('#f-qty', 12);
  await submit('#product-form');
  [p] = await localProducts();
  assert.equal(p.pending_action, 'create');

  await sellViaPage(p.id, 2);
  assert.equal((await localProducts())[0].quantity, 10);

  await openPage('orders');
  const [order] = await db.all('orders');
  await click(`[data-order="${order.id}"]`);
  document.querySelector('input[name="m-status"][value="Cancelled"]').checked = true;
  await click('#m-save');
  assert.equal((await localProducts())[0].quantity, 12); // stock put back on the device
  assert.equal((await db.all('orders'))[0].pending_action, 'create');

  goOnline();
  await sync.syncPending();
  assert.equal((await db.all('orders'))[0].sync_status, 'synced'); // no "order not found"
  assert.equal(serverShop().products.get(p.id).quantity, 12);
  assert.equal(serverShop().orders.get(order.id).status, 'Cancelled');
  assert.equal(serverShop().products.get(p.id).name, 'Cement 50kg');
});

test('another shop logging in on the same device does not inherit (or sync) the first shop data', async () => {
  await signupShop('Shop A', '0755111111');
  await addProductViaPage();
  assert.equal((await localProducts()).length, 1);
  await auth.signup({ shopName: 'Shop B', ownerName: 'Juma', phone: '0755222222', password: 'secret1' });
  assert.equal((await db.all('products')).length, 0);
});

test('an edit made while a sync is in flight is not overwritten', async () => {
  await signupShop();
  goOffline();
  await addProductViaPage({ qty: 10 });
  goOnline();
  const [p] = await localProducts();

  let release;
  env.gate = new Promise((r) => { release = r; });
  const running = sync.syncPending();
  await settle(); // request is out, response is held back
  await db.put('products', { ...p, name: 'Cement (edited)', updated_at: new Date(Date.now() + 5000).toISOString() });
  release();
  await running;
  env.gate = null;

  const [after] = await localProducts();
  assert.equal(after.name, 'Cement (edited)');
  assert.equal(after.sync_status, 'pending'); // still queued for the next round
  await sync.syncPending();
  assert.equal(serverShop().products.get(p.id).name, 'Cement (edited)');
});

test('an expired token sends the user to login, but only outside the login/signup calls', async () => {
  await signupShop();
  localStorage.setItem('sw_token', 'bad-token');
  const { syncApi } = await import('../js/api.js');
  await assert.rejects(syncApi.push([]), /Session expired/);
  assert.equal(location.href, 'login.html');
});
