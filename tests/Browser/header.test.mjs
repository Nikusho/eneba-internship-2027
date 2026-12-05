// Header layout check at every 20 px from 320 to 1920, guest and signed in (long name).
//
// Run: npm run test:browser -- header   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, go: goto, finish } = await startBrowser('header');

const measure = `(() => {
  const vis = (e) => e && e.offsetParent !== null;
  const rect = (e) => e.getBoundingClientRect();
  const res = { w: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth, problems: [] };
  const desk = [...document.querySelectorAll('header > div')].find((d) => vis(d) && d.querySelector('nav[aria-label="Main"]'));
  if (desk) {
    res.layout = 'desktop';
    const row = desk.querySelector('div');
    const logo = row.querySelector('a[aria-label*="home"]');
    const logoRight = Math.max(...[...logo.querySelectorAll('svg, span')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => rect(e).right));
    const search = rect(row.querySelector('input').closest('.max-w-\\\\[550px\\\\]'));
    const right = rect(row.lastElementChild);
    res.logoRight = Math.round(logoRight); res.searchLeft = Math.round(search.left); res.searchRight = Math.round(search.right); res.searchWidth = Math.round(search.width);
    if (logoRight > search.left - 8) res.problems.push('logo touches search');
    if (search.right > right.left - 8) res.problems.push('search touches account area');
    const accountRight = Math.max(...[...row.lastElementChild.querySelectorAll('a, span, svg')].map((e) => rect(e).right));
    if (accountRight > innerWidth) res.problems.push('account area cut off');
    const ul = desk.querySelector('nav[aria-label="Main"] li[data-link]').parentElement;
    const ulRect = rect(ul);
    const links = [...ul.querySelectorAll(':scope > li[data-link]')];
    const shown = links.filter((li) => getComputedStyle(li).visibility === 'visible');
    res.navShown = shown.length; res.navTotal = links.length;
    for (const li of shown) { const r = rect(li); if (r.right > ulRect.right + 0.5 || r.top >= ulRect.bottom) res.problems.push('visible link clipped: ' + li.textContent); }
    for (const li of links.filter((l) => !shown.includes(l))) { const a = li.querySelector('a'); if (getComputedStyle(a).visibility !== 'hidden') res.problems.push('hidden link focusable: ' + li.textContent); }
    if (shown.length > 0 && shown.length < links.length && links.indexOf(shown[shown.length - 1]) !== shown.length - 1) res.problems.push('hidden links not at the end');
  } else {
    res.layout = 'mobile';
    const row = document.querySelector('button[aria-label="Open menu"]').parentElement;
    const logo = row.children[1];
    const logoRight = Math.max(...[...logo.querySelectorAll('svg, span')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => rect(e).right));
    if (logoRight > rect(row.children[2]).left + 0.5) res.problems.push('logo overlaps icons');
    const icons = [...row.querySelectorAll(':scope > a, :scope > button')].filter((e) => e !== logo).map((e) => Math.round(rect(e).width));
    if (icons.some((w) => w !== 44)) res.problems.push('icon not 44px: ' + icons.join(','));
    if (Math.max(...[...row.children].map((c) => rect(c).right)) > innerWidth) res.problems.push('row overflows');
  }
  if (res.overflow) res.problems.push('horizontal page scroll');
  return res;
})()`;

const results = { guest: [], signedIn: [] };
async function sweep(who) {
  for (let w = 320; w <= 1920; w += 20) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 1024 });
    await sleep(350);
    const r = await ev(measure);
    results[who].push(r);
  }
}

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await goto('/store'); await waitFor(`document.querySelectorAll('nav[aria-label="Main"] li[data-link]').length === 8`);
await sleep(500);
await sweep('guest');

// Sign in with a long name.
const email = `e2e-header-${Date.now().toString(36)}@example.test`;
await ev(`(async () => { await fetch('/sanctum/csrf-cookie'); const t = decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1]); return (await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': t }, body: JSON.stringify({ name: 'Maximilianalexander Montgomery-Wellington', email: '${email}', password: 'header-test-42' }) })).status; })()`);
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await goto('/store'); await waitFor(`!!document.querySelector('header a[href="/account"]') && document.querySelectorAll('nav[aria-label="Main"] li[data-link]').length === 8`);
await sleep(500);
await sweep('signedIn');

let failures = 0;
for (const who of ['guest', 'signedIn']) {
  const bad = results[who].filter((r) => r.problems.length);
  failures += bad.length;
  console.log(`${who}: ${results[who].length} widths, ${bad.length} with problems`);
  for (const r of bad) console.log('   ', r.w, r.problems.join('; '));
}
// Wide screens keep the previous appearance (measured before the fix): a 550px search box 40px after the logo.
// The positions themselves follow the wordmark's width ("nevio" since the rebrand), so they aren't pinned.
for (const w of [1280, 1366]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(350);
  const r = await ev(measure);
  const same = r.searchWidth === 550 && r.searchLeft - r.logoRight === 40;
  if (!same) failures++;
  console.log(`${same ? 'PASS' : 'FAIL'}  ${w}px unchanged: logo ${r.logoRight}, search ${r.searchLeft}–${r.searchRight} (${r.searchWidth}px wide, ${r.searchLeft - r.logoRight}px after the logo)`);
}
const g = results.guest.filter((r) => r.layout === 'desktop');
console.log('desktop search width at 1020–1200:', g.filter((r) => r.w <= 1200).map((r) => `${r.w}:${r.searchWidth}`).join(' '));
console.log('links shown at 1020–1300:', g.filter((r) => r.w <= 1300).map((r) => `${r.w}:${r.navShown}/${r.navTotal}`).join(' '));

// Hidden links are in the Categories menu, and hidden links are not reachable with Tab.
await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(400);
const hiddenLabels = await ev(`[...document.querySelectorAll('nav[aria-label="Main"] li[data-link]')].filter((li) => getComputedStyle(li).visibility === 'hidden').map((li) => li.textContent.trim())`);
await ev(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Categories').click()`); await sleep(300);
const inMenu = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Categories'); return [...document.getElementById(b.getAttribute('aria-controls')).querySelectorAll('a')].map((a) => a.firstChild.textContent.trim()); })()`);
const allInMenu = hiddenLabels.every((l) => inMenu.includes(l));
if (!allInMenu) failures++;
console.log(`${allInMenu ? 'PASS' : 'FAIL'}  1024px: hidden links ${JSON.stringify(hiddenLabels)} are in the Categories menu`);
const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 30, width: 1024, height: 520, scale: 1 } });
fs.writeFileSync(path.join(SHOTS, 'header-1024-categories.png'), Buffer.from(shot.data, 'base64'));
await ev(`document.activeElement.blur()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
// Tab through the navigation row: focus never lands on a hidden link.
await ev(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Categories').focus()`);
const focused = [];
for (let i = 0; i < 12; i++) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); focused.push(await ev(`(() => { const a = document.activeElement; const li = a.closest('li[data-link]'); return li ? (getComputedStyle(li).visibility === 'hidden' ? 'HIDDEN:' + li.textContent : 'ok') : 'outside'; })()`)); }
const focusHidden = focused.filter((f) => f.startsWith('HIDDEN'));
if (focusHidden.length) failures++;
console.log(`${focusHidden.length ? 'FAIL' : 'PASS'}  keyboard never focuses a hidden link (${focused.filter((f) => f === 'ok').length} visible links reached)`);
for (const w of [1024, 1100, 1280]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 200, deviceScaleFactor: 1, mobile: false }); await sleep(400);
  const s = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 30, width: w, height: 150, scale: 1 } });
  fs.writeFileSync(path.join(SHOTS, `header-${w}.png`), Buffer.from(s.data, 'base64'));
}
console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILURES`);
finish([], !failures);
