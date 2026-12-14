#!/usr/bin/env node
import { scanImpeccable } from './lib/impeccable.mjs';
import { compareOpening } from './lib/visual-review.mjs';
import { overview, pairedSheet, sequence } from './lib/sequence.mjs';
import { firstScreen } from './lib/first-screen.mjs';
import { workflow } from './lib/version.mjs';
import { exercise } from './lib/interaction.mjs';
import { lostLabel } from './lib/interface-details.mjs';
import { qa } from './lib/limits.mjs';
import { mkdtempSync } from 'node:fs';
import { assertViewport, finishEvidence } from './lib/evidence.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './lib/pw.mjs';

const selfPath = realpathSync(fileURLToPath(import.meta.url));
const scriptsDir = dirname(selfPath);
const root = resolve(scriptsDir, '..');

const args = process.argv.slice(2);
let dir = '', against = '';
const isDraft = args.includes('--draft');
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir' && args[i + 1]) dir = args[++i];
  else if (args[i]==='--against') {
    if (!args[i+1] || args[i+1].startsWith('-')) throw Error('--against needs a numbered critique folder, spec run or evidence directory');
    against=resolve(args[++i]);
  }
  else if (!args[i].startsWith('-') && !dir) dir = args[i];
}
if (!dir) {
  console.error('Usage: node scripts/studio-qa.mjs --dir SITE [--draft] [--build] [--against <folder>] [--require-impeccable]');
  process.exit(2);
}

const build = args.includes('--build');
const siteDir = build ? resolve(dir,'dist') : resolve(dir);
if (build && realpathSync(siteDir) !== siteDir) throw Error('Refusing linked build');
const indexHtml = join(siteDir, 'index.html');
if (!existsSync(indexHtml)) {
  console.error(`Missing ${indexHtml}`);
  process.exit(2);
}

const cssDir = join(siteDir, 'css');
const cssFiles = existsSync(cssDir)
  ? readdirSync(cssDir).filter((f) => f.endsWith('.css')).sort().map((f) => join(cssDir, f))
  : [];

const jury = resolve(dir,'.qa');
mkdirSync(jury,{recursive:true});
if (realpathSync(jury) !== jury) throw Error('Refusing linked evidence directory');
const runDir = mkdtempSync(join(jury,'run-'));
const latest = join(jury, build ? 'build-latest' : 'qa-latest');
const evidenceDir = join(runDir,'evidence');
mkdirSync(evidenceDir);

function startServer(targetDir) {
  return new Promise((res, rej) => {
    const srv = spawn('python3', [join(scriptsDir, 'serve.py'), targetDir, '0'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; srv.kill('SIGTERM'); rej(new Error(`serve.py timeout: ${err || out}`)); }
    }, 8000);
    srv.stdout.on('data', (d) => {
      out += d.toString();
      const m = out.match(/READY\s+(\d+)/);
      if (m && !settled) { settled = true; clearTimeout(timer); res({ srv, port: Number(m[1]) }); }
    });
    srv.stderr.on('data', (d) => { err += d.toString(); });
    srv.on('exit', (code) => {
      if (!settled) { settled = true; clearTimeout(timer); rej(new Error(`serve.py exited ${code}: ${err}`)); }
    });
  });
}

const run = (label, cmd, cmdArgs, extraEnv = {}, runCwd = root) => {
  console.log(`\n==================== ${label} ====================`);
  const res = spawnSync(cmd, cmdArgs, {
    cwd: runCwd,
    encoding: 'utf8',
    maxBuffer: 12 * 1024 * 1024,
    env: { ...process.env, ...extraEnv },
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  return { status: res.status ?? 1, out: (res.stdout || '') + '\n' + (res.stderr || '') };
};

// Gate 3: Clean, general static/CSS craft floor (zero overfit)
function runTasteFloorAudit() {
  console.log('\n==================== GATE 3: TASTE FLOOR AUDIT ====================');
  const html = readFileSync(indexHtml, 'utf8');
  const css = cssFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
  const fails = [];
  const warns = [];

  // 1. AI Hospitality Starter-Pack Palette (pale sage/cream + deep forest green + burnt terracotta all together)
  const hasPaleSageOrCream = /oklch\(\s*(?:9[2-7](?:\.\d+)?%|0\.9[2-7]\d*)\s+0\.0[1-3]\d*\s+(?:7\d|8\d|9\d|1[0-5]\d)\b/i.test(css);
  const hasForestDark = /oklch\(\s*(?:(?:1[4-9]|2[0-6])(?:\.\d+)?%|0\.(?:1[4-9]|2[0-6])\d*)\s+0\.0[3-8]\d*\s+1[3-6]\d\b/i.test(css);
  const hasTerracottaAccent = /oklch\(\s*(?:(?:4[2-9]|5[0-9])(?:\.\d+)?%|0\.(?:4[2-9]|5\d)\d*)\s+0\.1[2-9]\d*\s+(?:2\d|3\d|4[0-5])\b/i.test(css);
  if (hasPaleSageOrCream && hasForestDark && hasTerracottaAccent) {
    warns.push('Sage/cream, forest and terracotta together. Check against real signage and look for competing accents.');
  }

  // 2. Heavy dark mud-scrim over daylight hero photography
  const topScrimMatch = css.match(/--color-hero-scrim-top\s*:\s*[^;]*\/\s*(0?\.\d+)/i);
  if (topScrimMatch && parseFloat(topScrimMatch[1]) >= 0.25) {
    fails.push(`Heavy top hero scrim (alpha ${topScrimMatch[1]}) muddies daylight sky photography.`);
  }
  const heroGradientScrim = css.match(/(?:\.hero[\w-]*(?:::(?:before|after))?|[.#][\w-]*hero[\w-]*scrim[\w-]*)[^{]*\{[^}]*linear-gradient\([^)]*(?:rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*(0?\.[4-9]\d*)|oklch\(\s*(?:0(?:\.[0-2]\d*)?|[01]?\d(?:\.\d+)?%)\s+[^)]*\/\s*(0?\.[4-9]\d*))/i);
  if (heroGradientScrim) {
    const alpha = heroGradientScrim[1] || heroGradientScrim[2];
    fails.push(`Heavy hero gradient mud-scrim (alpha ${alpha}) detected — keep hero photography un-dimmed.`);
  }

  // 3. transition: all or animating layout properties (width, height, top, left)
  if (/transition(?:-property)?\s*:[^;]*(?<![-\w])all(?![-\w])/i.test(css)) {
    fails.push('`transition: all` detected in CSS — animate explicit compositor properties (`transform`, `opacity`, `clip-path`) only.');
  }
  const layoutAnimRegex = /transition(?:-property)?\s*:[^;]*(?<![-\w])(?:width|height|top|left)(?![-\w])/i;
  if (layoutAnimRegex.test(css)) {
    fails.push('Transitioning layout properties (`width`, `height`, `top`, `left`) detected — use `transform` / `clip-path` to avoid layout thrash.');
  }

  // 4. Missing @media (prefers-reduced-motion: reduce) safety
  if (!/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i.test(css)) {
    fails.push('Missing `@media (prefers-reduced-motion: reduce)` safety rule in CSS.');
  }

  // Non-blocking WARNs
  const hasTablist = /role=["']tablist["']/i.test(html);
  const hasDetails = /<details\b/i.test(html);
  const hasHeroDl = /<section[^>]*hero[\s\S]{0,2500}<dl\b/i.test(html);
  if (hasTablist && hasDetails && hasHeroDl) {
    warns.push('Component-soup warning: page stacks tablist + <details> + hero <dl>.');
  }
  const mainHtml = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [])[1] || '';
  const mainImgSrcs = [...mainHtml.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)]
    .map((m) => m[1].replace(/-\d+\.webp$/i, '').replace(/\.[^.]+$/, ''));
  if (mainImgSrcs.length >= 2) {
    const heroStem = mainImgSrcs[0];
    const repeats = mainImgSrcs.slice(1).filter((s) => s === heroStem).length;
    if (repeats > 0) {
      warns.push(`Hero photo stem "${heroStem}" is reused as a default <img> ${repeats} time(s) below the hero — cast distinct OK photos across default visible states.`);
    }
  }

  for (const f of fails) console.log(`  FAIL: ${f}`);
  for (const w of warns) console.log(`  WARN: ${w}`);
  if (!fails.length && !warns.length) console.log('  PASS: Taste floor clean (0 fails, 0 warns).');
  return { fails, warns };
}

const extraScreens = [['phone-short',320,568], ['tablet',768,1024], ['laptop',1280,720]];

// Gate 4: Live Choreography, Hover, Artifact & Evidence Pack Audit
async function runLiveChoreographyAndEvidenceAudit(url) {
  console.log('\n==================== GATE 4: LIVE CHOREOGRAPHY & EVIDENCE AUDIT ====================');
  const fails = [];
  const warns = [];
  const pageErrors = [];
  const consoleErrors = [];
  const metrics = {
    url,
    mode: isDraft ? 'draft' : 'full',
    timestamp: new Date().toISOString(),
    firstScreens: {},
    sequences: {},
    overviews: {},
    hover: { tested: false, mutated: false },
    scroll: { stop0to25Changes: 0, stop25to55Changes: 0, stop55to85Changes: 0, totalDistinctStops: 0, maxScrollPx: 0 },
    artifact: { found: false, selector: null, mutated: false },
    mobile: {
      overflowPx: 0,
      topChromeOverlaps: 0,
      bottomChromeOverlaps: 0,
      combinedChromePx: 0,
      smallTapTargets: 0,
      artifactTested: false,
      artifactMutated: false,
      artifactPreviewInViewport: null,
    },
    reducedMotion: { hiddenHeadings: 0, hiddenImages: 0 },
    errors: { pageErrors: 0, consoleErrors: 0 },
  };

  const attachErrorListeners = (page) => {
    page.on('requestfailed', req => {
      if (req.failure()?.errorText !== 'net::ERR_ABORTED') pageErrors.push('Failed request ' + req.url());
    });
    page.on('response', r => { if (r.status() >= 400) pageErrors.push(r.status() + ' ' + r.url()); });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
  };

  async function checkOpening(page, label, advisory = false) {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const result = await page.locator('html').evaluate(firstScreen);
    metrics.firstScreens[label] = result;
    for (const msg of result.issues) (advisory ? warns : fails).push(label + ': ' + msg);
    for (const msg of result.warnings) warns.push(label + ': ' + msg);
  }

  async function review(page, label) {
    const run = await sequence(page, evidenceDir, label);
    metrics.sequences[label] = run;
    warns.push(...run.notes);
  }

  const browser = await launch({ headless: true });
  try {
    // --- A. Desktop 1440x900 (Motion ON) ---
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'no-preference',
      hasTouch: false,
    });
    const page = await ctx.newPage();
    attachErrorListeners(page);
    await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
    await assertViewport(page, [1440,900], 'Gate 4');
    await page.waitForTimeout(300);

    // 1. Desktop hero screenshot (y = 0) + horizontal overflow guard
    await page.screenshot({ path: join(evidenceDir, 'dhero.png') });
    await checkOpening(page, 'dhero');
    const dOverflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    if (dOverflow > 0) fails.push(`Desktop 1440px horizontal overflow: ${dOverflow}px.`);

    // 2. Multi-stop scroll choreography (0% -> 30% -> 65%) + evidence frames (25%, 55%, 85%)
    const snapAll = () => page.evaluate(() => {
      const els = [...document.querySelectorAll('main, main *, header, header *, body > section, body > div')];
      const records = [];
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        const s = getComputedStyle(el);
        // Count rendered changes only. Progress variables and classes may
        // change even when no visual property consumes them.
        records.push([s.transform,s.translate,s.scale,s.rotate,s.opacity,s.clipPath,
          s.backgroundColor,s.color,s.filter,s.maskImage,s.objectPosition,s.visibility,s.display].join('|'));
      }
      return { records, maxScroll: Math.max(0, document.documentElement.scrollHeight - window.innerHeight) };
    });

    const stop0 = await snapAll();
    metrics.scroll.maxScrollPx = stop0.maxScroll;

    const scrollToPct = async (pct, waitMs = 900) => {
      await page.evaluate((p) => {
        const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({top:Math.round(maxS * p),behavior:'instant'});
      }, pct);
      await page.waitForTimeout(waitMs);
    };

    await review(page, 'd');
    await scrollToPct(0.25);
    await page.screenshot({ path: join(evidenceDir, 'd-scroll-25.png') });
    const stop25 = await snapAll();

    await scrollToPct(0.55);
    await page.screenshot({ path: join(evidenceDir, 'd-scroll-55.png') });
    const stop55 = await snapAll();

    await scrollToPct(0.85);
    await page.screenshot({ path: join(evidenceDir, 'd-scroll-85.png') });
    const stop85 = await snapAll();

    const countDiffs = (a, b) => {
      // Do NOT count documentElement --scroll-p: atelier-engine.js updates it on every scroll even with zero animations.
      let diffs = 0;
      const len = Math.min(a.records.length, b.records.length);
      for (let i = 0; i < len; i++) {
        if (a.records[i] !== b.records[i]) diffs++;
      }
      return diffs;
    };

    const d0to25 = countDiffs(stop0, stop25);
    const d25to55 = countDiffs(stop25, stop55);
    const d55to85 = countDiffs(stop55, stop85);
    metrics.scroll.stop0to25Changes = d0to25;
    metrics.scroll.stop25to55Changes = d25to55;
    metrics.scroll.stop55to85Changes = d55to85;
    metrics.scroll.totalDistinctStops = (d0to25 > 0 ? 1 : 0) + (d25to55 > 0 ? 1 : 0) + (d55to85 > 0 ? 1 : 0);

    const multi = await page.locator('html').evaluate(el =>
      el.dataset.qaScroll === 'multi' || !!el.querySelector('[data-sc-stage],[data-sc-pan]'));
    metrics.scroll.multi = multi;
    if (multi && metrics.scroll.totalDistinctStops < 2) {
      (isDraft ? warns : fails).push('Multi-stage scroll declared but fewer than two sampled intervals show rendered changes. Check the stage, including its end state.');
    }

    // 2b. Live fixed-chrome overlap & sticky-stage viewport-fill hygiene check (100% general)
    const layoutScrollAudit = async (pctLabel, pctVal) => {
      await scrollToPct(pctVal, 900);
      return page.evaluate((lbl) => {
        const overlaps = [];
        const vh = window.innerHeight || 900;
        const fixedEls = [...document.querySelectorAll('header, nav, header *, [data-fixed-chrome]')]
          .filter((el) => {
            const s = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return s.position === 'fixed' && s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.1 && r.width > 24 && r.height > 16 && r.bottom > 0 && r.top < vh;
          });
        const headings = [...document.querySelectorAll('main h1, main h2, main h3')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 10 && r.height > 10 && r.bottom > 0 && r.top < vh;
          });
        for (const f of fixedEls) {
          const fr = f.getBoundingClientRect();
          for (const h of headings) {
            if (f.contains(h) || h.contains(f)) continue;
            const hr = h.getBoundingClientRect();
            const ix = Math.max(0, Math.min(fr.right, hr.right) - Math.max(fr.left, hr.left));
            const iy = Math.max(0, Math.min(fr.bottom, hr.bottom) - Math.max(fr.top, hr.top));
            if (ix > 8 && iy > 6) {
              overlaps.push(`${lbl}: fixed ${f.tagName.toLowerCase()} overlaps heading "${(h.textContent || '').trim().slice(0, 32)}"`);
            }
          }
        }
        return overlaps;
      }, pctLabel);
    };
    const fixedOverlaps = [
      ...(await layoutScrollAudit('30%', 0.30)),
      ...(await layoutScrollAudit('65%', 0.65)),
    ];
    if (fixedOverlaps.length) {
      fails.push(`Fixed chrome collides with headings on scroll: ${fixedOverlaps.slice(0, 3).join(' | ')} (use html.nav-away or increase section padding-top).`);
    }

    const shortStickyStages = await page.evaluate(() => {
      const vh = window.innerHeight || 900;
      const issues = [];
      for (const track of document.querySelectorAll('[data-sc-stage]')) {
        const tr = track.getBoundingClientRect();
        if (tr.height < vh * 1.45) continue;
        const stickyChild = [...track.querySelectorAll('*')].find((c) => getComputedStyle(c).position === 'sticky');
        if (stickyChild) {
          const sr = stickyChild.getBoundingClientRect();
          if (sr.height > 0 && sr.height < vh * 0.65) {
            issues.push(`sticky stage child is only ${Math.round(sr.height)}px tall inside ${Math.round(tr.height)}px track (leaves empty scroll void; fill >= 85svh)`);
          }
        }
      }
      return issues;
    });
    for (const st of shortStickyStages) warns.push(st);

    // 3. Hover craft + hover-rest.png / hover-active.png (skipped under --draft)
    if (!isDraft) {
    await scrollToPct(0, 200);
    const ctaSel = '[data-hero-cta], main button:not([disabled]), main a[href], header button:not([disabled]), header a[href]';
    const ctaHandle = await page.evaluateHandle((sel) => {
      const els = [...document.querySelectorAll(sel)].filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width >= 48 && r.height >= 24 && s.visibility !== 'hidden' && s.display !== 'none' && !el.classList.contains('skip');
      });
      return els.find(el => el.hasAttribute('data-hero-cta')) || els.find((el) => el.tagName === 'BUTTON' || el.hasAttribute('data-open-dialog') || /btn|cta|action|primary/i.test(el.className)) || els[0] || null;
    }, ctaSel);

    const ctaEl = ctaHandle.asElement();
    if (!ctaEl) {
      fails.push('No visible interactive button/CTA found to test desktop hover response.');
    } else {
      metrics.hover.tested = true;
      await ctaEl.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(150);
      const box = await ctaEl.boundingBox();
      const clip = box ? {
        x: Math.max(0, Math.floor(box.x - 40)),
        y: Math.max(0, Math.floor(box.y - 30)),
        width: Math.min(1440 - Math.max(0, Math.floor(box.x - 40)), Math.ceil(box.width + 80)),
        height: Math.min(900 - Math.max(0, Math.floor(box.y - 30)), Math.ceil(box.height + 60)),
      } : undefined;

      const snapCta = () => ctaEl.evaluate((el) => {
        const s = getComputedStyle(el);
        const b = getComputedStyle(el, '::before');
        const a = getComputedStyle(el, '::after');
        const childTransforms = [...el.querySelectorAll('span, svg')].slice(0, 6).map((c) => getComputedStyle(c).transform).join(',');
        return [
          s.transform, s.color, s.backgroundColor, s.borderColor, s.boxShadow, s.letterSpacing, s.paddingLeft,
          b.transform, b.opacity, b.width, a.transform, a.opacity, a.width, childTransforms,
        ].join('|');
      });

      const beforeHover = await snapCta();
      await page.screenshot({ path: join(evidenceDir, 'hover-rest.png'), ...(clip && clip.width > 10 && clip.height > 10 ? { clip } : {}) });
      await ctaEl.hover();
      await page.waitForTimeout(320);
      const afterHover = await snapCta();
      await page.screenshot({ path: join(evidenceDir, 'hover-active.png'), ...(clip && clip.width > 10 && clip.height > 10 ? { clip } : {}) });

      const missingLabel = await ctaEl.evaluate(lostLabel);
      if (missingLabel) warns.push('hover-active.png · “'+missingLabel+'” has the same text and background colour. Inspect the hover state.');
      metrics.hover.mutated = beforeHover !== afterHover;
      if (!metrics.hover.mutated) {
        fails.push('Primary interactive CTA did not mutate visually/geometrically on desktop hover.');
      }
      await page.mouse.move(0, 0);
    }
    }

    if (await page.locator('[data-qa-flow],[data-artifact]').count()) {
      metrics.desktopFrames = await exercise(page, evidenceDir, 'mouse', warns);
      metrics.artifact = {found:true, selector:'[data-artifact-target]', mutated:true};
    }
    await ctx.close();

    // --- B. Mobile 390x844 (Equal First-Class Live Audit) ---
    const mCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'no-preference',
      hasTouch: true,
      isMobile: true,
    });
    const mPage = await mCtx.newPage();
    attachErrorListeners(mPage);
    await mPage.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
    await assertViewport(mPage, [390,844], 'Gate 4');
    await mPage.waitForTimeout(300);
    await mPage.screenshot({ path: join(evidenceDir, 'mhero.png') });
    await checkOpening(mPage, 'mhero');
    const mOverflow = await mPage.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    metrics.mobile.overflowPx = mOverflow;
    if (mOverflow > 0) fails.push(`Mobile 390px horizontal overflow: ${mOverflow}px.`);

    const mScrollToPct = async (pct, waitMs = 900) => {
      await mPage.evaluate((p) => {
        const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({top:Math.round(maxS * p),behavior:'instant'});
      }, pct);
      await mPage.waitForTimeout(waitMs);
    };

    const mAuditTopChrome = (lbl) => mPage.evaluate((label) => {
      const overlaps = [];
      const vh = window.innerHeight || 844;
      const topFixed = [...document.querySelectorAll('header, nav, header *, [data-fixed-chrome]')]
        .filter((el) => {
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return s.position === 'fixed' && s.display !== 'none' && s.visibility !== 'hidden'
            && parseFloat(s.opacity) > 0.1 && r.width > 24 && r.height > 16
            && r.top >= -4 && r.bottom <= vh * 0.35;
        });
      const headings = [...document.querySelectorAll('main h1, main h2, main h3')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 10 && r.height > 10 && r.bottom > 0 && r.top < vh;
        });
      for (const f of topFixed) {
        const fr = f.getBoundingClientRect();
        for (const h of headings) {
          if (f.contains(h) || h.contains(f)) continue;
          const hr = h.getBoundingClientRect();
          const ix = Math.max(0, Math.min(fr.right, hr.right) - Math.max(fr.left, hr.left));
          const iy = Math.max(0, Math.min(fr.bottom, hr.bottom) - Math.max(fr.top, hr.top));
          if (ix > 8 && iy > 6) {
            overlaps.push(`${label}: fixed ${f.tagName.toLowerCase()} overlaps heading "${(h.textContent || '').trim().slice(0, 28)}"`);
          }
        }
      }
      return overlaps;
    }, lbl);

    // Mid-scroll phone viewport screenshots (35% & 70%) + top chrome overlap + chrome budget
    await review(mPage, 'm');
    await mScrollToPct(0.35);
    await mPage.screenshot({ path: join(evidenceDir, 'm-scroll-35.png') });
    const mTop35 = await mAuditTopChrome('mobile 35%');

    const mChromeCheck = await mPage.evaluate((limits) => {
      const vh = window.innerHeight || 844;
      let topH = 0;
      let bottomH = 0;
      const crowdedBars = [];
      const smallTargets = [];
      for (const el of document.querySelectorAll('header, nav, .mbar, [data-fixed-chrome]')) {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) <= 0.1 || r.height < 16 || r.width < 120) continue;
        if (s.position === 'fixed') {
          if (r.top < vh * 0.35) topH = Math.max(topH, Math.round(r.height));
          if (r.bottom > vh * 0.65) bottomH = Math.max(bottomH, Math.round(r.height));
        }
        const ctrls = [...el.querySelectorAll('a[href], button:not([disabled])')].filter((c) => {
          const cs = getComputedStyle(c);
          const cr = c.getBoundingClientRect();
          return cs.display !== 'none' && cs.visibility !== 'hidden' && cr.width > 0 && cr.height > 0 && !c.classList.contains('skip');
        });
        if (ctrls.length > limits.controls && r.height < 110) {
          crowdedBars.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).trim().split(/\s+/)[0] : ''} packs ${ctrls.length} controls across 390px`);
        }
        for (const c of ctrls) {
          const cr = c.getBoundingClientRect();
          if (cr.height < limits.tap || cr.width < limits.tap) {
            smallTargets.push(`"${(c.textContent || c.getAttribute('aria-label') || c.tagName).trim().slice(0, 22)}" (${Math.round(cr.width)}x${Math.round(cr.height)}px)`);
          }
        }
      }
      return { topH, bottomH, combined: topH + bottomH, crowdedBars, smallTargets };
    }, qa);
    metrics.mobile.combinedChromePx = mChromeCheck.combined;
    metrics.mobile.smallTapTargets = mChromeCheck.smallTargets.length;
    if (mChromeCheck.combined > qa.chrome) {
      warns.push(`Mobile fixed top (${mChromeCheck.topH}px) + bottom (${mChromeCheck.bottomH}px) chrome eat ${mChromeCheck.combined}px of the 844px screen — reduce chrome sandwiching.`);
    }
    for (const cb of mChromeCheck.crowdedBars) warns.push(`Mobile cramped bar: ${cb} (keep <= 3-4 actions).`);
    if (mChromeCheck.smallTargets.length) {
      warns.push(`Mobile small tap targets (<${qa.tap}px) in chrome: ${mChromeCheck.smallTargets.slice(0, 4).join(', ')}`);
    }

    await mScrollToPct(0.70);
    await mPage.screenshot({ path: join(evidenceDir, 'm-scroll-70.png') });
    const mTop70 = await mAuditTopChrome('mobile 70%');

    const mTopOverlaps = [...mTop35, ...mTop70];
    metrics.mobile.topChromeOverlaps = mTopOverlaps.length;
    if (mTopOverlaps.length) {
      fails.push(`Mobile fixed header collides with headings on scroll: ${mTopOverlaps.slice(0, 3).join(' | ')}`);
    }

    // Check bottom fixed .mbar does not trap/cover footer or final section content at 100% scroll
    await mScrollToPct(1.0, 260);
    const mBottomOverlaps = await mPage.evaluate(() => {
      const vh = window.innerHeight || 844;
      const bottomFixed = [...document.querySelectorAll('.mbar, nav, [data-fixed-chrome]')]
        .filter((el) => {
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return s.position === 'fixed' && s.display !== 'none' && s.visibility !== 'hidden'
            && parseFloat(s.opacity) > 0.1 && r.height >= 24 && r.bottom > vh * 0.75;
        });
      if (!bottomFixed.length) return [];
      const barTop = Math.min(...bottomFixed.map((el) => el.getBoundingClientRect().top));
      const overlaps = [];
      const tailScope = document.querySelector('footer') || [...document.querySelectorAll('main > section')].pop();
      if (!tailScope) return [];
      for (const el of tailScope.querySelectorAll('a[href], button:not([disabled]), p, li, h2, h3')) {
        if (bottomFixed.some((f) => f.contains(el))) continue;
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (s.display === 'none' || s.visibility === 'hidden' || r.height < 8 || r.width < 12) continue;
        if (r.bottom > barTop + 6 && r.top < vh) {
          overlaps.push(`"${(el.textContent || '').trim().slice(0, 30)}"`);
        }
      }
      return overlaps;
    });
    metrics.mobile.bottomChromeOverlaps = mBottomOverlaps.length;
    if (mBottomOverlaps.length) {
      fails.push(`Mobile bottom fixed .mbar overlaps final page content at scroll end: ${mBottomOverlaps.slice(0, 3).join(', ')} (add padding-bottom >= 96px on footer/last section).`);
    }

    if (metrics.artifact.found) {
      metrics.mobile.frames = await exercise(mPage, evidenceDir, 'mobile', warns);
      Object.assign(metrics.mobile,{artifactTested:true, artifactMutated:true, artifactPreviewInViewport:true});
    }

    await mCtx.close();

    // Inspect the short phone, portrait tablet and short laptop without
    // changing the design or scrolling the primary control into view.
    // A very short landscape view may need a scroll for the CTA. Inspect
    // real crops here without pressuring every title to shrink to fit.
    for (const [label,width,height] of [...extraScreens,['landscape',844,390]]) {
      const probe = await browser.newPage({
        viewport:{width,height}, isMobile:width <= 768 || label==='landscape',
        hasTouch:width <= 768 || label==='landscape',
      });
      try {
        attachErrorListeners(probe);
        await probe.goto(url,{waitUntil:'networkidle',timeout:20000});
        await assertViewport(probe,[width,height],label);
        await probe.waitForTimeout(300);
        await probe.screenshot({path:join(evidenceDir,label+'.png')});
        await checkOpening(probe,label,label==='landscape');
        const overflow = await probe.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
        if (overflow > 0) fails.push(label+': horizontal overflow '+overflow+'px');
      } finally { await probe.close(); }
    }

    // Fresh contexts keep test focus, scroll and selection out of the flat views.
    const phone = await browser.newPage({viewport:{width:390,height:844}, hasTouch:true,
      isMobile:true, reducedMotion:'reduce'});
    try {
      attachErrorListeners(phone);
      await phone.goto(url,{waitUntil:'networkidle',timeout:20000});
      await assertViewport(phone,[390,844],'Phone overview');
      metrics.overviews.m = await overview(phone,join(evidenceDir,'m.png'));
    } finally { await phone.close(); }

    // --- C. Reduced-Motion Static Integrity (1440x900) ---
    const rCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      hasTouch: false,
    });
    const rPage = await rCtx.newPage();
    attachErrorListeners(rPage);
    await rPage.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
    await assertViewport(rPage, [1440,900], 'Gate 4');
    metrics.overviews.d = await overview(rPage,join(evidenceDir,'d.png'));
    metrics.continuations = await pairedSheet(browser,evidenceDir,[
      {file:'m.png',label:'Phone',...metrics.overviews.m},
      {file:'d.png',label:'Desktop',...metrics.overviews.d}
    ]);
    await rPage.evaluate(() => {
      const maxS = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      scrollTo({top:Math.round(maxS * .45),behavior:'instant'});
    });
    await rPage.waitForTimeout(250);
    await rPage.screenshot({ path: join(evidenceDir, 'reduced-motion.png') });

    const rmCheck = await rPage.evaluate(() => {
      const isShown = (el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      const hiddenHeadings = [...document.querySelectorAll('h1, h2, h3')].filter((el) => isShown(el) && parseFloat(getComputedStyle(el).opacity) === 0).length;
      const hiddenImages = [...document.querySelectorAll('img')].filter((el) => isShown(el) && parseFloat(getComputedStyle(el).opacity) === 0).length;
      return { hiddenHeadings, hiddenImages };
    });
    metrics.reducedMotion = rmCheck;
    if (rmCheck.hiddenHeadings > 0 || rmCheck.hiddenImages > 0) {
      fails.push(`Reduced-motion static integrity failed: ${rmCheck.hiddenHeadings} heading(s) and ${rmCheck.hiddenImages} visible img(s) stuck at opacity: 0.`);
    }
    if (metrics.artifact.found) metrics.keyboardFrames = await exercise(rPage, evidenceDir, 'keyboard', warns);
    if (build) {
      const missing = await rPage.request.get(url + 'missing-qa-route');
      if (missing.status() !== 404) fails.push('Missing path must return 404');
      const response = await rPage.goto(url+'404.html',{waitUntil:'networkidle'});
      if (!response.ok()) fails.push('Missing 404.html');
      await rPage.screenshot({path:join(evidenceDir,'404.png')});
    }
    await rCtx.close();
    if (against) {
      try { metrics.openingReview=await compareOpening(browser,against,runDir); }
      catch (error) { warns.push('Optional opening comparison unavailable. '+error.message); }
    }
  } catch (err) {
    fails.push(`Live choreography audit error: ${err.message.split('\n')[0]}`);
  } finally {
    await browser.close();
  }

  metrics.errors.pageErrors = pageErrors.length;
  metrics.errors.consoleErrors = consoleErrors.length;
  if (pageErrors.length > 0) fails.push(`Uncaught pageerror(s): ${pageErrors.join(' | ')}`);
  if (consoleErrors.length > 0) fails.push(`Console error(s): ${consoleErrors.join(' | ')}`);

  writeFileSync(join(evidenceDir, 'metrics.json'), JSON.stringify(metrics, null, 2));

  for (const f of fails) console.log(`  FAIL: ${f}`);
  for (const w of warns) console.log(`  WARN: ${w}`);
  if (!fails.length && !warns.length) {
    if (isDraft) {
      console.log('  PASS (draft): Eye-check PNGs captured; fixed-chrome overlaps, reduced-motion & 0 errors verified.');
    } else {
      console.log(`  PASS: Hover, sampled scroll changes (${metrics.scroll.stop0to25Changes} / ${metrics.scroll.stop25to55Changes} / ${metrics.scroll.stop55to85Changes}), flow (${metrics.artifact.selector ?? 'unmarked, review manually'}), reduced-motion & 0 errors verified.`);
    }
  }
  return { fails, warns, metrics };
}

const { srv, port } = await startServer(siteDir);
const liveUrl = `http://127.0.0.1:${port}/`;

const g1Args = [join(scriptsDir, 'core-qa.mjs'), '--dir', siteDir, '--out', runDir, '--url', liveUrl, '--skip-look'];
if (isDraft) g1Args.push('--draft');

let g1;
let g2;
let g4, impeccable;
const strictLint=args.includes('--require-impeccable');
try {
  g1 = run('GATE 1: ATELIER CORE QA (WCAG, LCP, PAYLOAD, LAYOUT)', 'node', g1Args);
  g2 = run('GATE 2: LOCAL RESOURCES AND NAVIGATION', process.execPath, [join(scriptsDir, 'navigation.mjs'), liveUrl]);
  impeccable=scanImpeccable(liveUrl,siteDir);
  writeFileSync(join(runDir,'impeccable.json'),JSON.stringify(impeccable,null,2));
  for (const scan of impeccable.scans) {
    if (scan.reason) console.warn('Impeccable',scan.viewport,scan.reason);
    for (const f of scan.findings||[]) console.warn('Impeccable',scan.viewport,f.antipattern,f.selector||'',f.snippet||'');
  }
  g4 = await runLiveChoreographyAndEvidenceAudit(liveUrl);
} finally {
  srv.kill('SIGTERM');
}

const g3 = runTasteFloorAudit();

console.log(`\n==================== STUDIO QA SUMMARY (${isDraft ? 'DRAFT' : 'FULL'}) ====================`);
console.log(`Gate 1 (core-qa):            ${g1.status === 0 ? 'PASS' : 'FAIL'}`);
console.log(`Gate 2 (navigation):         ${g2.status === 0 ? 'PASS' : 'FAIL'}`);
console.log(`Gate 3 (taste floor):        ${g3.fails.length} FAIL, ${g3.warns.length} WARN ${g3.fails.length === 0 ? 'PASS' : 'FAIL'}`);
console.log(`Gate 4 (live evidence):      ${g4.fails.length} FAIL, ${g4.warns.length} WARN ${g4.fails.length === 0 ? 'PASS' : 'FAIL'}`);
console.log('Impeccable ('+(strictLint?'required':'review')+'): '+impeccable.status);
if (!impeccable.scans.length) console.warn('Impeccable did not run. Set IMPECCABLE_BIN to an installed native engine.');
const failed = (strictLint && impeccable.status!=='clear') || g1.status !== 0 || g2.status !== 0 || g3.fails.length > 0 || g4.fails.length > 0;
const required = [...extraScreens.map(([name])=>name), 'landscape','page-pair','dhero','d','mhero','m','d-scroll-25','d-scroll-55','d-scroll-85','m-scroll-35','m-scroll-70','reduced-motion',
  ...(!isDraft ? ['hover-rest','hover-active'] : []), ...(build ? ['404'] : []),
  ...(g4.metrics.artifact.found ? ['','mobile-','keyboard-'] : []).flatMap(p=>['before','start','mid','after','return'].map(n=>p+'artifact-'+n))];
const sequences = Object.values(g4.metrics.sequences).flatMap(s=>[s.contact,...s.frames.map(f=>f.file)]);
const files = [...required.map(n=>n+'.png'),...sequences,'metrics.json'];
if (g4.metrics.continuations) files.push(g4.metrics.continuations);
for (const input of ['mouse','mobile','keyboard']) {
  const name='control-'+input+'.png';
  if (existsSync(join(evidenceDir,name))) files.push(name);
}
const manifest = {
  files, build, isDraft, skill:workflow, passed:!failed, modifiedOverviews:[],
  overviewMode:'reduced-motion', visualReview:'pending'
};
const evidencePath = g4.fails.length ? runDir : finishEvidence(runDir, latest, manifest);
console.log('Evidence for this run:', evidencePath);
console.log('Impeccable report:',join(evidencePath,'impeccable.json'));
if (g4.metrics.openingReview) console.log('Compare the opening with the reference:',join(evidencePath,'opening-review'));
if (!failed) console.log('Technical checks passed. Visual review pending. Open page-pair.png, m-sequence.png and d-sequence.png, then inspect the weakest frames and the main action.');
process.exit(failed ? 1 : 0);
