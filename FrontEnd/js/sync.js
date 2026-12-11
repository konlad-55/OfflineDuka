// sync.js - pending queue + sync logic.
// All writes go to IndexedDB first with sync_status 'pending'.
// syncPending() sends them to POST /api/sync, oldest first, then reads the
// server's answer: accepted records become 'synced', rejected ones are marked
// 'rejected' (with the reason) and the server's data replaces the local copy.
// Conflict rule: the record with the latest updated_at wins (server side).
import { db } from './db.js';
import { syncApi } from './api.js';
import { toast, refreshPendingBadge } from './ui.js';

export function newId() {
  return crypto.randomUUID();
}

export function nowISO() {
  return new Date().toISOString();
}

// Collect every unsynced product and order, oldest change first.
// Records the server refused ('rejected') are not retried.
export async function pendingRecords() {
  const [products, orders] = await Promise.all([db.all('products'), db.all('orders')]);
  const out = [];
  for (const p of products) {
    if (p.sync_status !== 'pending') continue;
    out.push({ type: 'product', action: p.deleted ? 'delete' : p.pending_action || 'create', record: p });
  }
  for (const o of orders) {
    if (o.sync_status === 'pending') {
      out.push({ type: 'order', action: o.pending_action || 'create', record: o });
    }
  }
  out.sort((a, b) => String(a.record.updated_at).localeCompare(String(b.record.updated_at)));
  return out;
}

export async function pendingCount() {
  return (await pendingRecords()).length;
}

const storeOf = (type) => (type === 'product' ? 'products' : 'orders');

// Strip the local-only bookkeeping fields from a record the server has taken.
function cleanSynced(record) {
  const clean = { ...record, sync_status: 'synced' };
  delete clean.pending_action;
  delete clean.sync_error;
  delete clean.quantity_adjustment;
  delete clean.adjustment_id;
  return clean;
}

// Replace local copies with the server's version. Records that still wait to
// be sent (or were rejected) are left alone; synced records the server no
// longer has were deleted elsewhere and are removed here.
async function mergeServerChanges(changes) {
  if (!changes) return;
  for (const [type, list] of [['product', changes.products], ['order', changes.orders]]) {
    if (!Array.isArray(list)) continue;
    const store = storeOf(type);
    const local = new Map((await db.all(store)).map((r) => [r.id, r]));
    const serverIds = new Set(list.map((r) => r.id));
    for (const rec of list) {
      const mine = local.get(rec.id);
      if (mine && (mine.sync_status === 'pending' || mine.sync_status === 'rejected')) continue;
      await db.put(store, cleanSynced(rec));
    }
    for (const [id, mine] of local) {
      if (mine.sync_status === 'synced' && !serverIds.has(id)) await db.del(store, id);
    }
  }
}

async function runSync() {
  const items = await pendingRecords();
  if (!items.length) return 0;

  const payload = items.map((i) => ({
    type: i.type,
    action: i.action,
    id: i.record.id,
    record: i.record,
  }));

  let result;
  try {
    result = await syncApi.push(payload);
  } catch {
    // Keep everything pending; the next sync attempt will retry.
    toast('Sync failed. Your data is safe and will retry later.', 'error');
    refreshPendingBadge();
    return -1;
  }

  const accepted = new Set((result && result.accepted) || []);
  const rejected = new Map(((result && result.rejected) || []).map((r) => [r.id, r.reason]));
  let synced = 0;
  let refused = 0;

  for (const i of items) {
    const store = storeOf(i.type);
    const id = i.record.id;
    const current = await db.get(store, id);
    // Edited again while the request was in flight: keep it pending for the next round.
    if (current && current.updated_at !== i.record.updated_at) continue;

    if (rejected.has(id)) {
      if (current) await db.put(store, { ...current, sync_status: 'rejected', sync_error: rejected.get(id) });
      refused += 1;
    } else if (accepted.has(id)) {
      if (i.action === 'delete') await db.del(store, id);
      else await db.put(store, cleanSynced(current || i.record));
      synced += 1;
    }
  }

  await mergeServerChanges(result && result.serverChanges);

  if (synced) toast(`${synced} record${synced === 1 ? '' : 's'} synced.`, 'success');
  if (refused) toast(`${refused} record${refused === 1 ? ' was' : 's were'} not accepted by the server.`, 'error');
  refreshPendingBadge();
  return synced;
}

// Send all pending records to the API. Safe to call any time;
// does nothing when offline or when the queue is empty. If called while a
// sync is running, one more round runs afterwards so nothing is missed.
let current = null;
let again = false;
export function syncPending() {
  if (!navigator.onLine) return Promise.resolve(0);
  if (current) { again = true; return current; } // joins the run in progress
  current = (async () => {
    let total = 0;
    try {
      do {
        again = false;
        const n = await runSync();
        if (n < 0) break;
        total += n;
      } while (again);
    } finally {
      current = null;
    }
    return total;
  })();
  return current;
}

// Wire automatic syncing: on app start and whenever the connection returns.
export function initAutoSync() {
  window.addEventListener('online', () => syncPending());
  syncPending(); // also runs on page load
}
