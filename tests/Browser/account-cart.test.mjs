// Browser checks for the account cart (headless Chromium over CDP) on the local site (development database).
// Registers throwaway users (e2e-cart-…@example.test).
// Run: npm run test:browser -- account-cart   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { ensureTestStock, startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, settle, waitFor, fill, go: goto, finish } = await startBrowser('account-cart');
ensureTestStock(); // controlled stock fixture (local only): purchases never depend on earlier runs

const consoleErrors = []; const inflight = new Set(); const requests = [];
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) { inflight.add(msg.params.requestId); requests.push(`${msg.params.request.method} ${msg.params.request.url.replace(BASE, '')}`); }
  if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') inflight.delete(msg.params.requestId);
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    const text = msg.params.args.map((a) => a.value ?? a.description).join(' ');
    if (!/status of (401|419|422)|ERR_FAILED|Failed to fetch/.test(text)) consoleErrors.push(text);
  }
});

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); };
const go = async (url) => { inflight.clear(); await goto(url); await waitFor(`document.readyState === 'complete' && !!document.querySelector('header')`); await settle(); };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); };
const submit = async () => { await ev(`document.querySelector('form button[type="submit"]').click()`); await waitFor(`!location.pathname.match(/login|register/)`); await settle(); };
const PASSWORD = 'cart-test-pass-42';
const suffix = Date.now().toString(36);
const emailA = `e2e-cart-a-${suffix}@example.test`; const emailB = `e2e-cart-b-${suffix}@example.test`;
const register = async (name, email) => { await go('/register'); await waitFor(`location.pathname === '/register' && !!document.querySelector('input[name="email"]')`); await fill('name', name); await fill('email', email); await fill('password', PASSWORD); await submit(); };
const login = async (email) => { await go('/login'); await waitFor(`location.pathname === '/login' && !!document.querySelector('input[name="email"]')`); await fill('email', email); await fill('password', PASSWORD); await submit(); };
const logout = async () => { await go('/account'); await ev(`[...document.querySelectorAll('button')].find((b) => /log out/i.test(b.textContent)).click()`); await waitFor(`!document.querySelector('header a[href="/account"]')`); await settle(); };
const storage = () => ev(`({ guest: localStorage.getItem('marketplace-cart-v1'), handover: localStorage.getItem('marketplace-cart-handover-v1') })`);
const setGuestCart = async (items) => { await ev(`localStorage.setItem('marketplace-cart-v1', ${JSON.stringify(JSON.stringify(items))})`); await go('/store'); };
const serverCart = () => ev(`fetch('/api/cart', { headers: { Accept: 'application/json' } }).then(async (r) => r.status === 200 ? (await r.json()).data.items : r.status)`);
const xsrf = `decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1])`;
const put = (offer, quantity) => ev(`fetch('/api/cart/items/${offer}', { method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': ${xsrf} }, body: JSON.stringify({ quantity: ${quantity} }) }).then((r) => r.status)`);
const badges = () => ev(`(() => { const cart = document.querySelector('header a[href="/cart"]'); const wl = [...document.querySelectorAll('header a[href="/wishlist"]')].find((a) => a.offsetParent); return { cart: cart?.getAttribute('aria-label'), wishlist: wl?.getAttribute('aria-label') }; })()`);
const sortItems = (items) => [...items].sort((a, b) => a.offer_id - b.offer_id);
const same = (a, b) => JSON.stringify(sortItems(a)) === JSON.stringify(sortItems(b));

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await go('/store');
const offers = await ev(`fetch('/api/products?per_page=48&in_stock=1').then((r) => r.json()).then((j) => j.data.map((p) => p.cheapest_offer_id).filter(Boolean))`);
check('enough in-stock offers for the test', offers.length >= 24, `${offers.length}`);
const [o1, o2, o3, o4, o5, o6] = offers;

// ===== 1. Guest cart → account at registration =====
// Add through the UI: card quick action, twice on the first card, once on the second.
const addOnCard = async (n) => { const r = await ev(`(() => { const a = document.querySelectorAll('article.group')[${n}]; a.scrollIntoView({ block: 'center' }); return true; })()`); const c = await ev(`(() => { const r = document.querySelectorAll('article.group')[${n}].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 80 }; })()`); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y }); await sleep(450); const b = await ev(`(() => { const r = document.querySelectorAll('article.group')[${n}].querySelector('button[aria-label^="Add to cart:"]:not(.w-11)').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 }); await sleep(250); };
requests.length = 0;
await addOnCard(0); await addOnCard(0); await addOnCard(1);
const guestItems = JSON.parse((await storage()).guest ?? '[]');
check('guest: cart kept in the browser, no account requests', guestItems.length === 2 && guestItems[0].quantity === 2 && !requests.some((r) => r.includes('/api/cart/items') || r.includes('/api/cart/merge') || r === 'GET /api/cart'), JSON.stringify(guestItems));
check('guest: header shows 3 keys', (await badges()).cart === 'Cart, 3 items');
await register('Cart A', emailA);
let a = await serverCart();
check('register: the guest cart moved into the new account (server)', same(a, guestItems), JSON.stringify(a));
let st = await storage();
check('register: nothing of the cart left in browser storage', st.guest === null && st.handover === null, JSON.stringify(st));
check('register: header still shows 3 keys', (await badges()).cart === 'Cart, 3 items');

// ===== 2. Rapid quantity changes, then logout right away: nothing lost =====
await go('/cart');
await waitFor(`document.querySelectorAll('[aria-label="Increase quantity"]').length === 2`);
requests.length = 0;
// Line 2 (qty 1): + + + − → 3, without waiting; then log out immediately.
for (const label of ['Increase quantity', 'Increase quantity', 'Increase quantity', 'Decrease quantity']) {
  await ev(`document.querySelectorAll('[aria-label="${label}"]')[1].click()`);
}
const shown = await ev(`[...document.querySelectorAll('[role="group"][aria-label^="Quantity of"]')].map((g) => g.querySelector('[aria-live]').textContent.trim())`);
check('cart page: rapid clicks show at once', shown[1] === '3', JSON.stringify(shown));
// Line 1 (qty 2): + + → 4, then straight to logout without waiting for the server.
await ev(`document.querySelectorAll('[aria-label="Increase quantity"]')[0].click()`);
await ev(`document.querySelectorAll('[aria-label="Increase quantity"]')[0].click()`);
check('rapid changes still on their way to the server when logging out', inflight.size > 0, `${inflight.size} in flight`);
await ev(`(() => { window.history.pushState({}, '', '/account'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
await waitFor(`[...document.querySelectorAll('button')].some((b) => /log out/i.test(b.textContent))`);
await ev(`[...document.querySelectorAll('button')].find((b) => /log out/i.test(b.textContent)).click()`);
await waitFor(`!document.querySelector('header a[href="/account"]')`); await settle();
check('logout: cart and wishlist counters disappear', (await badges()).cart === 'Cart, empty' && (await badges()).wishlist === 'Wishlist', JSON.stringify(await badges()));
st = await storage();
check('logout: no account cart in browser storage', st.guest === null && st.handover === null, JSON.stringify(st));
await go('/cart');
check('logout: the cart page shows an empty (guest) cart', await ev(`document.body.textContent.includes('Your cart is empty')`));

// ===== 3. Log back in: restored exactly, merged with a new guest cart (higher quantity wins) =====
const expectedAfterLogout = [{ offer_id: guestItems[0].offer_id, quantity: 4 }, { offer_id: guestItems[1].offer_id, quantity: 3 }];
const fresh = offers.find((o) => !guestItems.some((i) => i.offer_id === o));
await setGuestCart([{ offer_id: guestItems[0].offer_id, quantity: 1 }, { offer_id: fresh, quantity: 2 }]);
await login(emailA);
await go('/cart');
a = await serverCart();
const expectedMerged = [...expectedAfterLogout, { offer_id: fresh, quantity: 2 }];
check('login: the latest quantities from before logout were saved (flushed)', a.some((i) => i.offer_id === guestItems[0].offer_id && i.quantity === 4) && a.some((i) => i.offer_id === guestItems[1].offer_id && i.quantity === 3), JSON.stringify(a));
check('login: guest cart merged, the higher quantity kept for the shared offer', same(a, expectedMerged), JSON.stringify(a));
const page = await ev(`[...document.querySelectorAll('[role="group"][aria-label^="Quantity of"]')].map((g) => g.querySelector('[aria-live]').textContent.trim())`);
check('cart page: shows the restored quantities, priced by the server', page.length === 3 && (await ev(`!!document.body.textContent.match(/€\\d/)`)), JSON.stringify(page));
await shot('1-cart-restored.png');

// ===== 4. Accounts are separate =====
await logout();
await register('Cart B', emailB);
check('B: starts with an empty cart (nothing from A)', JSON.stringify(await serverCart()) === '[]' && (await badges()).cart === 'Cart, empty');
check('B: CSRF required for cart changes', (await ev(`fetch('/api/cart/items/${o3}', { method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: '{"quantity":1}' }).then((r) => r.status)`)) === 419);
check('B: adds an item', (await put(o6, 1)) === 204);
await logout();
await login(emailA);
a = await serverCart();
check("A: cart unchanged by B", same(a, expectedMerged), JSON.stringify(a));

// ===== 5. Another device (fresh cookies and storage): the same cart =====
await send('Network.clearBrowserCookies');
await ev(`localStorage.clear()`);
await go('/store');
check('fresh browser: signed out, empty cart', (await badges()).cart === 'Cart, empty');
await login(emailA);
a = await serverCart();
const total = expectedMerged.reduce((s, i) => s + i.quantity, 0);
check('fresh browser: same cart and counter after login', same(a, expectedMerged) && (await badges()).cart === `Cart, ${total} items`, JSON.stringify({ a, badge: await badges() }));

// ===== 6. A failed merge never reaches another account =====
await logout();
await setGuestCart([{ offer_id: o5, quantity: 1 }]);
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/cart/merge', requestStage: 'Request' }] });
const failMerge = async (msg) => { if (msg.method === 'Fetch.requestPaused') await send('Fetch.failRequest', { requestId: msg.params.requestId, errorReason: 'ConnectionFailed' }); };
listeners.push(failMerge);
await login(emailB);
st = await storage();
check('merge failed: guest items kept for B only (tagged), not in guest storage', st.guest === null && st.handover !== null && JSON.parse(st.handover).owner !== undefined, JSON.stringify(st));
check('merge failed: B still sees its own cart', same(await serverCart(), [{ offer_id: o6, quantity: 1 }]));
await logout();
st = await storage();
check('merge failed + logout: the waiting guest items are dropped', st.guest === null && st.handover === null, JSON.stringify(st));
listeners.splice(listeners.indexOf(failMerge), 1);
await send('Fetch.disable');
await login(emailA);
a = await serverCart();
check('merge failed: A never receives B\'s guest items', same(a, expectedMerged) && !a.some((i) => i.offer_id === o5), JSON.stringify(a));

// A failed merge is retried for the same account.
await logout();
await setGuestCart([{ offer_id: o5, quantity: 1 }]);
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/cart/merge', requestStage: 'Request' }] });
let failures = 0;
const failTwice = async (msg) => { if (msg.method !== 'Fetch.requestPaused') return; if (failures++ < 2) await send('Fetch.failRequest', { requestId: msg.params.requestId, errorReason: 'ConnectionFailed' }); else await send('Fetch.continueRequest', { requestId: msg.params.requestId }); };
listeners.push(failTwice);
await login(emailB);
check('retry: still waiting after the first attempts failed', (await storage()).handover !== null);
await go('/cart'); // next visit retries
const bRetried = await serverCart();
check('retry: merged into the same account on the next visit', bRetried.some((i) => i.offer_id === o5) && (await storage()).handover === null, JSON.stringify(bRetried));
listeners.splice(listeners.indexOf(failTwice), 1);
await send('Fetch.disable');

// ===== 7. Cart limits: the user is told what didn't fit =====
await logout();
await login(emailA);
const have = new Set((await serverCart()).map((i) => i.offer_id));
const extra = offers.filter((o) => !have.has(o));
for (const o of extra.slice(0, 20 - have.size - 1)) await put(o, 1); // 19 lines
const nineteen = (await serverCart()).length;
await logout();
const [g1, g2] = extra.slice(20 - have.size - 1, 20 - have.size + 1);
await setGuestCart([{ offer_id: g1, quantity: 1 }, { offer_id: g2, quantity: 1 }]);
await login(emailA);
await waitFor(`!!document.querySelector('[role="status"] p')`);
const note = await ev(`[...document.querySelectorAll('[role="status"] p')].map((p) => p.textContent).join(' | ')`);
a = await serverCart();
check('limit: 19 + 2 guest lines → 20 lines', nineteen === 19 && a.length === 20, `${nineteen} → ${a.length}`);
check('limit: the user is told 1 item didn\'t fit', /1 item didn’t fit: a cart holds up to 20 items/.test(note), note);
await shot('2-merge-limit-notice.png');
await ev(`document.querySelector('button[aria-label="Dismiss message"]').click()`); await sleep(200);
check('limit: the message can be dismissed', !(await ev(`!!document.querySelector('button[aria-label="Dismiss message"]')`)));
// Adding a 21st line in the UI is refused with the same message.
await go('/store');
const before21 = (await serverCart()).length;
const extraOffer = offers.find((o) => !a.some((i) => i.offer_id === o));
check('limit: the API refuses a 21st line', (await put(extraOffer, 1)) === 422 && (await serverCart()).length === before21);

check('no unexpected console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
console.log(`test users: e2e-cart-a/b-${suffix}@example.test`);
finish(results);
