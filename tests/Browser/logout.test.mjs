// Browser checks for logout (docs/AUTH.md § Logout): revoked sessions, two tabs, old cookies, failed
// logouts, concurrent requests, logging in again. Registers e2e-logout-…@example.test.
// Run: npm run test:browser -- logout   (docs/TESTING.md § Browser tests)
import { ensureTestStock, startBrowser } from './support/browser.mjs';

const A = await startBrowser('logout'); // refuses non-local targets first
ensureTestStock(); // controlled stock fixture (local only)
const { BASE, sleep, finish } = A;
const results = []; const check = (n, ok, d = '') => results.push({ n, ok: !!ok, d });
const consoleErrors = [];
/** Collect page errors of a tab; 4xx/5xx network messages are expected in these checks. */
const watch = (t, name) => t.listeners.push((msg) => {
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(`[${name}] ${msg.params.exceptionDetails.text}`);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') { const t2 = msg.params.args.map((a) => a.value ?? a.description).join(' '); if (!/status of (401|409|419|422|500)|Failed to fetch|ERR_/.test(t2)) consoleErrors.push(`[${name}] ${t2}`); }
});
watch(A, 'A');
// A new tab of the same browser (shared cookies), opened on the app so relative fetches work.
const tab = async (name) => { const t = await A.newTab(); A.extra.push(t); watch(t, name); await t.go('/up'); return t; };
/** fetch with credentials from a tab, returning { status, body }. */
const api = (t, u, init = {}) => t.ev(`fetch(${JSON.stringify(u)}, { credentials: 'include', headers: { Accept: 'application/json' }, ...${JSON.stringify(init)} }).then(async (r) => ({ status: r.status, body: r.status === 204 ? null : await r.json().catch(() => null) }))`);

const CODE = /DEMO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/;
const PASSWORD = 'logout-test-4242';
const email = `e2e-logout-${Date.now().toString(36)}@example.test`;
const sessionCookie = async (tab) => (await tab.send('Network.getCookies', { urls: [BASE + '/'] })).cookies.find((c) => /session/i.test(c.name));
const logoutClick = (tab) => tab.ev(`[...document.querySelectorAll('button')].find((b) => /^\\s*log out\\s*$/i.test(b.textContent)).click()`);

// Setup: register, buy one key with Buy now, display it on the confirmation
await A.go('/register', `!!document.querySelector('input[name="email"]')`);
await A.fill('name', 'Logout Test'); await A.fill('email', email); await A.fill('password', PASSWORD);
await A.ev(`document.querySelector('form button[type="submit"]').click()`);
await A.waitFor(`!!document.querySelector('header a[href="/account"]')`); await A.settle();
const offer = (await api(A, '/api/products?per_page=1&in_stock=1')).body.data[0].cheapest_offer_id;
await A.go(`/checkout?buy=${offer}`, `[...document.querySelectorAll('button')].some((b) => /^Pay €/.test(b.textContent.trim()) && !b.disabled)`);
await A.ev(`[...document.querySelectorAll('button')].find((b) => /^Pay €/.test(b.textContent.trim())).click()`);
await A.waitFor(`location.pathname.startsWith('/checkout/complete/')`); await A.settle();
const ref = (await A.ev('location.pathname')).split('/').pop();
await A.ev(`[...document.querySelectorAll('button')].find((b) => /Display key/.test(b.textContent)).click()`);
await A.waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] code').length === 1`);
check('setup: signed in, bought a key and displayed it', CODE.test(await A.ev('document.body.innerText')));

// Tab B shows the order with the key displayed too
const B = await tab('B');
await B.go(`/orders/${ref}`, `document.querySelectorAll('ul[aria-label="Purchased products"] > li').length === 1`);
await B.ev(`[...document.querySelectorAll('button')].find((b) => /Display key/.test(b.textContent)).click()`);
await B.waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] code').length === 1`);
check('tab B: same session, order page with the key displayed', CODE.test(await B.ev('document.body.innerText')));

// 1. A failed logout (server error) doesn't pretend to have worked
const oldCookie = await sessionCookie(A);
await A.go('/account', `[...document.querySelectorAll('button')].some((b) => /log out/i.test(b.textContent))`);
await A.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/auth/logout', requestStage: 'Request' }] });
const failLogout = async (msg) => { if (msg.method === 'Fetch.requestPaused') await A.send('Fetch.fulfillRequest', { requestId: msg.params.requestId, responseCode: 500, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from('{"message":"Server Error","code":"server_error"}').toString('base64') }); };
A.listeners.push(failLogout);
await logoutClick(A); await A.settle(); await sleep(300);
const failed = await A.ev(`({ alert: document.querySelector('[role=alert]')?.textContent ?? '', path: location.pathname, account: !!document.querySelector('header a[href="/account"]') })`);
const stillIn = await api(A, '/api/auth/user');
check('failed logout (500): "You’re still signed in" shown, still on the account page, header still signed in, server session alive', /still signed in/i.test(failed.alert) && failed.path === '/account' && failed.account && stillIn.body?.data?.email === email, JSON.stringify(failed));
A.listeners.splice(A.listeners.indexOf(failLogout), 1); await A.send('Fetch.disable');

// 2. Logout with cart writes still in flight, then the real logout from the UI
const xsrf = `decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) || [])[1] || '')`;
await A.ev(`(() => { for (const q of [1, 2, 1, 2, 1, 2]) fetch('/api/cart/items/${offer}', { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': ${xsrf} }, body: JSON.stringify({ quantity: q }) }); })()`);
await logoutClick(A);
await A.waitFor(`location.pathname === '/'`); await A.settle(); await sleep(2500); // let the delayed writes finish
const afterA = await A.ev(`({ account: !!document.querySelector('header a[href="/account"]'), codes: /DEMO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/.test(document.documentElement.outerHTML), storage: JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) })`);
const userA = await api(A, '/api/auth/user'); const cartA = await api(A, '/api/cart'); const ordersA = await api(A, '/api/orders');
check('logout during in-flight cart writes: the server says signed out (user null, cart 401, orders 401), even after the delayed writes finished', userA.body?.data === null && cartA.status === 401 && ordersA.status === 401, JSON.stringify({ user: userA.body, cart: cartA.status, orders: ordersA.status }));
check('tab A after logout: signed-out header, no key code in the page, no checkout key or code in storage', !afterA.account && !afterA.codes && !/checkout-key:/.test(afterA.storage) && !CODE.test(afterA.storage), JSON.stringify(afterA).slice(0, 200));

// 3. Tab B is signed out at once (broadcast) and forgets the displayed key
await B.waitFor(`location.pathname === '/login'`, 5000); await sleep(300);
const afterB = await B.ev(`({ path: location.pathname, codes: /DEMO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/.test(document.documentElement.outerHTML) })`);
const ordersB = await api(B, `/api/orders/${ref}`);
check('tab B: redirected to log in, the displayed key is gone from its page, and its requests get 401', afterB.path === '/login' && !afterB.codes && ordersB.status === 401, JSON.stringify({ afterB, status: ordersB.status }));

// 4. The old session cookie, put back by hand, can't authenticate
await A.send('Network.setCookie', { name: oldCookie.name, value: oldCookie.value, url: BASE + '/', httpOnly: true, path: '/' });
const oldUser = await api(A, '/api/auth/user'); const oldCart = await api(A, '/api/cart');
const reveal = await A.ev(`fetch('/sanctum/csrf-cookie', { credentials: 'include' }).then(() => fetch('/api/orders/${ref}/items/1/keys', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'X-XSRF-TOKEN': ${xsrf} } })).then((r) => r.status)`);
check('old session cookie restored: user null, cart 401, Display key 401', oldUser.body?.data === null && oldCart.status === 401 && reveal === 401, JSON.stringify({ user: oldUser.body, cart: oldCart.status, reveal }));

// 5. Logging in again works, and the old cookie stays dead
await A.go('/login', `!!document.querySelector('input[name="email"]')`);
await A.fill('email', email); await A.fill('password', PASSWORD);
await A.ev(`document.querySelector('form button[type="submit"]').click()`);
await A.waitFor(`!!document.querySelector('header a[href="/account"]')`); await A.settle();
const relog = { user: await api(A, '/api/auth/user'), cart: await api(A, '/api/cart') };
const newCookie = await sessionCookie(A);
check('log in again: a new session that works (cart 200), with a different session cookie', relog.user.body?.data?.email === email && relog.cart.status === 200 && newCookie.value !== oldCookie.value);
const C = await tab('C');
await C.send('Network.setCookie', { name: oldCookie.name, value: oldCookie.value, url: BASE + '/', httpOnly: true, path: '/' });
const stale = await api(C, '/api/cart');
check('after logging in again, the logged-out cookie still gets 401', stale.status === 401, String(stale.status));
await C.send('Network.setCookie', { name: newCookie.name, value: newCookie.value, url: BASE + '/', httpOnly: true, path: '/' });
check('the new session still works afterwards (only the old one was revoked)', (await api(A, '/api/cart')).status === 200);

check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.ok ? '' : `  (${r.d})`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
console.log(`test user: ${email}`);
finish(results);
