// products.js - product list with search, add, edit, delete.
// All changes are saved to IndexedDB first (sync_status 'pending').
import { requireAuth } from './auth.js';
import { initShell, esc, formatTZS, toast, emptyHTML } from './ui.js';
import { db } from './db.js';
import { newId, nowISO, syncPending, initAutoSync } from './sync.js';

requireAuth();
initShell('products');
initAutoSync();

const listEl = document.getElementById('list');
const formWrap = document.getElementById('form-wrap');
const searchEl = document.getElementById('search');
const addBtn = document.getElementById('add-btn');
let editingId = null;
let products = [];

const UNITS = ['piece', 'bag', 'litre', 'kg'];

function isLow(p) {
  return Number(p.quantity) <= Number(p.reorder_level || 0);
}

async function load() {
  products = (await db.all('products')).filter((p) => !p.deleted);
  render();
}

function render() {
  const q = searchEl.value.trim().toLowerCase();
  const shown = products.filter((p) => !q || (p.name || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));

  if (!products.length) {
    listEl.innerHTML = emptyHTML('No products yet. Add your first product to start taking orders.');
    return;
  }
  if (!shown.length) {
    listEl.innerHTML = emptyHTML('No products match your search.');
    return;
  }

  listEl.innerHTML = `<div class="list">${shown.map((p) => `
    <div class="row ${isLow(p) ? 'low' : ''}">
      <div class="row-main">
        <div class="row-title">${esc(p.name)} ${isLow(p) ? '<span class="badge badge-amber">Low stock</span>' : ''}</div>
        <div class="row-sub">
          ${esc(p.category || 'Uncategorised')} &middot; ${esc(p.unit || 'piece')} &middot;
          Stock: <strong>${esc(p.quantity)}</strong> &middot; Sell: ${formatTZS(p.selling_price)}
          ${p.sync_status === 'pending' ? ' &middot; <span class="badge badge-grey">Waiting to sync</span>' : ''}
          ${p.sync_status === 'rejected' ? ` &middot; <span class="badge badge-red">Not accepted: ${esc(p.sync_error || 'rejected')}</span>` : ''}
        </div>
      </div>
      <div class="row-actions">
        <button class="btn btn-sm" data-edit="${esc(p.id)}">Edit</button>
        <button class="btn btn-sm btn-danger" data-del="${esc(p.id)}">Delete</button>
      </div>
    </div>`).join('')}</div>`;

  listEl.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => openForm(products.find((p) => p.id === b.dataset.edit))));
  listEl.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', () => removeProduct(b.dataset.del)));
}

// ---- Add / edit form ----
function openForm(p) {
  editingId = p ? p.id : null;
  formWrap.hidden = false;
  formWrap.innerHTML = `
    <div class="card">
      <h3>${p ? 'Edit product' : 'Add product'}</h3>
      <form id="product-form">
        <div class="field"><label for="f-name">Product name</label>
          <input class="input" id="f-name" required value="${esc(p?.name || '')}"></div>
        <div class="input-row">
          <div class="field"><label for="f-category">Category</label>
            <input class="input" id="f-category" value="${esc(p?.category || '')}" placeholder="e.g. Cement, Tools"></div>
          <div class="field"><label for="f-unit">Unit</label>
            <select class="input" id="f-unit">${UNITS.map((u) => `<option ${p?.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
        </div>
        <div class="input-row">
          <div class="field"><label for="f-buy">Buying price (TZS)</label>
            <input class="input" id="f-buy" type="number" min="0" step="any" required value="${esc(p?.buying_price ?? '')}"></div>
          <div class="field"><label for="f-sell">Selling price (TZS)</label>
            <input class="input" id="f-sell" type="number" min="0" step="any" required value="${esc(p?.selling_price ?? '')}"></div>
        </div>
        <div class="input-row">
          <div class="field"><label for="f-qty">Quantity in stock</label>
            <input class="input" id="f-qty" type="number" min="0" step="any" required value="${esc(p?.quantity ?? '')}"></div>
          <div class="field"><label for="f-reorder">Reorder level</label>
            <input class="input" id="f-reorder" type="number" min="0" step="any" required value="${esc(p?.reorder_level ?? 0)}"></div>
        </div>
        <div style="display:flex;gap:var(--sp-2)">
          <button class="btn btn-primary" type="submit">${p ? 'Save changes' : 'Add product'}</button>
          <button class="btn" type="button" id="cancel-btn">Cancel</button>
        </div>
      </form>
    </div>`;

  formWrap.querySelector('#cancel-btn').addEventListener('click', closeForm);
  formWrap.querySelector('#product-form').addEventListener('submit', saveProduct);
  formWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeForm() {
  editingId = null;
  formWrap.hidden = true;
  formWrap.innerHTML = '';
}

async function saveProduct(e) {
  e.preventDefault();
  const val = (id) => document.getElementById(id).value.trim();
  const product = {
    name: val('f-name'),
    category: val('f-category'),
    unit: document.getElementById('f-unit').value,
    buying_price: Number(val('f-buy')),
    selling_price: Number(val('f-sell')),
    quantity: Number(val('f-qty')),
    reorder_level: Number(val('f-reorder')),
    updated_at: nowISO(),
  };
  if (!product.name || product.selling_price <= 0 || product.buying_price < 0 || product.quantity < 0 || product.reorder_level < 0) {
    toast('Please check the product details.', 'error');
    return;
  }
  if (product.selling_price < product.buying_price) {
    toast('Selling price cannot be less than the buying price.', 'error');
    return;
  }

  if (editingId) {
    const existing = products.find((p) => p.id === editingId);
    const next = { ...existing, ...product, id: editingId, sync_status: 'pending' };
    if (existing.pending_action === 'create') {
      // Not on the server yet: it is still one create, with the latest values.
      next.pending_action = 'create';
    } else {
      next.pending_action = 'update';
      // Stock edits are sent as a change amount so sales made on other devices are not overwritten.
      const delta = product.quantity - Number(existing.quantity);
      if (delta !== 0) {
        next.quantity_adjustment = Number(existing.quantity_adjustment || 0) + delta;
        next.adjustment_id = existing.adjustment_id || newId();
      }
    }
    await db.put('products', next);
    toast('Product updated.', 'success');
  } else {
    await db.put('products', {
      ...product, id: newId(), created_at: nowISO(),
      sync_status: 'pending', pending_action: 'create',
    });
    toast('Product added.', 'success');
  }
  closeForm();
  await load();
  syncPending();
}

async function removeProduct(id) {
  const p = products.find((x) => x.id === id);
  if (!p) return;
  if (!confirm(`Delete "${p.name}"? This will also remove it from future orders.`)) return;
  await db.put('products', {
    ...p, deleted: true, updated_at: nowISO(),
    sync_status: 'pending', pending_action: 'delete',
  });
  toast('Product deleted.', 'success');
  await load();
  syncPending();
}

searchEl.addEventListener('input', render);
addBtn.addEventListener('click', () => openForm(null));

// "?add=1" opens the form directly (used by the dashboard quick button).
if (new URLSearchParams(location.search).get('add') === '1') openForm(null);

// Pages restored from the back/forward cache do not re-run this module,
// so reload the list or it can show stale (or empty) data.
window.addEventListener('pageshow', (e) => { if (e.persisted) load(); });

load();
