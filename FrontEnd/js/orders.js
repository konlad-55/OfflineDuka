// orders.js - order history: search, filter by date/status, view details,
// update status and payment. Everything works offline via IndexedDB.
import { requireAuth } from './auth.js';
import { initShell, esc, formatTZS, fmtDate, toast, emptyHTML, openModal } from './ui.js';
import { db } from './db.js';
import { nowISO, syncPending, initAutoSync } from './sync.js';

requireAuth();
initShell('orders');
initAutoSync();

const listEl = document.getElementById('list');
const searchEl = document.getElementById('search');
const dateEl = document.getElementById('date-filter');
const statusEl = document.getElementById('status-filter');
let orders = [];

const STATUS_BADGE = { Pending: 'badge-amber', Completed: 'badge-green', Cancelled: 'badge-red' };

async function load() {
  orders = await db.all('orders');
  render();
}

function render() {
  const q = searchEl.value.trim().toLowerCase();
  const day = dateEl.value; // yyyy-mm-dd
  const status = statusEl.value;

  const shown = orders
    .filter((o) => {
      if (q) {
        const hay = `${o.customer_name || ''} ${(o.items || []).map((i) => i.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (status && o.status !== status) return false;
      if (day && !String(o.created_at || '').startsWith(day)) return false;
      return true;
    })
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  if (!orders.length) {
    listEl.innerHTML = emptyHTML('No orders yet. Create your first order.');
    return;
  }
  if (!shown.length) {
    listEl.innerHTML = emptyHTML('No orders match your filters.');
    return;
  }

  listEl.innerHTML = `<div class="list">${shown.map((o) => `
    <div class="row row-clickable" data-order="${esc(o.id)}">
      <div class="row-main">
        <div class="row-title">${esc(o.customer_name || 'Customer')}</div>
        <div class="row-sub">${fmtDate(o.created_at)} &middot; ${o.items.length} item${o.items.length === 1 ? '' : 's'} &middot; ${esc(o.payment_status)}</div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:700">${formatTZS(o.total)}</div>
        <div style="display:flex;gap:4px;justify-content:flex-end;margin-top:4px">
          <span class="badge ${STATUS_BADGE[o.status] || 'badge-grey'}">${esc(o.status)}</span>
          ${o.sync_status === 'pending' ? '<span class="badge badge-blue">Waiting to sync</span>' : o.sync_status === 'rejected' ? `<span class="badge badge-red">Not accepted: ${esc(o.sync_error || 'rejected')}</span>` : '<span class="badge badge-grey">Synced</span>'}
        </div>
      </div>
    </div>`).join('')}</div>`;

  listEl.querySelectorAll('[data-order]').forEach((r) =>
    r.addEventListener('click', () => openOrder(orders.find((o) => o.id === r.dataset.order))));
}

// Keep the stock shown on this device right while offline. The server does the real
// stock change on sync and its numbers replace these afterwards.
async function restoreOrReapplyLocalStock(order, newStatus) {
  const wasCancelled = order.status === 'Cancelled';
  const nowCancelled = newStatus === 'Cancelled';
  if (wasCancelled === nowCancelled) return;
  const sign = nowCancelled ? 1 : -1;
  for (const item of order.items || []) {
    const p = await db.get('products', item.product_id);
    if (!p) continue;
    await db.put('products', { ...p, quantity: Math.max(0, Number(p.quantity) + sign * Number(item.qty)) });
  }
}

function openOrder(o) {
  if (!o) return;
  const { el: modal } = openModal(`
    <div class="modal-head">
      <h2>Order details</h2>
      <button class="modal-close" data-close aria-label="Close">&times;</button>
    </div>
    <p class="row-sub">${fmtDate(o.created_at)}${o.customer_phone ? ' &middot; ' + esc(o.customer_phone) : ''}</p>
    <table class="table">
      <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total</th></tr></thead>
      <tbody>${o.items.map((i) => `
        <tr><td>${esc(i.name)}</td><td class="num">${esc(i.qty)} ${esc(i.unit || '')}</td>
        <td class="num">${formatTZS(i.unit_price)}</td><td class="num">${formatTZS(i.qty * i.unit_price)}</td></tr>`).join('')}
      </tbody>
    </table>
    <p style="margin-top:var(--sp-3)"><strong>Total:</strong> ${formatTZS(o.total)}
      &nbsp;|&nbsp; <strong>Paid:</strong> ${formatTZS(o.amount_paid || 0)} (${esc(o.payment_status)})</p>

    <h3>Status</h3>
    <div class="seg" id="m-status">
      ${['Pending', 'Completed', 'Cancelled'].map((s) => `
        <label><input type="radio" name="m-status" value="${s}" ${o.status === s ? 'checked' : ''}>${s}</label>`).join('')}
    </div>
    <h3 style="margin-top:var(--sp-4)">Payment</h3>
    <div class="seg" id="m-pay">
      ${['Paid', 'Partial', 'Unpaid'].map((s) => `
        <label><input type="radio" name="m-pay" value="${s}" ${o.payment_status === s ? 'checked' : ''}>${s}</label>`).join('')}
    </div>
    <div class="field" style="margin-top:var(--sp-3)">
      <label for="m-amount">Amount paid (TZS)</label>
      <input class="input" id="m-amount" type="number" min="0" step="any" value="${o.amount_paid || 0}">
    </div>
    <button class="btn btn-primary btn-block" id="m-save">Save changes</button>`);

  modal.querySelector('#m-save').addEventListener('click', async () => {
    const status = modal.querySelector('input[name="m-status"]:checked').value;
    const payment = modal.querySelector('input[name="m-pay"]:checked').value;
    const amount = Number(modal.querySelector('#m-amount').value) || 0;
    await restoreOrReapplyLocalStock(o, status);
    await db.put('orders', {
      ...o, status, payment_status: payment, amount_paid: amount,
      updated_at: nowISO(), sync_status: 'pending',
      // An order that never reached the server is still a create.
      pending_action: o.pending_action === 'create' ? 'create' : 'update',
    });
    toast('Order updated.', 'success');
    modal.remove();
    await load();
    syncPending();
  });
}

searchEl.addEventListener('input', render);
dateEl.addEventListener('change', render);
statusEl.addEventListener('change', render);

load();
