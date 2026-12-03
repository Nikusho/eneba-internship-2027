// Runs the browser suites one after another (docs/TESTING.md § Browser tests).
//   npm run test:browser                  all suites
//   npm run test:browser -- checkout logout   only these
// Needs the app running at BROWSER_BASE_URL (default: APP_URL from .env) on the development database, and a
// Chromium-based browser (BROWSER_PATH, else auto-detected). Exits 1 when any suite fails.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, baseUrl, checkTarget } from './support/browser.mjs';

/** In order: quick page checks first, then the suites that sign in and buy. */
const SUITES = [
    'favicon', 'covers-browser', 'home-banners', 'header', 'card-actions', 'product-page', 'details', 'facet', 'discount', 'seller',
    'wishlist', 'account-cart', 'checkout', 'buynow', 'order-keys', 'order-keys:secure', 'logout', 'csp',
];

const requested = process.argv.slice(2);
const unknown = requested.filter((n) => !SUITES.includes(n) && !SUITES.includes(n.replace(/:secure$/, '')));
if (unknown.length) {
    console.error(`Unknown suite(s): ${unknown.join(', ')}. Available: ${SUITES.join(', ')}`);
    process.exit(2);
}
const selected = requested.length ? SUITES.filter((s) => requested.includes(s) || requested.includes(s.split(':')[0])) : SUITES;

// Safety first, before any request: writing suites never run against a non-local address (production).
const refused = selected.map((s) => [s, checkTarget(s.split(':')[0])]).filter(([, reason]) => reason);
if (refused.length) {
    console.error(`Refused, nothing was run against ${baseUrl()}:`);
    for (const [suite, reason] of refused) console.error(`  ${suite}: ${reason}`);
    console.error('Run against a local copy of the app (docs/TESTING.md § Browser tests).');
    process.exit(2);
}

// The app must be reachable before anything starts.
try {
    const res = await fetch(`${baseUrl()}/up`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
} catch (error) {
    console.error(`The app isn't reachable at ${baseUrl()} (${error.message}). Start it, or set BROWSER_BASE_URL.`);
    process.exit(2);
}

const summary = [];
for (const suite of selected) {
    const [name, mode] = suite.split(':');
    // Checked right before the suite: the dev server may have been started or stopped meanwhile.
    if (name === 'csp' && fs.existsSync(path.join(ROOT, 'public', 'hot'))) {
        console.log(`\n=== ${suite}: SKIPPED (the Vite dev server is running; the CSP applies to the built app. Stop it and run "npm run build" first)`);
        summary.push({ suite, status: 'skipped' });
        continue;
    }
    console.log(`\n=== ${suite}`);
    const started = Date.now();
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests', 'Browser', `${name}.test.mjs`)], {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
        encoding: 'utf8',
        env: { ...process.env, ...(mode === 'secure' ? { BROWSER_SECURE: '1' } : {}) },
        timeout: 15 * 60 * 1000,
    });
    const out = `${run.stdout ?? ''}${run.stderr ?? ''}`;
    process.stdout.write(out.split('\n').filter((l) => /^(PASS|FAIL)|passed|ALL PASSED|Error/.test(l)).join('\n') + '\n');
    const passed = run.status === 0;
    const counts = out.match(/(\d+)\/(\d+) passed/);
    summary.push({ suite, status: passed ? 'passed' : 'FAILED', checks: counts ? `${counts[1]}/${counts[2]}` : '', seconds: Math.round((Date.now() - started) / 1000) });
}

console.log('\nSummary');
for (const s of summary) console.log(`  ${s.status.padEnd(7)} ${s.suite.padEnd(18)} ${s.checks ?? ''}${s.seconds !== undefined ? `  (${s.seconds}s)` : ''}`);
const failed = summary.filter((s) => s.status === 'FAILED');
console.log(failed.length ? `\n${failed.length} suite(s) failed.` : '\nAll selected suites passed.');
process.exit(failed.length ? 1 : 0);
