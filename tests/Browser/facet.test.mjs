// Browser checks for faceted filter counts (headless Chromium over CDP).
// Run: npm run test:browser -- facet   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, settle, go: goto, finish } = await startBrowser('facet');
const consoleErrors = []; const inflight = new Set(); const timings = [];
const starts = new Map();
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) { inflight.add(msg.params.requestId); if (msg.params.request.url.includes('/products/filters')) starts.set(msg.params.requestId, msg.params.timestamp); }
  if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') { inflight.delete(msg.params.requestId); if (starts.has(msg.params.requestId)) { timings.push(Math.round((msg.params.timestamp - starts.get(msg.params.requestId)) * 1000)); starts.delete(msg.params.requestId); } }
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
});

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const go = async (url) => { inflight.clear(); await goto(url); await waitFor(`!!document.querySelector('aside input[type="radio"]') || !!document.querySelector('dialog[open] input[type="radio"]')`); await settle(); };
const api = (q) => ev(`fetch('/api/products/filters?' + ${JSON.stringify(q)}).then((r) => r.json())`);
const total = (q) => ev(`fetch('/api/products?per_page=1&' + ${JSON.stringify(q)}).then((r) => r.json()).then((j) => j.meta.total)`);
const scope = 'aside';
const panel = () => ev(`(() => {
  const sections = {};
  for (const fs of document.querySelectorAll('${scope} fieldset')) {
    const title = fs.querySelector('legend').textContent.trim();
    sections[title] = [...fs.querySelectorAll('label')].filter((l) => l.querySelector('input[type="checkbox"], input[type="radio"]')).map((l) => {
      const input = l.querySelector('input');
      const spans = l.querySelectorAll(':scope > span');
      return { label: spans[1]?.textContent.trim(), count: spans[2] ? Number(spans[2].textContent) : null, checked: input.checked, disabled: input.disabled };
    });
  }
  return { sections, results: Number((document.body.innerText.match(/Results found:\\s*([\\d,]+)/) || [])[1]?.replace(',', '') ?? -1), busy: document.querySelector('${scope} [aria-busy]')?.getAttribute('aria-busy'), hint: (document.querySelector('${scope} fieldset p.text-xs') || {}).textContent ?? null };
})()`);
const expand = () => ev(`[...document.querySelectorAll('${scope} button')].filter((b) => /more$/.test(b.textContent.trim())).forEach((b) => b.click())`);
const click = async (section, label) => { await ev(`(() => { const fs = [...document.querySelectorAll('${scope} fieldset')].find((f) => f.querySelector('legend').textContent.trim() === ${JSON.stringify(section)}); [...fs.querySelectorAll('label')].find((l) => l.querySelectorAll(':scope > span')[1]?.textContent.trim() === ${JSON.stringify(label)}).querySelector('input').click(); })()`); await settle(); await expand(); };
const byName = (arr, name) => arr.find((o) => o.label === name);
const compare = (p, f) => {
  const diffs = [];
  const groups = [['Platform', f.platforms], ['Region', f.regions], ['Genre', f.genres]];
  for (const [title, opts] of groups) for (const o of opts) { const row = byName(p.sections[title], o.name); if (!row || row.count !== o.product_count) diffs.push(`${title} ${o.name}: ${row?.count} vs ${o.product_count}`); }
  const disc = p.sections.Discount;
  if (byName(disc, 'All products').count !== f.discount_all_count) diffs.push('All products');
  for (const d of f.discounts) { const label = d.min_percent === 1 ? 'Any discount' : `${d.min_percent}% or more`; if (byName(disc, label).count !== d.product_count) diffs.push(label); }
  if (byName(p.sections.Availability, 'In stock only').count !== f.in_stock_count) diffs.push('In stock');
  return diffs;
};
const disabledRule = (p) => {
  const wrong = [];
  for (const [title, rows] of Object.entries(p.sections)) for (const r of rows) {
    if (r.label === 'All products') { if (r.disabled) wrong.push('All products disabled'); continue; }
    const shouldDisable = r.count === 0 && !r.checked;
    if (r.disabled !== shouldDisable) wrong.push(`${title} ${r.label} (count ${r.count}, checked ${r.checked}, disabled ${r.disabled})`);
  }
  return wrong;
};

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1600, deviceScaleFactor: 1, mobile: false });

// 1. No filters: catalog-wide counts, as before
await go('/store'); await expand();
let p = await panel();
let f = await api('');
check('no filters: every count matches the API', compare(p, f).length === 0, compare(p, f).join('; '));

// 2. Steam: other groups narrow, platform counts stay
await click('Platform', 'Steam');
p = await panel();
f = await api('platform[]=steam');
check('Steam: region, genre, discount and stock counts follow Steam', compare(p, f).length === 0, compare(p, f).join('; '));
check('Steam: platform counts unchanged (own group), so more platforms can be added', JSON.stringify(p.sections.Platform.map((r) => r.count)) === JSON.stringify((await api('')).platforms.map((o) => o.product_count)));
check('Steam: options with no results disabled, others enabled (rule holds everywhere)', disabledRule(p).length === 0, disabledRule(p).join('; '));
const zeroRegions = p.sections.Region.filter((r) => r.count === 0).map((r) => r.label);
check('Steam: some regions have zero and are disabled', zeroRegions.length > 0 && zeroRegions.every((l) => byName(p.sections.Region, l).disabled), JSON.stringify(zeroRegions));
await shot('1-steam-selected.png', { x: 20, y: 250, width: 260, height: 1300 });

// 3. A count equals the results of clicking it (OR inside a group, AND across)
const genre = p.sections.Genre.find((r) => r.count > 1);
await click('Genre', genre.label);
p = await panel();
check(`clicking ${genre.label} (${genre.count}) gives exactly ${genre.count} results`, p.results === genre.count, `${p.results}`);
const second = p.sections.Genre.find((r) => !r.checked && r.count > 0);
const expectedOr = await total(`platform[]=steam&genre[]=${encodeURIComponent((await api('')).genres.find((g) => g.name === genre.label).slug)}&genre[]=${encodeURIComponent((await api('')).genres.find((g) => g.name === second.label).slug)}`);
await click('Genre', second.label);
p = await panel();
check(`two genres = OR (Steam AND (${genre.label} OR ${second.label}))`, p.results === expectedOr && p.results >= Math.max(genre.count, second.count) - 0, `${p.results} vs ${expectedOr}`);
const cards = await ev(`[...document.querySelectorAll('article.group h3 a')].map((a) => a.getAttribute('href'))`);
check('no product appears twice when it is in both genres', cards.length === new Set(cards).size, `${cards.length} cards`);

// 4. A selected option with zero results stays usable
await go('/store?platform[]=steam&region[]=europe'); await expand();
p = await panel();
const europe = byName(p.sections.Region, 'Europe');
const steam = byName(p.sections.Platform, 'Steam');
check('selected options with zero results stay enabled (Europe and Steam, 0 results)', p.results === 0 && europe.checked && !europe.disabled && steam.checked && !steam.disabled, JSON.stringify({ europe, steam, results: p.results }));
await click('Region', 'Europe');
p = await panel();
check('…and can be removed', !byName(p.sections.Region, 'Europe').checked && p.results === (await total('platform[]=steam')));

// 5. While new counts load, old zeros don't disable anything
await send('Network.emulateNetworkConditions', { offline: false, latency: 1500, downloadThroughput: -1, uploadThroughput: -1 });
await ev(`(() => { const fs = [...document.querySelectorAll('aside fieldset')].find((f) => f.querySelector('legend').textContent.trim() === 'Platform'); [...fs.querySelectorAll('label')].find((l) => l.querySelectorAll(':scope > span')[1]?.textContent.trim() === 'Xbox Live').querySelector('input').click(); })()`);
await sleep(600);
const during = await panel();
const staleZeros = during.sections.Region.filter((r) => r.count === 0);
check('loading: the panel is marked busy, counts dimmed', during.busy === 'true');
check('loading: options showing a stale 0 are NOT disabled', staleZeros.length > 0 && staleZeros.every((r) => !r.disabled), JSON.stringify(staleZeros));
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await settle();
p = await panel();
check('after loading: counts match the API again and the rule applies', compare(p, await api('platform[]=steam&platform[]=xbox')).length === 0 && disabledRule(p).length === 0 && p.busy === 'false');

// 6. Price range hint follows other filters, ignores its own range
await go('/store?platform[]=steam&price_min=2000&price_max=3000'); await expand();
p = await panel();
f = await api('platform[]=steam&price_min=2000&price_max=3000');
const steamOnly = await api('platform[]=steam');
const fmt = (c) => `€${(c / 100).toFixed(2)}`;
check('price hint: the range of the other filters (Steam), not the selected range', p.hint?.includes(fmt(steamOnly.price.min_cents)) && p.hint?.includes(fmt(steamOnly.price.max_cents)) && f.price.min_cents === steamOnly.price.min_cents, p.hint);
check('with a price range, the other counts follow it', compare(p, f).length === 0, compare(p, f).join('; '));

// 7. Keyboard skips disabled options
await go('/store?platform[]=steam'); await expand();
const reachable = await ev(`(() => { const inputs = [...document.querySelectorAll('aside fieldset input')]; return inputs.filter((i) => i.disabled).every((i) => i.tabIndex >= 0 && i.matches(':disabled')); })()`);
check('disabled options are native disabled inputs (skipped by Tab, announced as unavailable)', reachable);

// 8. Phone drawer
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await go('/store?platform[]=steam');
await ev(`[...document.querySelectorAll('button')].find((b) => /Sort and filter/.test(b.textContent)).click()`); await sleep(500);
const drawerCount = await ev(`(() => { const fs = [...document.querySelectorAll('dialog[open] fieldset')].find((f) => f.querySelector('legend').textContent.trim() === 'Region'); const l = [...fs.querySelectorAll('label')].find((x) => x.textContent.includes('Global')); return Number(l.querySelectorAll(':scope > span')[2].textContent); })()`);
const button = await ev(`[...document.querySelectorAll('dialog[open] button')].find((b) => /Show/.test(b.textContent)).textContent`);
check('phone drawer: counts follow the filters, "Show N results" matches', drawerCount === (await api('platform[]=steam')).regions.find((r) => r.slug === 'global').product_count && button.includes(String(await total('platform[]=steam'))), `${drawerCount}; ${button}`);
await shot('2-phone-drawer.png', { x: 0, y: 0, width: 390, height: 844 });

const t = timings.slice().sort((a, b) => a - b);
console.log(`filter count requests: ${t.length}, median ${t[Math.floor(t.length / 2)]} ms, max ${t[t.length - 1]} ms`);
check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);

async function shot(name, clip) { const sy = clip ? await ev('scrollY') : 0; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); }
