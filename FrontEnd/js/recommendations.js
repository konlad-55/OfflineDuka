// recommendations.js - demand forecast + reorder advice per product.
// Online: GET /api/recommendations, cached in IndexedDB for offline use.
// MOCK_MODE: realistic sample data generated from local products.
import { requireAuth } from './auth.js';
import { initShell, esc, timeAgo, emptyHTML } from './ui.js';
import { db, kv } from './db.js';
import { recApi } from './api.js';
import { MOCK_MODE } from './config.js';
import { initAutoSync } from './sync.js';

requireAuth();
initShell('recommendations');
initAutoSync();

const view = document.getElementById('view');
const note = document.getElementById('updated-note');

// Deterministic pseudo-random so sample data is stable between visits.
function seeded(str) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function sampleFor(products) {
  return products.map((p) => {
    const r = seeded(p.id || p.name);
    const demand = 4 + (r % 20);           // 4-23 units expected
    const stock = Number(p.quantity || 0);
    const reorder = Number(p.reorder_level || 0);
    return {
      product_id: p.id,
      name: p.name,
      unit: p.unit || 'piece',
      current_stock: stock,
      expected_demand_2_weeks: demand,
      suggested_reorder_qty: stock + demand - reorder > 0 ? Math.max(0, stock + demand - reorder) : 0,
      reorder_level: reorder,
    };
  });
}

function render(rows, updatedAt, isSample) {
  if (!rows || !rows.length) {
    view.innerHTML = emptyHTML('No recommendations available yet. Add products and check again when online.');
    note.textContent = '';
    return;
  }
  note.textContent = isSample
    ? 'Sample data (MOCK_MODE is on).'
    : `Last updated ${updatedAt ? timeAgo(updatedAt) : 'never'}${navigator.onLine ? '' : ' — showing saved copy (offline)'}.`;

  view.innerHTML = `<div class="list">${rows.map((r) => {
    const need = Number(r.suggested_reorder_qty || 0) > 0;
    return `
    <div class="row ${need ? 'low' : ''}">
      <div class="row-main">
        <div class="row-title">${esc(r.name)} ${need ? '<span class="badge badge-amber">Reorder soon</span>' : '<span class="badge badge-green">OK</span>'}</div>
        <div class="row-sub">
          In stock: <strong>${esc(r.current_stock)}</strong> ${esc(r.unit || '')}
          &middot; Expected demand (2 weeks): <strong>${esc(r.expected_demand_2_weeks)}</strong>
          &middot; Suggested reorder: <strong>${esc(r.suggested_reorder_qty)}</strong> ${esc(r.unit || '')}
        </div>
      </div>
    </div>`;
  }).join('')}</div>`;
}

async function load() {
  const products = (await db.all('products')).filter((p) => !p.deleted);

  if (MOCK_MODE) {
    render(sampleFor(products), null, true);
    return;
  }

  if (navigator.onLine) {
    try {
      const data = await recApi.get();
      const rows = Array.isArray(data) ? data : data.recommendations || data.items || [];
      const updated_at = new Date().toISOString();
      await kv.set('recommendations', { rows, updated_at });
      render(rows, updated_at, false);
      return;
    } catch {
      // fall through to cached copy
    }
  }

  const cached = await kv.get('recommendations');
  if (cached && cached.rows && cached.rows.length) {
    render(cached.rows, cached.updated_at, false);
  } else {
    render(sampleFor(products), null, navigator.onLine === false);
    if (!navigator.onLine) note.textContent = 'Offline — showing sample estimate until recommendations can be fetched.';
  }
}

load();
