// A small in-memory copy of the Spring Boot API contract (auth + /api/sync),
// written to follow the Java services line by line: ProductService.syncUpsert,
// OrderService.createForShop/updateForShop, StockService, SyncService.
// It lets the frontend be tested end to end without MySQL or Maven.
// It is a test double: the Java code itself is NOT executed by these tests.

export function createServer() {
  const shops = new Map(); // shopId -> { products: Map, orders: Map, adjustments: Set }
  const users = new Map(); // phone -> { password, shopId, name, shopName }
  const calls = []; // every /api/sync payload received
  let n = 0;
  const uid = () => `srv-${++n}`;

  const norm = (v) => String(v).replace(/[\s-]/g, '').replace(/^\+/, '').replace(/^0/, '255');
  const stockOf = (shop) => shop.products;

  function err(status, message) { const e = new Error(message); e.status = status; return e; }

  function change(product, delta) {
    const next = Number(product.quantity) + delta;
    if (next < 0) throw err(409, `Insufficient stock for ${product.name}`);
    product.quantity = next;
    product.updated_at = new Date().toISOString();
  }

  function syncProduct(shop, item, soldInBatch) {
    if (item.action === 'delete') {
      const p = shop.products.get(item.id);
      if (p) { p.deleted = true; p.updated_at = new Date().toISOString(); }
      return;
    }
    const r = { ...item.record, id: item.record.id || item.id };
    if (!r.name || r.selling_price == null || r.quantity == null) throw err(400, 'Invalid record');
    if (item.action === 'create' && soldInBatch.has(r.id)) r.quantity = Number(r.quantity) + soldInBatch.get(r.id);
    const existing = shop.products.get(r.id);
    if (!existing) {
      const p = { id: r.id, name: r.name, category: r.category, unit: r.unit, buying_price: r.buying_price,
        selling_price: r.selling_price, quantity: 0, reorder_level: r.reorder_level,
        created_at: new Date().toISOString(), updated_at: r.updated_at || new Date().toISOString(), deleted: false };
      shop.products.set(p.id, p);
      change(p, Number(r.quantity));
      return;
    }
    const lastChange = existing.updated_at;
    const delta = Number(r.quantity_adjustment || 0);
    if (delta !== 0) {
      const ref = r.adjustment_id;
      if (!(ref && shop.adjustments.has(ref))) {
        change(existing, delta);
        if (ref) shop.adjustments.add(ref);
      }
    }
    if (r.updated_at && !(r.updated_at > lastChange)) return;
    Object.assign(existing, { name: r.name, category: r.category, unit: r.unit, buying_price: r.buying_price,
      selling_price: r.selling_price, reorder_level: r.reorder_level, updated_at: r.updated_at || new Date().toISOString() });
  }

  function sale(shop, order, sign) {
    for (const i of order.items) {
      const p = shop.products.get(i.product_id);
      change(p, sign * i.qty);
    }
  }

  function syncOrder(shop, item) {
    const r = item.record;
    if (item.action === 'create') {
      if (shop.orders.has(r.id)) return;
      if (!r.items || !r.items.length) throw err(400, 'Invalid record');
      const items = r.items.map((i) => {
        const p = shop.products.get(i.product_id);
        if (!p || p.deleted) throw err(404, 'Product not found');
        return { product_id: p.id, name: p.name, unit: p.unit, qty: i.qty, unit_price: p.selling_price };
      });
      const order = { ...r, items, total: items.reduce((s, i) => s + i.qty * i.unit_price, 0), deleted: false };
      if (order.status !== 'Cancelled') {
        // all-or-nothing, like the @Transactional service
        const backup = new Map([...shop.products].map(([k, v]) => [k, { ...v }]));
        try { sale(shop, order, -1); } catch (e) { shop.products = backup; throw e; }
      }
      shop.orders.set(order.id, order);
    } else if (item.action === 'update') {
      const o = shop.orders.get(item.id);
      if (!o) throw err(404, 'Order not found');
      const before = o.status;
      if (before !== 'Cancelled' && r.status === 'Cancelled') sale(shop, o, +1);
      if (before === 'Cancelled' && r.status !== 'Cancelled') sale(shop, o, -1);
      Object.assign(o, { status: r.status, payment_status: r.payment_status, amount_paid: r.amount_paid, updated_at: r.updated_at });
    } else throw err(400, 'Orders cannot be deleted');
  }

  function handle(method, path, headers, body) {
    if (method === 'POST' && path === '/api/auth/signup') {
      if (!body.shop_name || !body.owner_name) return [400, { message: 'Validation failed' }];
      const phone = norm(body.phone);
      if (users.has(phone)) return [409, { message: 'A user with this phone already exists' }];
      const shopId = uid();
      shops.set(shopId, { products: new Map(), orders: new Map(), adjustments: new Set() });
      users.set(phone, { password: body.password, shopId, name: body.owner_name, shopName: body.shop_name });
      return [201, authResponse(phone)];
    }
    if (method === 'POST' && path === '/api/auth/login') {
      const u = users.get(norm(body.phone));
      if (!u || u.password !== body.password) return [401, { message: 'Invalid phone or password' }];
      return [200, authResponse(norm(body.phone))];
    }
    const token = (headers.Authorization || '').replace('Bearer ', '');
    const phone = token.startsWith('tok-') ? token.slice(4) : null;
    if (!phone || !users.has(phone)) return [401, { message: 'Unauthorized' }];
    const shop = shops.get(users.get(phone).shopId);

    if (method === 'POST' && path === '/api/sync') {
      calls.push(body);
      const accepted = []; const rejected = [];
      const sold = new Map();
      for (const it of body) if (it.type === 'order' && it.action === 'create' && it.record.status !== 'Cancelled') {
        for (const l of it.record.items) sold.set(l.product_id, (sold.get(l.product_id) || 0) + l.qty);
      }
      for (const it of body.filter((x) => x.type === 'product')) {
        try { syncProduct(shop, it, sold); accepted.push(it.id); } catch (e) { rejected.push({ id: it.id, reason: e.status ? e.message : 'Invalid record' }); }
      }
      for (const it of body.filter((x) => x.type === 'order')) {
        try { syncOrder(shop, it); accepted.push(it.id); } catch (e) { rejected.push({ id: it.id, reason: e.status ? e.message : 'Invalid record' }); }
      }
      return [200, {
        accepted, rejected,
        serverChanges: {
          products: [...shop.products.values()].filter((p) => !p.deleted).map((p) => ({ ...p })),
          orders: [...shop.orders.values()].filter((o) => !o.deleted).map((o) => ({ ...o })),
        },
        server_time: new Date().toISOString(),
      }];
    }
    return [404, { message: 'Not found' }];
  }

  function authResponse(phone) {
    const u = users.get(phone);
    return { token: `tok-${phone}`, user: { id: `u-${phone}`, name: u.name, phone, role: 'OWNER', shop_name: u.shopName, owner_name: u.name },
      shop: { id: u.shopId, name: u.shopName } };
  }

  return {
    calls,
    shopOf: (phone) => shops.get(users.get(norm(phone)).shopId),
    fetch: async (url, opts = {}) => {
      const path = new URL(url).pathname;
      const body = opts.body ? JSON.parse(opts.body) : undefined;
      let status; let data;
      try { [status, data] = handle(opts.method || 'GET', path, opts.headers || {}, body); }
      catch (e) { status = e.status || 500; data = { message: e.message }; }
      return { status, ok: status >= 200 && status < 300, json: async () => data };
    },
  };
}
