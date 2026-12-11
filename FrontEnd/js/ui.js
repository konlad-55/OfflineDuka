// ui.js - shared UI helpers: page shell (sidebar/bottom nav), toasts,
// online/offline badge, pending-count badge, formatting. No frameworks.
import { logout } from './auth.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function formatTZS(n) {
  return 'TZS ' + Number(n || 0).toLocaleString('en-US');
}

export function timeAgo(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString();
}

export function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

// ---- Toasts ----
export function toast(msg, type = 'info') {
  let wrap = document.getElementById('toast-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'toast-wrap';
    document.body.appendChild(wrap);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

// ---- Online / offline badge ----
export function isOnline() {
  return navigator.onLine;
}

function setOnlineBadge() {
  const el = document.getElementById('online-badge');
  if (!el) return;
  const online = navigator.onLine;
  el.textContent = online ? 'Online' : 'Offline';
  el.className = `badge ${online ? 'badge-green' : 'badge-amber'}`;
}

// ---- Pending sync count badge (topbar + bottom nav dot) ----
export async function refreshPendingBadge() {
  // Dynamic import avoids a circular dependency with sync.js.
  const { pendingCount } = await import('./sync.js');
  const n = await pendingCount();
  const el = document.getElementById('pending-badge');
  if (el) {
    el.textContent = `${n} to sync`;
    el.style.display = n ? '' : 'none';
  }
}

// ---- Page shell ----
// Each internal page has <body><main id="main">...</main></body>.
// initShell('products') wraps that content with sidebar/topbar/bottom nav.
const NAV = [
  { href: 'dashboard.html', label: 'Dashboard', icon: 'grid', page: 'dashboard' },
  { href: 'products.html', label: 'Products', icon: 'box', page: 'products' },
  { href: 'new-order.html', label: 'New Order', icon: 'cart', page: 'new-order' },
  { href: 'orders.html', label: 'Orders', icon: 'list', page: 'orders' },
  { href: 'recommendations.html', label: 'Advice', icon: 'bulb', page: 'recommendations' },
];

const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
  bulb: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  sync: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

export function initShell(activePage) {
  const oldMain = document.getElementById('main');
  const app = document.createElement('div');
  app.className = 'app';
  app.innerHTML = `
    <aside class="sidebar">
      <div class="brand">StockWise</div>
      <nav class="side-nav" id="side-nav"></nav>
      <button class="btn btn-ghost btn-block" id="logout-btn">${icon('logout')} Log out</button>
    </aside>
    <div class="body">
      <header class="topbar">
        <div class="brand brand-mobile">StockWise</div>
        <div class="topbar-right">
          <button class="btn btn-ghost btn-sm" id="sync-btn" title="Sync now">${icon('sync')} Sync</button>
          <span id="pending-badge" class="badge badge-amber" style="display:none"></span>
          <span id="online-badge" class="badge badge-green">Online</span>
        </div>
      </header>
      <main class="content" id="main"></main>
    </div>
    <nav class="bottomnav" id="bottomnav"></nav>`;

  // Move the page's own content into the new shell.
  const content = app.querySelector('#main');
  while (oldMain && oldMain.firstChild) content.appendChild(oldMain.firstChild);
  oldMain?.remove();
  document.body.appendChild(app);

  // Sidebar + bottom nav links.
  const links = (cls) => NAV.map((n) => `
    <a class="${cls} ${n.page === activePage ? 'active' : ''}" href="${n.href}">
      ${icon(n.icon)}<span>${n.label}</span>
    </a>`).join('');
  app.querySelector('#side-nav').innerHTML = links('side-link');
  app.querySelector('#bottomnav').innerHTML = links('nav-item');

  app.querySelector('#logout-btn').addEventListener('click', logout);
  app.querySelector('#sync-btn').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    const { syncPending } = await import('./sync.js');
    await syncPending();
    refreshPendingBadge();
    e.currentTarget.disabled = false;
  });

  window.addEventListener('online', setOnlineBadge);
  window.addEventListener('offline', setOnlineBadge);
  setOnlineBadge();
  refreshPendingBadge();
  // Keep the badge fresh if other tabs change data.
  setInterval(refreshPendingBadge, 30000);

  // Register the service worker once (all internal pages share it).
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

// ---- Small building blocks ----
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function emptyHTML(text) {
  return `<div class="empty"><p>${esc(text)}</p></div>`;
}

// Simple modal: returns {close}. contentHTML must already be escaped.
export function openModal(contentHTML) {
  const overlay = el(`<div class="modal-overlay"><div class="modal" role="dialog">${contentHTML}</div></div>`);
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  return { close, el: overlay };
}
