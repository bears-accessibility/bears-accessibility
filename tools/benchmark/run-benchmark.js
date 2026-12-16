// Automated performance benchmark of the BEARS 1.0.2 rule check.
// Requires the instrumented "BEARS 1.0.2 – BENCHMARK BUILD" plugin to be active.
// Nothing is saved: test content is created in unsaved new posts and discarded.

import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';

const cfg = JSON.parse(fs.readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
const BASE = cfg.url.replace(/\/+$/, '');
const OUT = new URL('./results/', import.meta.url);
fs.mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ------------------------------------------------------------------ statistics
const pct = (arr, p) => {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
};
const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const f = (x) => (Number.isFinite(x) ? x.toFixed(2) : '');

// ------------------------------------------------------------------ in-page helpers
async function waitForEditor(page) {
  await page.waitForFunction(
    () => window.wp && wp.data && wp.blocks && wp.data.select('core/block-editor'),
    null, { timeout: 60000 });
  // Close the welcome guide and any start-up modal.
  await page.evaluate(() => {
    try { wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false); } catch (e) {}
    try { wp.data.dispatch('core/preferences').set('core', 'enableChoosePatternModal', false); } catch (e) {}
    // Never autosave the test content.
    try { wp.data.dispatch('core/editor').lockPostAutosaving('bears-benchmark'); } catch (e) {}
  });
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForFunction(() => {
    const ifr = document.querySelector('iframe[name="editor-canvas"]');
    return ifr && ifr.contentDocument && ifr.contentDocument.querySelector('.is-root-container');
  }, null, { timeout: 60000 });
}

async function insertTestContent(page, size) {
  return page.evaluate((size) => {
    const { createBlock } = wp.blocks;
    const IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#4a7"/></svg>');
    const longHeading = 'This heading is intentionally far too long to be a useful heading, so the heading length rule of BEARS reports it as an issue';
    // One unit of ten blocks; every unit triggers each of the ten rules once.
    const unit = (k) => [
      createBlock('core/heading', { level: 2, content: `Section ${k}` }),
      createBlock('core/paragraph', { content: `Plain paragraph ${k}. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore.` }),
      createBlock('core/paragraph', { content: 'Small low-contrast text.', style: { color: { text: '#aaaaaa', background: '#bbbbbb' }, typography: { fontSize: '11px' } } }),
      createBlock('core/heading', { level: 4, content: `Skipped heading level ${k}` }),
      createBlock('core/image', { url: IMG, alt: '' }),
      createBlock('core/table', { body: [
        { cells: [{ content: 'Name', tag: 'td' }, { content: 'Value', tag: 'td' }] },
        { cells: [{ content: 'A', tag: 'td' }, { content: '1', tag: 'td' }] },
      ] }),
      createBlock('core/heading', { level: 1, content: `Top-level heading ${k}` }),
      createBlock('core/heading', { level: 3, content: longHeading }),
      createBlock('core/paragraph', { content: 'Large low-contrast text.', style: { color: { text: '#999999', background: '#aaaaaa' }, typography: { fontSize: '32px' } } }),
      createBlock('core/image', { url: IMG, alt: 'A green rectangle used as a placeholder image in the benchmark content; the description is intentionally longer than the limit.' }),
    ];
    const blocks = [];
    for (let k = 0; k < Math.ceil(size / 10); k++) blocks.push(...unit(k));
    blocks.length = size;
    wp.data.dispatch('core/block-editor').resetBlocks(blocks);
    return blocks[1].clientId; // the plain paragraph used to trigger re-checks
  }, size);
}

async function openBears(page) {
  await page.evaluate(() => { window.__bearsBench = []; });
  const opened = await page.evaluate(() => {
    try { wp.data.dispatch('core/edit-post').openGeneralSidebar('bears-accessibility/bears-accessibility'); return true; }
    catch (e) { return false; }
  });
  if (!opened) await page.getByRole('button', { name: /BEARS/ }).first().click();
  await page.waitForFunction(() => (window.__bearsBench || []).length > 0, null, { timeout: 60000 })
    .catch(() => { throw new Error('BEARS did not run. Is the BENCHMARK BUILD active (and the normal BEARS plugin deactivated)?'); });
}

// Waits until the rule check has run at least once after `before` and then stays quiet.
const WAIT_QUIET = `
  (before) => new Promise((resolve) => {
    let last = window.__bearsBench.length, quiet = 0;
    const iv = setInterval(() => {
      const n = window.__bearsBench.length;
      if (n > before && n === last) { quiet += 20; if (quiet >= 200) { clearInterval(iv); resolve(); } }
      else { quiet = 0; last = n; }
    }, 20);
    setTimeout(() => { clearInterval(iv); resolve(); }, 10000);
  })`;

async function trigger(page, clientId, k) {
  return page.evaluate(async ({ clientId, k, WAIT_QUIET }) => {
    const waitQuiet = eval(WAIT_QUIET);
    const before = window.__bearsBench.length;
    const t0 = performance.now();
    wp.data.dispatch('core/block-editor').updateBlockAttributes(clientId, { content: `Plain paragraph edited by the benchmark (${k}).` });
    await waitQuiet(before);
    const entries = window.__bearsBench.slice(before);
    const lastCheck = entries[entries.length - 1];
    return { entries, latency: lastCheck ? lastCheck.at - t0 : null };
  }, { clientId, k, WAIT_QUIET });
}

async function repairs(page, max) {
  return page.evaluate(async ({ max, WAIT_QUIET }) => {
    const waitQuiet = eval(WAIT_QUIET);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const panel = document.querySelector('.interface-complementary-area') || document.body;
    const isDisabled = (b) => !b || b.disabled || b.getAttribute('aria-disabled') === 'true';
    const out = [];
    let guard = 0;
    while (out.length < max && guard++ < max * 10) {
      const btn = panel.querySelector('.btn-apply');
      const lastEntry = window.__bearsBench[window.__bearsBench.length - 1];
      if (!lastEntry || lastEntry.issues === 0) break;
      if (btn && !isDisabled(btn)) {
        const issuesBefore = lastEntry.issues;
        const before = window.__bearsBench.length;
        const t0 = performance.now();
        btn.click();
        await waitQuiet(before);
        const entries = window.__bearsBench.slice(before);
        const last = entries[entries.length - 1];
        if (last && last.issues < issuesBefore) {
          out.push({ latency: last.at - t0, issuesBefore, issuesAfter: last.issues, checks: entries.length,
                     checkMs: entries.map((e) => e.ms) });
          continue;
        }
      }
      // Issue needs user input (e.g. alt text, colour) or was not repaired: move to the next one.
      const buttons = panel.querySelectorAll('section button');
      const next = buttons[buttons.length - 1];
      if (isDisabled(next)) break;
      next.click();
      await sleep(100);
    }
    return out;
  }, { max, WAIT_QUIET });
}

// ------------------------------------------------------------------ main
const browser = await chromium.launch({
  headless: cfg.headless !== false,
  ...(cfg.chromePath ? { executablePath: cfg.chromePath } : {}),
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
let page = await context.newPage();

log('Logging in to', BASE);
await page.goto(`${BASE}/wp-login.php`);
await page.fill('#user_login', cfg.user);
await page.fill('#user_pass', cfg.password);
await Promise.all([page.waitForURL(/wp-admin/, { timeout: 60000 }), page.click('#wp-submit')])
  .catch(() => { throw new Error('Login failed: check url, user and password in config.json'); });

// Environment information
await page.goto(`${BASE}/wp-admin/plugins.php`);
const activePlugins = await page.$$eval('tr.active .plugin-title strong', (els) => els.map((e) => e.textContent.trim()));
const wpVersion = await page.evaluate(() => (document.querySelector('#footer-upgrade')?.textContent || '').trim());
if (!activePlugins.some((p) => /BENCHMARK BUILD/.test(p))) {
  throw new Error('The "BEARS 1.0.2 – BENCHMARK BUILD" plugin is not active.');
}
if (activePlugins.some((p) => /BEARS/.test(p) && !/BENCHMARK BUILD/.test(p))) {
  throw new Error('The normal BEARS plugin is also active. Deactivate it during the benchmark.');
}
const env = [
  `Date: ${new Date().toISOString()}`,
  `OS: ${os.type()} ${os.release()} (${os.platform()} ${os.arch()})`,
  `CPU: ${os.cpus()[0]?.model} (${os.cpus().length} logical cores)`,
  `Memory: ${(os.totalmem() / 2 ** 30).toFixed(1)} GB`,
  `Node.js: ${process.version}`,
  `Browser: Chromium ${browser.version()} (${cfg.headless !== false ? 'headless' : 'headed'})`,
  `WordPress: ${wpVersion}`,
  `Active plugins: ${activePlugins.join('; ')}`,
  `Sizes: ${cfg.sizes.join(', ')} blocks; ${cfg.warmupTriggers} warm-up + ${cfg.triggersPerSize} measured re-checks per size`,
].join('\n');
fs.writeFileSync(new URL('environment.txt', OUT), env + '\n');
log('\n' + env);

const rows = ['size,phase,index,check_no,check_ms,blocks,issues,latency_ms'];
const repairRows = ['size,index,issues_before,issues_after,checks,check_ms_total,latency_ms'];
const summary = ['blocks,issues,checks,check_median_ms,check_p95_ms,check_max_ms,latency_median_ms,latency_p95_ms,repairs,repair_latency_median_ms,repair_latency_p95_ms'];

for (const size of cfg.sizes) {
  log(`--- ${size} blocks`);
  await page.close();
  page = await context.newPage();
  await page.goto(`${BASE}/wp-admin/post-new.php`);
  await waitForEditor(page);
  const triggerId = await insertTestContent(page, size);
  await page.waitForFunction((n) => {
    const doc = document.querySelector('iframe[name="editor-canvas"]').contentDocument;
    return doc.querySelectorAll('.is-root-container > [data-block]').length >= n;
  }, size, { timeout: 120000 });
  await page.waitForTimeout(1000);
  await openBears(page);
  await page.waitForTimeout(1000);
  const first = await page.evaluate(() => window.__bearsBench[window.__bearsBench.length - 1]);
  log(`initial check: ${first.blocks} blocks, ${first.issues} issues, ${first.ms.toFixed(1)} ms`);

  const checkMs = [], latencies = [];
  const total = cfg.warmupTriggers + cfg.triggersPerSize;
  for (let k = 0; k < total; k++) {
    const phase = k < cfg.warmupTriggers ? 'warmup' : 'measure';
    const { entries, latency } = await trigger(page, triggerId, k);
    entries.forEach((e, i) => rows.push([size, phase, k, i, f(e.ms), e.blocks, e.issues, i === entries.length - 1 ? f(latency) : ''].join(',')));
    if (phase === 'measure') { entries.forEach((e) => checkMs.push(e.ms)); if (latency != null) latencies.push(latency); }
  }

  let rep = [];
  if (cfg.measureRepairs) {
    rep = await repairs(page, cfg.maxRepairsPerSize);
    rep.forEach((r, i) => repairRows.push([size, i, r.issuesBefore, r.issuesAfter, r.checks, f(r.checkMs.reduce((a, b) => a + b, 0)), f(r.latency)].join(',')));
  }
  const repLat = rep.map((r) => r.latency);
  summary.push([first.blocks, first.issues, checkMs.length, f(pct(checkMs, 50)), f(pct(checkMs, 95)), f(Math.max(...checkMs)),
    f(pct(latencies, 50)), f(pct(latencies, 95)), rep.length, f(pct(repLat, 50)), f(pct(repLat, 95))].join(','));
  log(`check median ${f(pct(checkMs, 50))} ms, p95 ${f(pct(checkMs, 95))} ms; edit-to-result median ${f(pct(latencies, 50))} ms; repairs: ${rep.length}`);
}

fs.writeFileSync(new URL('checks.csv', OUT), rows.join('\n') + '\n');
fs.writeFileSync(new URL('repairs.csv', OUT), repairRows.join('\n') + '\n');
fs.writeFileSync(new URL('summary.csv', OUT), summary.join('\n') + '\n');
await browser.close();
log('Done. Results are in the "results" folder (summary.csv, checks.csv, repairs.csv, environment.txt).');
