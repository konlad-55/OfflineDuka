// dashboard.js - today's sales, order count, pending syncs, low stock.
import { requireAuth } from './auth.js';
import { initShell, esc, formatTZS, emptyHTML } from './ui.js';
import { db } from './db.js';
import { pendingCount, initAutoSync } from './sync.js';

requireAuth();
initShell('dashboard');
initAutoSync();

const view = document.getElementById('view');

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

async function load() {
  const [orders, products] = await Promise.all([db.all('orders'), db.all('products')]);
  const todayStart = startOfToday();
  const today = orders.filter((o) => o.created_at >= todayStart && o.status !== 'Cancelled' && o.sync_status !== 'rejected');
  const salesToday = today.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const pending = await pendingCount();
  const lowStock = products
    .filter((p) => !p.deleted && Number(p.quantity) <= Number(p.reorder_level || 0))
    .sort((a, b) => Number(a.quantity) - Number(b.quantity));

  view.innerHTML = `
    <div class="stats">
      <div class="card stat"><div class="stat-label">Sales today</div><div class="stat-value">${formatTZS(salesToday)}</div></div>
      <div class="card stat"><div class="stat-label">Orders today</div><div class="stat-value">${today.length}</div></div>
      <div class="card stat"><div class="stat-label">Waiting to sync</div><div class="stat-value">${pending}</div></div>
      <div class="card stat"><div class="stat-label">Low stock items</div><div class="stat-value">${lowStock.length}</div></div>
    </div>

    <div class="quick-actions">
      <a class="btn btn-primary" href="new-order.html">+ New Order</a>
      <a class="btn" href="products.html?add=1">+ Add Product</a>
    </div>

    <div class="section-title"><h2>Low stock</h2><a href="products.html">View all products</a></div>
    <div class="list" id="low-list"></div>`;

  const list = view.querySelector('#low-list');
  if (!lowStock.length) {
    list.innerHTML = emptyHTML('No low-stock items. Nice work.');
    return;
  }
  list.innerHTML = lowStock.map((p) => `
    <div class="row low">
      <div class="row-main">
        <div class="row-title">${esc(p.name)}</div>
        <div class="row-sub">${esc(p.unit || 'piece')} in stock: ${esc(p.quantity)} &middot; reorder at ${esc(p.reorder_level)}</div>
      </div>
      <span class="badge badge-amber">Low</span>
    </div>`).join('');
}

load().catch(() => {
  view.innerHTML = emptyHTML('Could not load dashboard. Please try again.');
});
