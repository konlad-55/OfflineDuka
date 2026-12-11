// new-order.js - create an order offline: pick products + quantities,
// automatic TZS total, payment status, save to IndexedDB, reduce stock.
import { requireAuth } from './auth.js';
import { initShell, esc, formatTZS, toast, emptyHTML } from './ui.js';
import { db } from './db.js';
import { newId, nowISO, syncPending, initAutoSync } from './sync.js';

requireAuth();
initShell('new-order');
initAutoSync();

const view = document.getElementById('view');
let products = [];
let cart = []; // [{product, qty}]

async function load() {
  products = (await db.all('products')).filter((p) => !p.deleted);
  if (!products.length) {
    view.innerHTML = emptyHTML('No products yet. <a href="products.html?add=1">Add a product</a> first.');
    return;
  }
  render();
}

function render() {
  view.innerHTML = `
    <div class="card">
      <h3>Customer</h3>
      <div class="input-row">
        <div class="field"><label for="cust-name">Customer name</label>
          <input class="input" id="cust-name" type="text" placeholder="Walk-in customer"></div>
        <div class="field"><label for="cust-phone">Phone (optional)</label>
          <input class="input" id="cust-phone" type="tel" inputmode="tel"></div>
      </div>
    </div>

    <div class="card">
      <h3>Add items</h3>
      <div class="input-row" style="align-items:end">
        <div class="field" style="margin:0"><label for="pick-product">Product</label>
          <select class="input" id="pick-product">
            ${products.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} — ${formatTZS(p.selling_price)}/${esc(p.unit || 'piece')} (stock ${esc(p.quantity)})</option>`).join('')}
          </select></div>
        <div class="field" style="margin:0;max-width:110px"><label for="pick-qty">Qty</label>
          <input class="input" id="pick-qty" type="number" min="1" step="any" value="1"></div>
        <button class="btn" id="add-item" type="button">Add</button>
      </div>
      <div id="cart-table" style="margin-top:var(--sp-3)"></div>
    </div>

    <div class="card">
      <h3>Payment</h3>
      <div class="seg" id="pay-seg">
        <label><input type="radio" name="pay" value="Paid" checked>Paid</label>
        <label><input type="radio" name="pay" value="Partial">Partial</label>
        <label><input type="radio" name="pay" value="Unpaid">Unpaid</label>
      </div>
      <div class="field" style="margin-top:var(--sp-3);margin-bottom:0">
        <label for="amount-paid">Amount paid (TZS, optional)</label>
        <input class="input" id="amount-paid" type="number" min="0" step="any" placeholder="Leave empty if fully paid">
      </div>
    </div>

    <div class="card" style="display:flex;justify-content:space-between;align-items:center">
      <div><div class="row-sub">Total</div><div style="font-size:var(--fs-xl);font-weight:700" id="total">TZS 0</div></div>
      <button class="btn btn-primary" id="save-order">Save order</button>
    </div>`;

  document.getElementById('add-item').addEventListener('click', addItem);
  document.getElementById('save-order').addEventListener('click', saveOrder);
  document.getElementById('pick-qty').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addItem(); }
  });
  renderCart();
}

function addItem() {
  const id = document.getElementById('pick-product').value;
  const qty = Number(document.getElementById('pick-qty').value);
  const product = products.find((p) => p.id === id);
  if (!product || !(qty > 0)) { toast('Choose a product and a quantity.', 'error'); return; }
  const existing = cart.find((i) => i.product.id === id);
  const wanted = (existing ? existing.qty : 0) + qty;
  if (wanted > Number(product.quantity)) {
    toast(`Only ${product.quantity} ${product.unit || 'piece'} of ${product.name} in stock.`, 'error');
    return;
  }
  if (existing) existing.qty += qty;
  else cart.push({ product, qty });
  renderCart();
}

function renderCart() {
  const wrap = document.getElementById('cart-table');
  if (!cart.length) {
    wrap.innerHTML = emptyHTML('No items yet. Add products above.');
  } else {
    wrap.innerHTML = `<table class="table">
      <thead><tr><th>Item</th><th class="num">Price</th><th class="num">Qty</th><th class="num">Total</th><th></th></tr></thead>
      <tbody>${cart.map((i, idx) => `
        <tr>
          <td>${esc(i.product.name)}</td>
          <td class="num">${formatTZS(i.product.selling_price)}</td>
          <td class="num"><input class="input" style="width:70px;min-height:36px;text-align:right" type="number" min="1" step="any" value="${i.qty}" data-qty="${idx}"></td>
          <td class="num">${formatTZS(i.qty * i.product.selling_price)}</td>
          <td><button class="btn btn-sm btn-danger" data-remove="${idx}">Remove</button></td>
        </tr>`).join('')}</tbody></table>`;
    wrap.querySelectorAll('[data-qty]').forEach((inp) =>
      inp.addEventListener('change', () => {
        const item = cart[Number(inp.dataset.qty)];
        const v = Number(inp.value);
        if (v > Number(item.product.quantity)) toast(`Only ${item.product.quantity} in stock.`, 'error');
        else if (v > 0) item.qty = v;
        renderCart();
      }));
    wrap.querySelectorAll('[data-remove]').forEach((b) =>
      b.addEventListener('click', () => { cart.splice(Number(b.dataset.remove), 1); renderCart(); }));
  }
  const total = cart.reduce((s, i) => s + i.qty * i.product.selling_price, 0);
  document.getElementById('total').textContent = formatTZS(total);
}

async function saveOrder() {
  if (!cart.length) { toast('Add at least one item.', 'error'); return; }
  const short = cart.find((i) => i.qty > Number(i.product.quantity));
  if (short) { toast(`Not enough stock for ${short.product.name}.`, 'error'); return; }
  const btn = document.getElementById('save-order');
  btn.disabled = true;

  const total = cart.reduce((s, i) => s + i.qty * i.product.selling_price, 0);
  const payment = document.querySelector('input[name="pay"]:checked').value;
  const typedAmount = document.getElementById('amount-paid').value;
  // "Leave empty if fully paid": empty means the full total for Paid, nothing for Unpaid.
  const amountPaid = typedAmount !== '' ? Number(typedAmount) || 0 : payment === 'Paid' ? total : 0;
  const order = {
    id: newId(),
    customer_name: document.getElementById('cust-name').value.trim() || 'Walk-in customer',
    customer_phone: document.getElementById('cust-phone').value.trim(),
    items: cart.map((i) => ({
      product_id: i.product.id,
      name: i.product.name,
      unit: i.product.unit || 'piece',
      qty: i.qty,
      unit_price: i.product.selling_price,
    })),
    total,
    amount_paid: amountPaid,
    payment_status: payment,
    status: 'Pending',
    created_at: nowISO(),
    updated_at: nowISO(),
    sync_status: 'pending',
    pending_action: 'create',
  };

  try {
    await db.put('orders', order);
    // Reduce stock locally for each item.
    for (const item of cart) {
      const p = products.find((x) => x.id === item.product.id);
      if (!p) continue;
      await db.put('products', {
        ...p,
        quantity: Math.max(0, Number(p.quantity) - item.qty),
        updated_at: nowISO(),
        sync_status: 'pending',
        pending_action: p.pending_action === 'create' ? 'create' : 'update',
      });
    }
    toast('Order saved.', 'success');
    syncPending();
    location.href = 'orders.html';
  } catch {
    toast('Could not save the order. Please try again.', 'error');
    btn.disabled = false;
  }
}

load();
