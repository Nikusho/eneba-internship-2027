// CSP and Permissions-Policy verification on the built app (run with public/hot moved away).
// Run: npm run test:browser -- csp   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, settle, fill, payReady, clickPay, go: goto, finish } = await startBrowser('csp');
const consoleErrors = []; const inflight = new Set(); const checkoutPosts = [];
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) { inflight.add(msg.params.requestId); if (msg.params.request.url.endsWith('/api/checkout') && msg.params.request.method === 'POST') checkoutPosts.push({ key: msg.params.request.headers['Idempotency-Key'], body: msg.params.request.postData }); }
  if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') inflight.delete(msg.params.requestId);
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') { const t = msg.params.args.map((a) => a.value ?? a.description).join(' '); if (!/status of (401|409|422)|Failed to fetch|ERR_/.test(t)) consoleErrors.push(t); }
});

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const go = async (url, ready) => { inflight.clear(); await goto(url); if (ready) await waitFor(ready); await settle(); };
const apiJson = (u) => ev(`fetch(${JSON.stringify(u)}, { headers: { Accept: 'application/json' } }).then((r) => r.json())`);

// ---- CSP / Permissions-Policy verification on the built app (appended to the shared preamble) ----
const violations = []; const logErrors = [];
await send('Log.enable');
listeners.push((msg) => { if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') logErrors.push(`${msg.params.entry.source}: ${msg.params.entry.text}`.slice(0, 200)); });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));` });
// Local Herd injects two inline scripts of its own into every page (its error hook and studio loader); production
// has no Herd. Our own HTML must have NO inline script, so a blocked inline script is only excused when every inline
// script on the page is Herd's.
let ownInline = 0; let herdBlocked = 0;
const collect = async (label) => {
  const v = await ev('window.__csp || []');
  const inl = await ev(`[...document.querySelectorAll('script:not([src])')].map((s) => s.textContent.includes('__HERD') ? 'herd' : 'own')`);
  ownInline += inl.filter((x) => x === 'own').length;
  for (const x of v) { if (/^script-src-elem inline/.test(x) && inl.length > 0 && inl.every((k) => k === 'herd')) herdBlocked++; else violations.push(`${label}: ${x}`); }
};
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });

await go('/', "document.querySelectorAll('article.group').length > 0");
const headers = await ev(`fetch('/', { cache: 'no-store' }).then((r) => ({ csp: r.headers.get('content-security-policy'), pp: r.headers.get('permissions-policy') }))`);
const viteHot = await ev(`[...document.scripts].some((s) => /@vite\\/client|:5173/.test(s.src))`);
check('built app served (not the Vite dev server), with CSP and Permissions-Policy headers', !viteHot && /script-src 'self'/.test(headers.csp ?? '') && /clipboard-write=\(self\)/.test(headers.pp ?? ''), JSON.stringify(headers).slice(0, 200));
await sleep(1500); await collect('home');
const imgs = await ev(`[...document.images].filter((i) => i.complete && i.naturalWidth > 0).length`);
check('homepage: banners and covers load', imgs > 5, String(imgs));

const pages = ['/store', '/store?genre%5B%5D=rpg&sort=price_asc', '/product/hollow-knight-steam-global', '/product/mario-kart-8-deluxe-nintendo-eshop-uk', '/sellers/pixelvault', '/cart', '/login', '/register', '/no-such-page'];
for (const p of pages) { await go(p); await sleep(700); await collect(p); }
// Search suggestions (fetch to /api), product interactions
await go('/store', "document.querySelectorAll('article.group').length > 0");
await ev(`(() => { const i = document.querySelector('header input[role="combobox"]'); i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'elden'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await waitFor(`document.querySelectorAll('[role="listbox"] [role="option"]').length > 0`); await sleep(500); await collect('search');
check('search suggestions (fetch to /api) work under the CSP', (await ev(`document.querySelectorAll('[role="listbox"] [role="option"]').length`)) > 0);

// Signed in: Buy now → pay → Display key → Copy (clipboard-write allowed for self)
await go('/register', `!!document.querySelector('input[name="email"]')`);
const email = `e2e-csp-${Date.now().toString(36)}@example.test`;
await fill('name', 'CSP Test'); await fill('email', email); await fill('password', 'csp-test-4242');
await ev(`document.querySelector('form button[type="submit"]').click()`);
await waitFor(`!!document.querySelector('header a[href="/account"]')`); await settle();
const offer = (await apiJson('/api/products?per_page=1&in_stock=1')).data[0].cheapest_offer_id;
await go(`/checkout?buy=${offer}`, payReady); await collect('checkout');
await clickPay();
await waitFor(`location.pathname.startsWith('/checkout/complete/')`); await settle();
await ev(`[...document.querySelectorAll('button')].find((b) => /Display key/.test(b.textContent)).click()`);
await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] code').length === 1`);
const box = await ev(`(() => { const b = document.querySelector('button[aria-label^="Copy key"]'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
await sleep(400);
check('Copy still works under the Permissions-Policy (button says "Copied")', (await ev(`document.querySelector('button[aria-label^="Copy key"]').textContent.trim()`)) === 'Copied');
await collect('confirmation');
for (const p of ['/orders', '/wishlist', '/account']) { await go(p); await sleep(700); await collect(p); }

check(`our pages have no inline script (only local Herd's, ${herdBlocked} of its injections blocked as intended)`, ownInline === 0, String(ownInline));
check(`no CSP violations on ${pages.length + 7} pages and flows`, violations.length === 0, violations.slice(0, 5).join(' | '));
check('no browser log errors (blocked resources, refused scripts or styles)', logErrors.filter((e) => !/status of (401|404|409|422)/.test(e) && !/Executing inline script violates/.test(e)).length === 0, logErrors.slice(0, 5).join(' | '));
check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  (${r.detail})`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);
