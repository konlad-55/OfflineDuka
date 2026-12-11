# StockWise

Offline-first order management and stock advice for hardware shops.
Plain HTML/CSS/JS (ES modules) — no frameworks, no build step, no CDN.

## Folder structure

```
index.html            Landing page
signup.html           Registration
login.html            Login
dashboard.html        Today's sales, pending syncs, low stock
products.html         Product list / add / edit / delete
new-order.html        Create an order (works offline)
orders.html           Order history, filters, status & payment updates
recommendations.html  Demand forecast + reorder advice
sw.js                 Service worker (app-shell cache + API network-first)
manifest.webmanifest  PWA manifest
css/
  styles.css          Shared stylesheet (all design tokens here)
js/
  config.js           API_BASE url + MOCK_MODE flag
  db.js               IndexedDB wrapper (hand-written, promise-based)
  api.js              All fetch calls to the Spring Boot API
  auth.js             Signup / login / logout / route guard
  sync.js             Pending queue + POST /api/sync logic
  ui.js               Shared helpers: shell nav, toasts, badges, TZS format
  dashboard.js        Page script
  products.js         Page script
  new-order.js        Page script
  orders.js           Page script
  recommendations.js  Page script
icons/                App icons (PNG 192, 512, maskable 512)
```

`sw.js` and `manifest.webmanifest` stay at the root on purpose: the
service worker must be at the root to control the whole app.

## How it works (offline-first)

- Every product and order lives in **IndexedDB** on the device.
- Every save creates/updates a record with `sync_status: "pending"`, a
  device-generated `id` (`crypto.randomUUID()`) and `updated_at`.
- `sync.js` pushes pending records, oldest first, to `POST /api/sync`
  when the app starts, when the `online` event fires, or via the
  **Sync** button in the top bar. Failures stay pending and retry later.
- The service worker caches the whole app shell, so every page opens
  with no connection. API **reads** are network-first with cache fallback.

## Run it

Any static file server works. From this folder:

```bash
npx serve .
# or use the "Live Server" extension in VS Code
```

Then open the printed URL (e.g. `http://localhost:3000`).

> **Note:** a real PWA install needs **HTTPS** (or `localhost`, which
> browsers treat as secure). On a phone over LAN you will need HTTPS —
> e.g. `npx serve` won't do it; use a tunnel or a dev cert.

## Connect to the backend

Edit `config.js`:

```js
export const API_BASE = 'http://localhost:8080'; // your Spring Boot URL
export const MOCK_MODE = false;                  // true = sample data, no API needed
```

With `MOCK_MODE = true` (default) signup/login accept anything and the
Advice page shows realistic sample recommendations, so the whole app
can be tested before the backend is ready.

## Automated tests

The app has no build step. `package.json` only exists to run the offline/sync tests
(jsdom + fake IndexedDB + an in-memory copy of the API):

```bash
npm install
npm test
```

## Sync rules (what the app does with the server's answer)

- Accepted records become **Synced**. Rejected ones (for example "Insufficient stock")
  show **Not accepted: reason** and are not retried.
- After every sync the server's products and orders replace the local copies, so stock
  numbers always match the server once online.
- A stock edit is sent as a change amount with an id, so a retried sync applies it once and
  sales made on another device are not overwritten.
- Logging in to a different shop on the same device clears the previous shop's local data.

## Test checklist — offline mode

1. Open the app **online** and log in (MOCK_MODE accepts any phone/password).
2. Add a few products.
3. Open DevTools → Network → set **Offline**, or turn off mobile data.
4. Create an order — it should save and show a "Waiting to sync" badge.
5. Turn the connection back **on**.
6. Click **Sync** (or just wait/reload) — the badge changes to "Synced"
   and a toast confirms the count.
7. Check the backend received the records via `POST /api/sync`.
8. Reload the page while offline — everything still works from cache.
