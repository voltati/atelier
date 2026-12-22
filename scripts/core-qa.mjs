#!/usr/bin/env node
// Lean, zero-redundancy core QA runner for /atelier sites.
// Runs 4 comprehensive non-overlapping gates:
//   1. design-lint.mjs  (static HTML/CSS/JS anti-slop, a11y, register, SEO meta, DESIGN.md headers, no CDN)
//   2. contrast.mjs     (oklch gamut + semantic var() WCAG contrast)
//   3. renderedAudit    (Playwright: layout-check + axe-core WCAG contrast/ARIA + assets/fonts/payload <= 650 KB + interactive dialog/tab/counter-0 + look PNGs)
//   4. lcp.mjs          (throttled mobile LCP < 2.5 s; warns > 2.0 s)
//
// Uses an ephemeral free port by default (no port collisions).
// Usage: node scripts/core-qa.mjs --dir SITE [--port 0] [--fast | --draft --proof]
import { qa } from './lib/limits.mjs';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { launch, load } from './lib/pw.mjs';
import { proof } from './proof.mjs';

const execFileAsync = promisify(execFile);
const selfPath = realpathSync(fileURLToPath(import.meta.url));
const scriptsDir = dirname(selfPath);

import {styles} from './lib/source.mjs';
import {safeControl,visit} from './lib/safe-action.mjs';
import {validateOptions} from './lib/options.mjs';
import {localPreview} from './lib/preview.mjs';
const argv = process.argv.slice(2);
const parsed = validateOptions(argv,['--dir','--out','--port','--url','--against'],['--fast','--draft','--preview','--skip-look','--proof']);
const siteDir = resolve(parsed.values['--dir'] || parsed.positionals[0] || '.');
const outDir = resolve(parsed.values['--out'] || join(siteDir, '.qa', 'qa-latest'));
const requestedPort = Number(parsed.values['--port'] || '0');
const externalUrl = parsed.values['--url'] ? localPreview(parsed.values['--url']).href : '';
const fastOnly = parsed.flags.has('--fast');
const skipLook = parsed.flags.has('--skip-look');
const withProof = parsed.flags.has('--proof');
const isDraft = parsed.flags.has('--draft');
const preview = parsed.flags.has('--preview');
if (fastOnly && preview) throw Error('--fast --preview would run zero checks');
if (withProof && (!isDraft || fastOnly || skipLook)) throw Error('Use --proof with --draft and without --fast or --skip-look');
if (parsed.values['--against'] && !withProof) throw Error('Use --against with --draft --proof');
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
  const cssFiles = styles(siteDir);
  const cssPath = cssFiles[0];
  if (!cssPath) {
    contrastFails.push('No CSS file found in css/');
    rec('contrastGamut', 'FAIL', 'no CSS file found in css/');
  } else {
    const col = runJson('node', [join(scriptsDir, 'contrast.mjs'), '--require-root',...cssFiles.flatMap(f=>['--css',f]), '--json']);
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
async function runRenderedAudit(browser,url,mobile=false) {
  const axe = load('axe-core');
  const auditFails = [];
  const auditWarns = [];
  let transferKB = 0;
  const traffic={encoded:0,decoded:0,cached:0,thirdParty:0};
  const ctx = await browser.newContext({ serviceWorkers:'block', isMobile:mobile, hasTouch:mobile, viewport: mobile ? {width:390,height:844} : { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const p = await ctx.newPage();
    const failedReqs = [];
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    const origin=new URL(url).origin;
    const external=new Set(), cached=new Set();
    cdp.on('Network.responseReceived',({requestId,response})=>{
      if (/^https?:/.test(response.url) && new URL(response.url).origin!==origin) external.add(requestId);
      if (response.fromDiskCache || response.fromPrefetchCache) cached.add(requestId);
    });
    cdp.on('Network.requestServedFromCache',({requestId})=>cached.add(requestId));
    cdp.on('Network.dataReceived',({dataLength})=>{ traffic.decoded+=dataLength; });
    cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
      traffic.encoded+=encodedDataLength;
      if(external.has(requestId)) traffic.thirdParty+=encodedDataLength;
    });
    p.on('response', res => {
      if (res.status() >= 400) failedReqs.push(res.status()+' '+res.url());
    });
    await visit(p,url, { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);
    await cdp.detach(); // Freeze initial traffic before running axe and widgets.
    traffic.cached=cached.size;
    transferKB = Math.round(traffic.encoded / 1024);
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
        .filter((h) => h && h.length > 1 && !/^#top$/i.test(h) && !document.getElementById(window.__qaFragment(h)));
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

    // Run axe-core (WCAG 2.1 AA including rendered color-contrast, ARIA, headings, landmarks)
    await p.addScriptTag({ content: axe.source });
    async function scanAccessibility(state) {
    const axeRes = await p.evaluate(async () => {
      return await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      });
    });
    for (const v of axeRes.violations || []) {
      const sample = v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join('; ');
      const msg = `${state} axe [${v.impact || 'moderate'}] ${v.id} (${v.nodes.length}): ${v.help} — ${sample}`;
      if (v.impact === 'critical' || v.impact === 'serious') auditFails.push(msg);
      else auditWarns.push(msg);
    }

    if (axeRes.incomplete.length) auditWarns.push(state+' axe incomplete: '+axeRes.incomplete.map(item=>item.id).join(', '));
    }
    await scanAccessibility('Initial');
    if (!preview) {
      for (const list of await p.locator('[role=tablist]:visible').all()) {
        try {
          const current = list.locator('[role=tab][aria-selected=true]');
          const currentCount = await current.count();
          if (currentCount !== 1) {
            auditFails.push(`Tablist must have exactly 1 selected tab (found ${currentCount})`);
            continue;
          }
          const other = list.locator('[role=tab]:visible:not([aria-selected=true])').first();
          if (!await other.count()) continue;
          const original = await safeControl(current);
          const next = await safeControl(other);
          for (const tab of [next,original]) {
            await (await safeControl(tab)).click({timeout:2500});
            if (!await tab.evaluate((el,previous)=>{
              const panel=document.getElementById(el.getAttribute('aria-controls'));
              const prior=document.getElementById(previous.getAttribute('aria-controls'));
              return prior && prior!==panel && previous.ariaSelected!=='true' &&
                !prior.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
                el.ariaSelected==='true' && panel?.checkVisibility({opacityProperty:true,visibilityProperty:true});
            },tab===next?original:next)) auditFails.push('Tab did not select its associated panel');
            else if (tab===next) await scanAccessibility('Selected tab');
          }
        } catch (err) {
          auditFails.push(`Tablist check failed: ${err.message.split('\n')[0]}`);
        }
      }
      for (const opener of await p.locator('[data-open-dialog]:visible').all()) {
        const selector=await opener.getAttribute('data-open-dialog');
        try {
          const dialog=p.locator(selector).and(p.locator('dialog'));
          if (await dialog.count()!==1 || await dialog.isVisible()) {
            auditFails.push('Missing, ambiguous or already open dialog '+selector);
            continue;
          }
          await (await safeControl(opener)).click({timeout:2500});
          if (!await dialog.isVisible()) auditFails.push('Dialog did not open '+selector);
          else await scanAccessibility('Open '+selector);
          await p.keyboard.press('Escape');
          if (await dialog.isVisible()) auditFails.push('Dialog did not close '+selector);
        } catch (err) {
          auditFails.push(`Dialog opener check failed (${selector}): ${err.message.split('\n')[0]}`);
        }
      }
    }
  } finally {
    await ctx.close();
  }
  return { auditFails, auditWarns, transferKB, traffic };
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
  let browser;
  try {
    // Keep cookies and devices isolated. Share the browser process until LCP.
    browser = await launch();
    // 3. Rendered Playwright layout + axe/assets/interactive (+ optional look PNGs when run standalone)
    const lookDir = join(outDir, 'look');
    const lookP = skipLook
      ? Promise.resolve({ skipped: true })
      : withProof
      ? proof(siteDir,{url:baseUrl,out:join(outDir,'proofs'),browser,against:parsed.values['--against']}).catch(error=>({error}))
      : execFileAsync('node', [
          join(scriptsDir, 'look.mjs'), baseUrl, lookDir,
          'd:1440x900:full', 'dhero:1440x900:0', 'm:390x844:full:m', 'mhero:390x844:0:m',
        ], { encoding: 'utf8' }).then(
          ({ stdout }) => ({ ok: true, out: stdout }),
          (e) => ({ ok: false, out: `${e.stdout || ''}\n${e.stderr || e.message}` }),
        );
    const lcP = execFileAsync('node', [join(scriptsDir, 'layout-check.mjs'), baseUrl, '--json',...(preview?['--preview']:[])], { encoding: 'utf8', maxBuffer: 16 << 20 }).then(
      ({ stdout }) => ({ ok: true, data: JSON.parse(stdout) }),
      (e) => {
        let data = null;
        try { data = JSON.parse(String(e.stdout || '')); } catch { /* ignore */ }
        return { ok: false, data, stderr: String(e.stderr || e.message) };
      },
    );
    const safeRenderedAudit = async (u, mobile = false) => {
      try {
        return await runRenderedAudit(browser, u, mobile);
      } catch (err) {
        return {
          auditFails: [`Rendered audit error: ${err.message.split('\n')[0]}`],
          auditWarns: [],
          transferKB: 0,
          traffic: { encoded: 0, decoded: 0, cached: 0, thirdParty: 0 },
        };
      }
    };
    const axeP = Promise.all([safeRenderedAudit(baseUrl),safeRenderedAudit(baseUrl,true)]).then(([wide,phone])=>({
      transferKB:Math.max(wide.transferKB,phone.transferKB),
      traffic:{desktop:wide.traffic,phone:phone.traffic},
      auditFails:[...wide.auditFails,...phone.auditFails.map(x=>'Phone '+x)],
      auditWarns:[...wide.auditWarns,...phone.auditWarns.map(x=>'Phone '+x)]
    }));

    const [lookRes, lc, axeRes] = await Promise.all([lookP, lcP, axeP]);
    await browser.close();
    browser = null;
    if (lookRes.skipped) {
      rec('lookViewports', 'SKIP', 'separate visual review required (--skip-look)');
    } else if (withProof) {
      if (lookRes.error) rec('visualProof','FAIL',lookRes.error.message);
      else {
        const devices = Object.entries(lookRes.report.views.live);
        const errors = devices.flatMap(([device,v]) => v.errors.map(e=>device+' '+e));
        const notes = [...new Set(devices.flatMap(([,v])=>v.notes))];
        if (lookRes.report.preservation) notes.unshift(lookRes.report.preservation.summary);
        rec('visualProof', errors.length?'FAIL':'PASS', [
          'Captured '+lookRes.dir+' · visual review pending · start with glance.png', ...errors, ...notes
        ].join('\n  '));
      }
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
    rec('axeAndAssets', auditFails.length === 0 ? 'PASS' : 'FAIL', `${auditFails.length} fail, ${auditWarns.length} warn, initial payload ${axeRes.transferKB} KiB, bytes and cache counts ${JSON.stringify(axeRes.traffic)}`);

    // 4. Throttled mobile LCP (< 2500 ms FAIL gate; warns > 2000 ms)
    let lcpOut = '';
    let lcpOk = true;
    try { lcpOut = execFileSync('node', [join(scriptsDir, 'lcp.mjs'), baseUrl, '--runs', isDraft?'1':'3'], { encoding: 'utf8' }).trim(); }
    catch (e) {
      lcpOk = false;
      lcpOut = [String(e.stdout || '').trim(), String(e.stderr || '').trim()].filter(Boolean).join('\n') || String(e.message || '').trim();
    }
    const m = lcpOut.match(/LCP\s+(\d+)\s*ms/);
    const lcpMs = m ? Number(m[1]) : 9999;
    rec('phoneLcp', lcpOk && lcpMs < qa.lcp ? 'PASS' : 'FAIL', `${lcpOut}${lcpOk && lcpMs >= qa.target && lcpMs < qa.lcp ? ' (above 2000 ms studio target)' : ''}`);
  } finally {
    if (ownedSrv) ownedSrv.srv.kill('SIGTERM');
    await browser?.close();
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
