#!/usr/bin/env node
// Lean, zero-redundancy core QA runner for /atelier sites.
// Runs 4 comprehensive non-overlapping gates:
//   1. design-lint.mjs  (static HTML/CSS/JS anti-slop, a11y, register, SEO meta, DESIGN.md headers, no CDN)
//   2. contrast.mjs     (oklch gamut + semantic var() WCAG contrast)
//   3. renderedAudit    (Playwright: layout-check + axe-core WCAG contrast/ARIA + assets/fonts/payload <= 650 KB + interactive dialog/tab/counter-0 + look PNGs)
//   4. lcp.mjs          (throttled mobile LCP < 2.5 s; warns > 2.0 s)
//
// Uses an ephemeral free port by default (no port collisions).
// Usage: node scripts/core-qa.mjs --dir SITE [--port 0] [--fast]
import { qa } from './lib/limits.mjs';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { launch, load } from './lib/pw.mjs';

const execFileAsync = promisify(execFile);
const selfPath = realpathSync(fileURLToPath(import.meta.url));
const scriptsDir = dirname(selfPath);

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i > -1 && argv[i + 1] ? argv[i + 1] : d; };
const siteDir = resolve(arg('--dir', argv.find((a) => !a.startsWith('--')) || '.'));
const outDir = resolve(arg('--out', join(siteDir, '.qa', 'qa-latest')));
const requestedPort = Number(arg('--port', '0'));
const externalUrl = arg('--url', '');
const fastOnly = argv.includes('--fast');
const skipLook = argv.includes('--skip-look');
const isDraft = argv.includes('--draft');

const preview=argv.includes('--preview');
if (!preview && !existsSync(join(siteDir, 'index.html'))) {
  console.error(`no index.html in ${siteDir}`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const checks = [];
const rec = (name, status, detail = '') => checks.push({ name, status, detail: String(detail || '') });

function runJson(cmd, args) {
  try {
    const stdout = execFileSync(cmd, args, { encoding: 'utf8' });
    return { ok: true, data: JSON.parse(stdout) };
  } catch (e) {
    const out = String(e.stdout || '');
    let data = null;
    try { data = JSON.parse(out); } catch { /* ignore */ }
    return { ok: false, data, stderr: String(e.stderr || e.message) };
  }
}

function startServer(dir, port) {
  return new Promise((resolveStart, rejectStart) => {
    const srv = spawn('python3', [join(scriptsDir, 'serve.py'), dir, String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; srv.kill('SIGTERM'); rejectStart(new Error(`serve.py timed out: ${err || out}`)); }
    }, 8000);
    srv.stdout.on('data', (d) => {
      out += d.toString();
      const m = out.match(/READY\s+(\d+)/);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolveStart({ srv, port: Number(m[1]) });
      }
    });
    srv.stderr.on('data', (d) => { err += d.toString(); });
    srv.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        rejectStart(new Error(`serve.py exited (${code}): ${err.trim()}`));
      }
    });
  });
}

let lintFails=[], lintWarns=[];
const contrastFails = [];
if (preview) {
  rec('designLint','SKIP','framework preview, static source unavailable');
  rec('contrastGamut','SKIP','static tokens unavailable, rendered axe contrast still runs');
} else {
  // 1. Static anti-slop, SEO meta, DESIGN.md headers & a11y lint
  const lintArgs = [join(scriptsDir, 'design-lint.mjs'), '--dir', siteDir, '--json'];
  if (isDraft) lintArgs.push('--draft');
  const lint = runJson('node', lintArgs);
  lintFails = lint.data?.fails || (lint.ok ? [] : [lint.stderr || 'design-lint failed']);
  lintWarns = lint.data?.warns || [];
  rec('designLint', lint.ok && lintFails.length === 0 ? 'PASS' : 'FAIL', `${lintFails.length} fail, ${lintWarns.length} warn`);

  // 2. oklch gamut + semantic CSS token WCAG contrast
  const cssDir = join(siteDir, 'css');
  const cssFiles = existsSync(cssDir) ? readdirSync(cssDir,{recursive:true}).filter((f) => f.endsWith('.css')).sort() : [];
  const cssPath = cssFiles.includes('site.css') ? join(cssDir, 'site.css') : (cssFiles[0] ? join(cssDir, cssFiles[0]) : '');
  if (!cssPath) {
    contrastFails.push('No CSS file found in css/');
    rec('contrastGamut', 'FAIL', 'no CSS file found in css/');
  } else {
    const col = runJson('node', [join(scriptsDir, 'contrast.mjs'), ...cssFiles.flatMap(f=>['--css',join(cssDir,f)]), '--json']);
    contrastFails.push(...(col.data?.missing || []));
    const outGamut = col.data?.outOfGamut || [];
    const coreFails = col.data?.coreFails || [];
    if (outGamut.length) contrastFails.push(`out of sRGB gamut: ${outGamut.join(', ')}`);
    for (const cf of coreFails) contrastFails.push(`contrast: ${cf}`);
    rec(
      'contrastGamut',
      col.ok && contrastFails.length === 0 ? 'PASS' : 'FAIL',
      contrastFails.length ? contrastFails.join(' | ') : `${col.data?.tokens?.length || 0} tokens in gamut, ${col.data?.pairs?.length || 0} pairs evaluated`,
    );
  }
}

// Rendered axe-core + assets + fonts + transfer payload + interactive check
async function runRenderedAudit(url) {
  const axe = load('axe-core');
  const b = await launch();
  const auditFails = [];
  const auditWarns = [];
  let transferKB = 0;
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    const resSizes = new Map();
    const failedReqs = [];
    p.on('response', async (res) => {
      const u = res.url();
      if (new URL(u).origin !== new URL(url).origin) return;
      if (res.status() >= 400) failedReqs.push(`${res.status()} ${u.replace(url, '/')}`);
      try {
        const buf = await res.body();
        resSizes.set(u, buf.length);
      } catch { /* ignore */ }
    });
    await p.goto(url, { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);

    // Total initial payload budget (<= 650 KB)
    const totalBytes = [...resSizes.values()].reduce((a, c) => a + c, 0);
    transferKB = Math.round(totalBytes / 1024);
    if (failedReqs.length) auditFails.push(`HTTP errors: ${failedReqs.slice(0, 5).join(', ')}`);
    if (transferKB > qa.payload) auditWarns.push(`initial payload ${transferKB} KB exceeds ${qa.payload} KiB target`);

    // Check broken images, broken #anchors, font loading, initial counters === 0
    const domCheck = await p.evaluate(async () => {
      await document.fonts.ready;
      const fontsLoaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
      const fontsFailed = [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family);
      const brokenImgs = [...document.querySelectorAll('img')]
        .filter((im) => {
          const cs = getComputedStyle(im);
          return cs.display !== 'none' && im.complete && im.naturalWidth === 0;
        })
        .map((im) => im.getAttribute('src') || '(no src)');
      const brokenAnchors = [...document.querySelectorAll('a[href^="#"]')]
        .map((a) => a.getAttribute('href'))
        .filter((h) => h && h.length > 1 && !document.getElementById(h.slice(1)));
      const nonZeroCounters = [...document.querySelectorAll('[data-count], .cart-count, .order-count, [data-selected-count]')]
        .filter((el) => {
          const n = parseInt((el.textContent || '').replace(/[^\d-]/g, ''), 10);
          return Number.isFinite(n) && n > 0;
        })
        .map((el) => el.textContent.trim());
      return {
        fontsLoaded: [...new Set(fontsLoaded)],
        fontsFailed: [...new Set(fontsFailed)],
        brokenImgs,
        brokenAnchors: [...new Set(brokenAnchors)],
        nonZeroCounters,
      };
    });
    if (domCheck.fontsFailed.length) auditFails.push(`fonts failed to load: ${domCheck.fontsFailed.join(', ')}`);
    if (domCheck.brokenImgs.length) auditFails.push(`broken <img> (naturalWidth=0): ${domCheck.brokenImgs.slice(0, 5).join(', ')}`);
    if (domCheck.brokenAnchors.length) auditFails.push(`broken internal anchors: ${domCheck.brokenAnchors.slice(0, 5).join(', ')}`);
    if (!preview && domCheck.nonZeroCounters.length) auditFails.push(`selection counter not 0 on load: ${domCheck.nonZeroCounters.join(', ')}`);

    if (!preview) {
      // Interactive check: tabs switch panels, dialog opens and closes cleanly
      const tabCount = await p.locator('[role="tab"]').count();
      if (tabCount >= 2) {
        const secondTab = p.locator('[role="tab"]').nth(1);
        await secondTab.click();
        const sel = await secondTab.getAttribute('aria-selected');
        if (sel !== 'true') auditFails.push('interactive [role="tab"] click did not set aria-selected="true"');
        await p.locator('[role="tab"]').first().click();
      }
      const dlgOpener = p.locator('[data-open-dialog]').first();
      if (await dlgOpener.count() > 0) {
        await dlgOpener.click();
        await p.waitForTimeout(150);
        const isOpen = await p.evaluate(() => !!document.querySelector('dialog[open]'));
        if (!isOpen) {
          auditFails.push('[data-open-dialog] button did not open a <dialog>');
        } else {
          await p.keyboard.press('Escape');
          await p.waitForTimeout(120);
          const stillOpen = await p.evaluate(() => !!document.querySelector('dialog[open]'));
          if (stillOpen) auditWarns.push('<dialog> did not close on Escape');
        }
      }
    }
    // Run axe-core (WCAG 2.1 AA including rendered color-contrast, ARIA, headings, landmarks)
    await p.addScriptTag({ content: axe.source });
    const axeRes = await p.evaluate(async () => {
      return await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
      });
    });
    for (const v of axeRes.violations || []) {
      const sample = v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join('; ');
      const msg = `axe [${v.impact || 'moderate'}] ${v.id} (${v.nodes.length}): ${v.help} — ${sample}`;
      if (v.impact === 'critical' || v.impact === 'serious') auditFails.push(msg);
      else auditWarns.push(msg);
    }

    await ctx.close();
  } finally {
    await b.close();
  }
  return { auditFails, auditWarns, transferKB };
}

let layoutFails = [];
let layoutWarns = [];
let auditFails = [];
let auditWarns = [];

if (fastOnly) {
  rec('lookViewports', 'SKIP', 'skipped under --fast');
  rec('layoutCheck', 'SKIP', 'skipped under --fast');
  rec('axeAndAssets', 'SKIP', 'skipped under --fast');
  rec('phoneLcp', 'SKIP', 'skipped under --fast');
} else {
  const ownedSrv = externalUrl ? null : await startServer(siteDir, requestedPort);
  const baseUrl = externalUrl || `http://127.0.0.1:${ownedSrv.port}/`;
  try {
    // 3. Rendered Playwright layout + axe/assets/interactive (+ optional look PNGs when run standalone)
    const lookDir = join(outDir, 'look');
    const lookP = skipLook
      ? Promise.resolve({ skipped: true })
      : execFileAsync('node', [
          join(scriptsDir, 'look.mjs'), baseUrl, lookDir,
          'd:1440x900:full', 'dhero:1440x900:0', 'm:390x844:full:m', 'mhero:390x844:0:m',
        ], { encoding: 'utf8' }).then(
          ({ stdout }) => ({ ok: true, out: stdout }),
          (e) => ({ ok: false, out: `${e.stdout || ''}\n${e.stderr || e.message}` }),
        );
    const lcP = execFileAsync('node', [join(scriptsDir, 'layout-check.mjs'), baseUrl, '--json'], { encoding: 'utf8', maxBuffer: 16 << 20 }).then(
      ({ stdout }) => ({ ok: true, data: JSON.parse(stdout) }),
      (e) => {
        let data = null;
        try { data = JSON.parse(String(e.stdout || '')); } catch { /* ignore */ }
        return { ok: false, data, stderr: String(e.stderr || e.message) };
      },
    );
    const axeP = runRenderedAudit(baseUrl);

    const [lookRes, lc, axeRes] = await Promise.all([lookP, lcP, axeP]);
    if (lookRes.skipped) {
      rec('lookViewports', 'SKIP', 'delegated to Gate 4 live evidence capture (--skip-look)');
    } else {
      const lines = lookRes.out.trim().split('\n').filter(Boolean);
      const badLook = lines.filter((l) => !/overflow=0px/.test(l) || /errors:/.test(l));
      rec('lookViewports', lookRes.ok && badLook.length === 0 && lines.length === 4 ? 'PASS' : 'FAIL', badLook.length ? badLook.join(' | ') : '1440 & 390: 0 overflow, 0 errors');
    }

    layoutFails = lc.data?.fails || (lc.data ? [] : [{ check: 'run', size: '', msg: lc.stderr || 'layout-check failed' }]);
    layoutWarns = lc.data?.warns || [];
    rec('layoutCheck', layoutFails.length === 0 ? 'PASS' : 'FAIL', `${layoutFails.length} fail, ${layoutWarns.length} warn`);

    auditFails = axeRes.auditFails;
    auditWarns = axeRes.auditWarns;
    rec('axeAndAssets', auditFails.length === 0 ? 'PASS' : 'FAIL', `${auditFails.length} fail, ${auditWarns.length} warn, initial payload ${axeRes.transferKB} KB`);

    // 4. Throttled mobile LCP (< 2500 ms FAIL gate; warns > 2000 ms)
    let lcpOut = '';
    try { lcpOut = execFileSync('node', [join(scriptsDir, 'lcp.mjs'), baseUrl, '--runs', '3'], { encoding: 'utf8' }).trim(); }
    catch (e) { lcpOut = String(e.stderr || e.message).trim(); }
    const m = lcpOut.match(/LCP\s+(\d+)\s*ms/);
    const lcpMs = m ? Number(m[1]) : 9999;
    rec('phoneLcp', lcpMs < qa.lcp ? 'PASS' : 'FAIL', `${lcpOut}${lcpMs >= qa.target && lcpMs < qa.lcp ? ' (above 2000 ms studio target)' : ''}`);
  } finally {
    if (ownedSrv) ownedSrv.srv.kill('SIGTERM');
  }
}

const passed = checks.filter((c) => c.status === 'PASS').length;
const failed = checks.filter((c) => c.status === 'FAIL').length;
const skipped = checks.filter((c) => c.status === 'SKIP').length;
const fmtL = (x) => `  - ${x.check} [${x.size}] ${x.msg}`;
const out = [
  `Atelier Core QA (${siteDir}): ${passed} PASS, ${failed} FAIL${skipped ? `, ${skipped} SKIP` : ''}`,
  '',
  ...checks.map((c) => `[${c.status}] ${c.name} — ${c.detail}`),
  ...(lintFails.length ? ['', 'Design lint fails:', ...lintFails.map((f) => `  - ${f}`)] : []),
  ...(lintWarns.length ? ['', 'Design lint warns:', ...lintWarns.map((w) => `  - ${w}`)] : []),
  ...(contrastFails.length ? ['', 'Contrast/gamut fails:', ...contrastFails.map((f) => `  - ${f}`)] : []),
  ...(auditFails.length ? ['', 'Axe / asset / interactive fails:', ...auditFails.map((f) => `  - ${f}`)] : []),
  ...(auditWarns.length ? ['', 'Axe / asset / interactive warns:', ...auditWarns.map((w) => `  - ${w}`)] : []),
  ...(layoutFails.length ? ['', 'Layout fails:', ...layoutFails.map(fmtL)] : []),
  ...(layoutWarns.length ? ['', 'Layout warns:', ...layoutWarns.map(fmtL)] : []),
];
writeFileSync(join(outDir, 'core-qa.txt'), out.join('\n') + '\n');
console.log(out.join('\n'));
process.exit(failed ? 1 : 0);
