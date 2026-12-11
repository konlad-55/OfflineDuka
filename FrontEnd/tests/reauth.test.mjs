import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { resetAll, openPage, setVal, click, submit, settle } from './harness.mjs';

const { db } = await import('../js/db.js');
const auth = await import('../js/auth.js');
const sync = await import('../js/sync.js');

const PHONE = '0755123456';
beforeEach(resetAll);

test('products survive logout and login again and still render on the page', async () => {
  await auth.signup({ shopName: 'Shop', ownerName: 'Asha', phone: PHONE, password: 'secret1' });

  await openPage('products');
  await click('#add-btn');
  setVal('#f-name', 'Cement'); setVal('#f-buy', 10000); setVal('#f-sell', 12000);
  setVal('#f-qty', 10); setVal('#f-reorder', 2);
  await submit('#product-form');
  await sync.syncPending();
  await settle(50);

  auth.logout();
  await auth.login(PHONE, 'secret1');

  // Real flow: dashboard loads first and runs the auto-sync.
  await openPage('dashboard');
  await settle(200);

  const kept = (await db.all('products')).filter((p) => !p.deleted);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].name, 'Cement');

  await openPage('products');
  await settle(100);
  assert.match(document.getElementById('list').textContent, /Cement/);
});
