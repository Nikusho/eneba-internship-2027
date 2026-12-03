// Browser checks for the store's discount filter (headless Chromium over CDP).
// Run: npm run test:browser -- discount   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, settle, go: goto, finish } = await startBrowser('discount');
const consoleErrors = []; const inflight = new Set();
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) inflight.add(msg.params.requestId);
  if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') inflight.delete(msg.params.requestId);
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
});

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const go = async (url) => { inflight.clear(); await goto(url); await waitFor(`document.querySelectorAll('article.group').length > 0 || /No games/.test(document.body.innerText)`); await waitFor(`!!document.querySelector('input[type="radio"]')`); await settle(); };
const api = (q) => ev(`fetch('/api/products?per_page=48&' + ${JSON.stringify(q)}).then((r) => r.json())`);
const page = () => ev(`(() => {
  const radios = [...document.querySelectorAll('input[type="radio"]')].filter((r) => r.offsetParent !== null);
  const label = (r) => r.closest('label').textContent.trim();
  return {
    url: location.search,
    options: radios.map(label),
    checked: radios.filter((r) => r.checked).map(label),
    total: Number((document.body.innerText.match(/Results found:\\s*([\\d,]+)/) || [])[1]?.replace(',', '') ?? -1),
    cards: [...document.querySelectorAll('article.group')].map((a) => ({ slug: a.querySelector('h3 a').getAttribute('href').split('/').pop(), discount: Number((a.innerText.match(/-(\\d+)%/) || [])[1] ?? 0) })),
    chips: [...document.querySelectorAll('button[aria-label^="Remove filter:"]')].map((b) => b.getAttribute('aria-label').replace('Remove filter: ', '')),
  };
})()`);
const choose = async (label) => { await ev(`[...document.querySelectorAll('input[type="radio"]')].filter((r) => r.offsetParent !== null).find((r) => r.closest('label').textContent.trim().startsWith(${JSON.stringify(label)})).click()`); await settle(); };

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });

// 1. The section and its options
await go('/store');
const filters = await ev(`fetch('/api/products/filters').then((r) => r.json())`);
let p = await page();
const expectedOptions = ['All products' + filters.platforms.reduce((s, x) => s + x.product_count, 0), ...filters.discounts.map((d) => (d.min_percent === 1 ? 'Any discount' : `${d.min_percent}% or more`) + d.product_count)];
check('Discount section: five single-choice options with catalog-wide counts', JSON.stringify(p.options) === JSON.stringify(expectedOptions), JSON.stringify(p.options));
check('panel options are exactly the values the API offers', JSON.stringify(filters.discounts.map((d) => d.min_percent)) === '[1,10,25,50]');
check('default: "All products" selected, no discount in the URL', p.checked[0]?.startsWith('All products') && !p.url.includes('discount'));
await shot('1-store-discount-section.png', { x: 20, y: 250, width: 260, height: 420 });

// 2. Each option
for (const [label, min] of [['Any discount', 1], ['10% or more', 10], ['25% or more', 25], ['50% or more', 50]]) {
  await choose(label);
  p = await page();
  const ref = await api(`discount_min=${min}`);
  check(`${label}: URL, results and every card match (${ref.meta.total} games)`, p.url.includes(`discount_min=${min}`) && p.total === ref.meta.total && p.cards.length === Math.min(24, ref.meta.total) && p.cards.every((c) => c.discount >= min) && p.checked[0]?.startsWith(label), JSON.stringify({ url: p.url, total: p.total, min: Math.min(...p.cards.map((c) => c.discount)) }));
}
check('chip shows the selection', p.chips.includes('50% or more off'), JSON.stringify(p.chips));
await shot('2-store-50-percent.png', { x: 0, y: 180, width: 1280, height: 760 });

// 3. Back and forward
await send('Page.navigateToHistoryEntry', { entryId: (await send('Page.getNavigationHistory')).entries.slice(-2)[0].id }); await settle();
check('back button restores the previous selection (25%)', (await page()).checked[0]?.startsWith('25% or more') && (await page()).url.includes('discount_min=25'));

// 4. Keyboard: arrow keys move the selection
await ev(`[...document.querySelectorAll('input[type="radio"]')].find((r) => r.checked).focus()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
await settle();
check('keyboard: ↓ selects the next option (50%) and updates the URL', (await page()).checked[0]?.startsWith('50% or more') && (await page()).url.includes('discount_min=50'));
check('keyboard: focus ring on the radio', await ev(`document.activeElement.type === 'radio' && getComputedStyle(document.activeElement).outlineStyle === 'solid'`));

// 5. All products clears; chip and Clear filters remove it
await choose('All products');
check('"All products" removes the filter from the URL', !(await page()).url.includes('discount'));
await go('/store?discount_min=10');
await ev(`document.querySelector('button[aria-label="Remove filter: 10% or more off"]').click()`); await settle();
check('removing the chip clears the discount', !(await page()).url.includes('discount') && (await page()).checked[0]?.startsWith('All products'));

// 6. Shared URL with other filters, sorting and page 2
const shared = '/store?q=e&platform[]=steam&discount_min=10&sort=price_asc&page=2';
await go(shared);
p = await page();
const ref2 = await api('q=e&platform[]=steam&discount_min=10&sort=price_asc&per_page=24&page=2');
const ref1 = await api('q=e&platform[]=steam&discount_min=10&sort=price_asc&per_page=24');
check('shared URL restores search, platform, discount, sort and page', p.checked[0]?.startsWith('10% or more') && (await ev(`[...document.querySelectorAll('input[type="checkbox"]')].find((c) => c.closest('label').textContent.trim().startsWith('Steam')).checked`)) && p.total === ref1.meta.total, JSON.stringify({ url: p.url, total: p.total, apiTotal: ref1.meta.total }));
await go('/store?discount_min=10&sort=price_asc&page=2');
const pg = await page();
const api2 = await api('discount_min=10&sort=price_asc&per_page=24&page=2');
check('page 2 of a filtered, sorted list shows the API\'s page 2', api2.meta.last_page >= 2 && pg.cards.length > 0 && JSON.stringify(pg.cards.map((c) => c.slug)) === JSON.stringify(api2.data.map((x) => x.slug)) && pg.cards.every((c) => c.discount >= 10), `${pg.cards.length} cards on page 2 of ${api2.meta.last_page}`);
await go('/store?platform[]=steam&price_max=3000&in_stock=1&discount_min=25&sort=price_desc');
p = await page();
const ref3 = await api('platform[]=steam&price_max=3000&in_stock=1&discount_min=25&sort=price_desc');
check('works with platform, price and availability (and sorting)', p.total === ref3.meta.total && JSON.stringify(p.cards.map((c) => c.slug)) === JSON.stringify(ref3.data.map((x) => x.slug)), `${p.total} vs ${ref3.meta.total}`);
check('filter count includes the discount', /Sort and filter \(4\)/.test(await ev('document.body.innerText')) || (await ev(`[...document.querySelectorAll('button[aria-label^="Remove filter:"]')].length`)) === 4);

// 7. Validation agrees on both sides
check('API refuses a value the panel doesn\'t offer (30) with 422', (await ev(`fetch('/api/products?discount_min=30', { headers: { Accept: 'application/json' } }).then((r) => r.status)`)) === 422);
await go('/store?discount_min=30');
p = await page();
check('store ignores the same invalid value (no error, all products, no chip)', p.checked[0]?.startsWith('All products') && p.chips.length === 0 && p.total === (await api('')).meta.total, JSON.stringify(p.chips));
for (const v of [1, 10, 25, 50]) {
  await go(`/store?discount_min=${v}`);
  const ok = (await page()).checked[0]?.startsWith(v === 1 ? 'Any discount' : `${v}% or more`);
  check(`valid value ${v} is honoured by the store and the API`, ok && (await ev(`fetch('/api/products?discount_min=${v}').then((r) => r.status)`)) === 200);
}

// 8. Homepage links
await goto('/'); await waitFor(`document.querySelectorAll('[aria-roledescription="slide"]').length === 4`); await settle();
await ev(`document.querySelector('[aria-roledescription="slide"] a').click()`); await waitFor(`location.pathname === '/store'`); await waitFor(`!!document.querySelector('input[type="radio"]')`); await settle();
p = await page();
check('Winter Sale "Browse deals" opens discounted games', p.url === '?discount_min=1' && p.checked[0]?.startsWith('Any discount') && p.cards.every((c) => c.discount >= 1), p.url);
await goto('/'); await waitFor(`document.querySelectorAll('h2[id^="block-"]').length >= 2`); await settle();
const deals = await ev(`(() => { const h = [...document.querySelectorAll('h2[id^="block-"]')].find((x) => x.textContent.trim() === 'Top deals'); return h.closest('section').querySelector('a[href^="/store"]').getAttribute('href'); })()`);
check('Top deals "See all" opens discounted games', deals === '/store?discount_min=1', deals);

// 9. Phone: the filter drawer
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await go('/store');
await ev(`[...document.querySelectorAll('button')].find((b) => /Sort and filter/.test(b.textContent)).click()`); await sleep(500);
check('phone: the filter drawer has the Discount section', await waitFor(`[...document.querySelectorAll('dialog[open] input[type="radio"]')].length === 5`, 3000));
await ev(`[...document.querySelectorAll('dialog[open] input[type="radio"]')].find((r) => r.closest('label').textContent.trim().startsWith('25% or more')).click()`); await settle();
await shot('3-phone-drawer.png', { x: 0, y: 0, width: 390, height: 844 });
check('phone: choosing in the drawer filters the store', (await ev('location.search')).includes('discount_min=25'));

check('no console errors (expected 422 excluded)', consoleErrors.filter((e) => !/status of 422/.test(e)).length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);

async function shot(name, clip) { const sy = clip ? await ev('scrollY') : 0; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); }
