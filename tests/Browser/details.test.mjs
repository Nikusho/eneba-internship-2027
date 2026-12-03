// Browser checks for product descriptions (Read more) and System requirements (headless Edge, CDP).
// Run: npm run test:browser -- details   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, go: goto, finish } = await startBrowser('details');
const errors = []; // page exceptions and console errors
listeners.push((msg) => { if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text); if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' ')); });
const results = []; const check = (n, ok, d = '') => results.push({ n, ok: !!ok, d });
const go = async (url) => { await ev('document.title = "__leaving__"'); await goto(url); await waitFor(`location.pathname === ${JSON.stringify(url)} && document.title !== '__leaving__'`); await waitFor(`!!document.querySelector('#about-heading') && document.querySelectorAll('#offers li').length > 0`); await sleep(300); };
const api = (u) => ev(`fetch(${JSON.stringify(u)}).then((r) => r.json())`);
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); };

// Reads the rendered About + requirements of the current page.
const read = () => ev(`(() => {
  const about = document.querySelector('#about-heading').parentElement;
  const box = about.querySelector('[id^=":"], div[id]');
  const content = [...about.querySelectorAll('div')].find((d) => d.querySelector('p') && d.id);
  const button = [...about.querySelectorAll('button')].find((b) => /Read (more|less)/.test(b.textContent));
  const req = document.querySelector('#requirements-heading')?.parentElement ?? null;
  const tabs = req ? [...req.querySelectorAll('[role=tab]')].map((t) => ({ name: t.textContent.trim(), selected: t.getAttribute('aria-selected') === 'true', tabindex: t.tabIndex })) : null;
  const columns = req ? [...req.querySelectorAll('h3')].map((h) => ({ tier: h.textContent.trim(), rows: [...h.parentElement.querySelectorAll('dl > div')].map((d) => [d.querySelector('dt').textContent.trim(), d.querySelector('dd').textContent.trim()]) })) : null;
  const consoleRows = req && !req.querySelector('h3') ? [...req.querySelectorAll('dl dt')].map((dt) => [dt.textContent.trim(), dt.nextElementSibling.textContent.trim()]) : null;
  return {
    paragraphs: [...content.querySelectorAll(':scope > p')].map((p) => p.textContent),
    features: [...content.querySelectorAll('li')].map((l) => l.textContent),
    clipped: content.scrollHeight > content.clientHeight + 1,
    maxHeight: content.style.maxHeight,
    button: button ? { text: button.textContent.trim(), expanded: button.getAttribute('aria-expanded'), controls: button.getAttribute('aria-controls') === content.id } : null,
    req: !!req, tabs, columns, consoleRows,
    overflow: document.documentElement.scrollWidth > innerWidth,
  };
})()`);
const LABELS = { os: 'OS', processor: 'Processor', memory: 'Memory', graphics: 'Graphics', directx: 'DirectX', storage: 'Storage', notes: 'Notes' };
const expectedRows = (t) => Object.entries(LABELS).filter(([k]) => t[k]).map(([k, l]) => [l, t[k]]);
const NAMES = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await goto('/');
const slugs = (await api('/api/products?per_page=48')).data.map((p) => p.slug);
const bad = { text: [], button: [], req: [], console: [] };
let withButton = 0, pcCount = 0, consoleCount = 0;
for (const slug of slugs) {
  const d = (await api(`/api/products/${slug}`)).data;
  await go(`/product/${slug}`);
  const p = await read();
  const paras = d.description.split(/\n\s*\n/).filter(Boolean);
  if (JSON.stringify(p.paragraphs) !== JSON.stringify(paras) || JSON.stringify(p.features) !== JSON.stringify(d.features)) bad.text.push(slug);
  // Button exactly when content is clipped; collapsed has a max height.
  if (p.button) { withButton++; if (!(p.clipped && p.button.text === 'Read more' && p.button.expanded === 'false' && p.button.controls && p.maxHeight)) bad.button.push([slug, p.button, p.clipped]); }
  else if (p.clipped || p.maxHeight) bad.button.push([slug, 'clipped without a button']);
  const platforms = Object.keys(d.system_requirements);
  if (platforms.length) {
    pcCount++;
    const tabNames = p.tabs.map((t) => t.name);
    const okTabs = platforms.length > 1 ? JSON.stringify(tabNames) === JSON.stringify(platforms.map((x) => NAMES[x])) && p.tabs[0].selected && p.tabs.filter((t) => t.tabindex === 0).length === 1 : tabNames.length === 0;
    const w = d.system_requirements[platforms[0]];
    const want = ['minimum', 'recommended'].filter((t) => w[t]).map((t) => ({ tier: t === 'minimum' ? 'Minimum' : 'Recommended', rows: expectedRows(w[t]) }));
    if (!okTabs || JSON.stringify(p.columns) !== JSON.stringify(want)) bad.req.push([slug, tabNames, p.columns?.map((c) => c.tier)]);
    // Every other tab shows its own values.
    for (const [i, plat] of platforms.entries()) {
      if (i === 0) continue;
      await ev(`[...document.querySelectorAll('[role=tab]')][${i}].click()`); await sleep(80);
      const q = await read(); const t = d.system_requirements[plat];
      const wantT = ['minimum', 'recommended'].filter((x) => t[x]).map((x) => ({ tier: x === 'minimum' ? 'Minimum' : 'Recommended', rows: expectedRows(t[x]) }));
      if (JSON.stringify(q.columns) !== JSON.stringify(wantT) || !q.tabs[i].selected) bad.req.push([slug, plat]);
    }
  } else if (d.console_details.length) {
    consoleCount++;
    const want = [...(d.works_on.length ? [['Platform', d.works_on.map((x) => x.name).join(', ')]] : []), ...d.console_details.map((r) => [r.label, r.value])];
    if (JSON.stringify(p.consoleRows) !== JSON.stringify(want) || p.tabs.length) bad.console.push([slug, p.consoleRows]);
  } else if (p.req) bad.req.push([slug, 'section without data']);
}
check(`all ${slugs.length} products: paragraphs and features equal the API`, bad.text.length === 0 && slugs.length >= 37, bad.text.join(', '));
check(`Read more only where the text is clipped (${withButton} products), collapsed state correct`, bad.button.length === 0 && withButton > 0, JSON.stringify(bad.button).slice(0, 300));
check(`PC requirements (${pcCount} products): tabs only for listed platforms, every tab's Minimum/Recommended rows equal the API, empty fields omitted`, bad.req.length === 0 && pcCount === 22, JSON.stringify(bad.req).slice(0, 300));
check(`console details (${consoleCount} products): platform and facts equal the API, no tabs`, bad.console.length === 0 && consoleCount === 15, JSON.stringify(bad.console).slice(0, 300));

// Read more / Read less
await go('/product/hollow-knight-steam-global');
await ev(`[...document.querySelectorAll('button')].find((b) => b.textContent.includes('Read more')).focus()`);
await ev(`document.activeElement.click()`); await sleep(150);
let s = await read();
const focusKept = await ev(`document.activeElement.textContent.includes('Read less')`);
check('Read more expands: aria-expanded=true, no max height, everything visible, focus stays on the button', s.button.text === 'Read less' && s.button.expanded === 'true' && !s.maxHeight && !s.clipped && focusKept);
await ev(`document.activeElement.click()`); await sleep(150);
s = await read();
check('Read less collapses again', s.button.text === 'Read more' && s.button.expanded === 'false' && s.clipped);

// Keyboard tabs
await ev(`document.querySelector('[role=tab]').focus()`);
const key = async (k) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: { ArrowRight: 39, ArrowLeft: 37, Home: 36, End: 35 }[k] }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k }); await sleep(80); };
const sel = () => ev(`({ selected: document.querySelector('[role=tab][aria-selected=true]').textContent, focused: document.activeElement.textContent, panel: document.querySelector('[role=tabpanel]').getAttribute('aria-labelledby') === document.querySelector('[role=tab][aria-selected=true]').id })`);
await key('ArrowRight'); const k1 = await sel();
await key('End'); const k2 = await sel();
await key('ArrowRight'); const k3 = await sel();
await key('ArrowLeft'); const k4 = await sel();
check('tabs: arrows, End and wrap-around move focus and selection; panel labelled by the selected tab', k1.selected === 'macOS' && k1.focused === 'macOS' && k2.selected === 'Linux' && k3.selected === 'Windows' && k4.selected === 'Linux' && k1.panel && k4.panel, JSON.stringify([k1, k2, k3, k4]));
await ev(`document.querySelector('#requirements-heading').scrollIntoView()`); await sleep(200); await shot('1-desktop-requirements.png');

// A PC product with no requirements shows no section (API response modified in the browser).
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/products/celeste-steam-global', requestStage: 'Response' }] });
const strip = async (msg) => { if (msg.method !== 'Fetch.requestPaused') return; const b = await send('Fetch.getResponseBody', { requestId: msg.params.requestId }); const j = JSON.parse(b.base64Encoded ? Buffer.from(b.body, 'base64').toString() : b.body); j.data.system_requirements = {}; j.data.console_details = []; j.data.features = []; j.data.description = 'Short text.'; await send('Fetch.fulfillRequest', { requestId: msg.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify(j)).toString('base64') }); };
listeners.push(strip);
await go('/product/celeste-steam-global');
s = await read();
check('no data: no System requirements section, no Features heading, no Read more on short text', !s.req && s.features.length === 0 && !s.button && !(await ev(`document.body.innerText.includes('System requirements')`)));
listeners.splice(listeners.indexOf(strip), 1); await send('Fetch.disable');

// Phones and tablets
for (const w of [320, 390, 768]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: true });
  for (const slug of ['baldurs-gate-3-steam-global', 'halo-infinite-xbox-global']) {
    await go(`/product/${slug}`);
    const q = await read();
    const geo = await ev(`(() => { const r = document.querySelector('#requirements-heading').parentElement.getBoundingClientRect(); const cols = [...document.querySelectorAll('#requirements-heading ~ * h3')].map((h) => h.parentElement.getBoundingClientRect()); return { fits: r.right <= innerWidth + 0.5, stacked: cols.length < 2 || cols[1].top >= cols[0].bottom - 1 }; })()`);
    check(`${w}px ${slug.split('-')[0]}: no sideways scroll, section fits${w < 768 ? ', requirement columns stacked' : ''}`, !q.overflow && geo.fits && (w >= 768 || geo.stacked), JSON.stringify(geo));
  }
}
await ev(`document.querySelector('#requirements-heading').scrollIntoView()`); await sleep(200); await shot('2-tablet-console.png');

check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.ok ? '' : '  (' + r.d + ')'}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);
