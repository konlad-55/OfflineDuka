// Test environment: jsdom (DOM, localStorage), fake-indexeddb, a fake API server,
// and a switchable network. The real app modules in ../js are loaded unchanged.
import 'fake-indexeddb/auto';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from './fake-server.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:3000/' });

globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.localStorage = dom.window.localStorage;
dom.window.Element.prototype.scrollIntoView = () => {};
globalThis.confirm = () => true;
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
globalThis.location = { href: 'http://localhost:3000/', search: '', replace(u) { this.href = u; } };

export const env = { server: createServer(), netDown: false, gate: null };

globalThis.fetch = async (url, opts) => {
  if (env.netDown) throw new TypeError('Failed to fetch');
  const res = await env.server.fetch(url, opts);
  if (env.gate) await env.gate;
  return res;
};

export function goOffline() { env.netDown = true; navigator.onLine = false; }
export function goOnline() { env.netDown = false; navigator.onLine = true; }

export async function resetAll() {
  const { db } = await import('../js/db.js');
  for (const s of ['kv', 'products', 'orders']) await db.clear(s);
  localStorage.clear();
  env.server = createServer();
  env.gate = null;
  goOnline();
  location.href = 'http://localhost:3000/';
  document.body.innerHTML = '';
}

export const settle = (ms = 40) => new Promise((r) => setTimeout(r, ms));

let runs = 0;
export async function openPage(name) {
  const html = new JSDOM(readFileSync(`${here}../${name}.html`, 'utf8')).window.document;
  html.querySelectorAll('script').forEach((s) => s.remove());
  document.body.innerHTML = html.body.innerHTML;
  await import(`../js/${name}.js?run=${++runs}`);
  await settle();
}

export function setVal(selector, value) {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`No element ${selector}`);
  el.value = value;
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}

export async function click(selector) {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`No element ${selector}`);
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await settle();
}

export async function submit(selector) {
  document.querySelector(selector).dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await settle();
}
