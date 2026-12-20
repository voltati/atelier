#!/usr/bin/env node
// A quick visual edit on the actual site. No publishing or changes to QA history.
import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { firstScreen } from './lib/first-screen.mjs';
import { glanceSheet, openingSizes as sizes, readOpening } from './lib/hero-pairs.mjs';
import { composition, compositionSheet } from './lib/composition.mjs';
import { reviewDirectory } from './lib/review-run.mjs';
import { openingReview } from './lib/opening-review.mjs';
import { assertViewport } from './lib/evidence.mjs';
import { validateOptions } from './lib/options.mjs';
import { localPreview } from './lib/preview.mjs';
import { launch } from './lib/pw.mjs';
import { safeControl, visit } from './lib/safe-action.mjs';
import { sheet } from './lib/sequence.mjs';
import { skillVersion, workflow } from './lib/version.mjs';

const origin = 'http://127.0.0.1';

// Use a browser origin, including for root-relative assets and modules, without
// opening a port. A locally running app takes the --url path instead.
export function staticFile(root, pathname) {
  const file = resolve(root, '.' + decodeURIComponent(pathname));
  if (file !== root && !file.startsWith(root + sep)) throw Error('Outside site');
  const target = statSync(file).isDirectory() ? join(file, 'index.html') : file;
  if (realpathSync(target) !== target || !statSync(target).isFile()) throw Error('Expected local file');
  return target;
}

async function settle(page) {
  await page.evaluate(async () => {
    const start = performance.now();
    let last, stable = 0;
    do {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const current = [scrollY, document.documentElement.scrollHeight, document.fonts.status].join();
      const moving = document.getAnimations().some(a => a.playState === 'running' &&
        a.timeline === document.timeline && a.effect?.getTiming().iterations !== Infinity);
      stable = current === last && !moving && document.fonts.status === 'loaded' ? stable + 1 : 0;
      last = current;
    } while ((stable < 4 || performance.now() - start < 150) && performance.now() - start < 1600);
  });
}

// This only follows an ordinary, same-document section link. Any other
// interaction must be a deliberately marked local action with a result.
function sectionLink(el) {
  if (!(el instanceof HTMLAnchorElement) || !el.hasAttribute('href') || el.hasAttribute('download') ||
      el.closest('[inert],[aria-disabled=true]') || (el.target && el.target !== '_self')) return false;
  const to = new URL(el.href, document.baseURI);
  return Boolean(to.hash && to.href.split('#')[0] === location.href.split('#')[0] &&
    document.getElementById(window.__qaFragment(to.hash)));
}

function frameDetails() {
  const visible = el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight &&
      r.right > 0 && r.left < innerWidth && el.checkVisibility({opacityProperty:true, visibilityProperty:true});
  };
  const headings = [...document.querySelectorAll('h1,h2,h3,legend')].filter(visible)
    .map(el => el.innerText.trim().replace(/\s+/g,' ').slice(0, 90));
  return { y: Math.round(scrollY), height: document.documentElement.scrollHeight,
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth), headings };
}

async function capture(browser, site, url, dir, device, css, openings, later) {
  const [width, height] = sizes[device], touch = device !== 'desktop';
  const ctx = await browser.newContext({ viewport: {width, height}, isMobile: touch,
    hasTouch: touch, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const frames = {}, notes = new Set(), errors = new Set();
  const result = { width, height, frames };
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(4000);
    page.on('pageerror', error => errors.add(error.message));
    page.on('response', r => { if (r.status() >= 400) errors.add(r.status() + ' ' + r.url()); });
    await ctx.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin !== (url?.origin || origin)) {
        notes.add('Skipped remote resource from ' + u.origin);
        return route.abort();
      }
      if (url) return route.continue();
      let path;
      try { path = staticFile(site, u.pathname); }
      catch { return route.fulfill({ status:404, body:'Missing file' }); }
      // Match the board renderer for quick UTF-8 studies without a charset.
      // Full visits and live URLs must retain the site's actual encoding.
      if (openings && /\.html?$/i.test(path)) return route.fulfill({path,contentType:'text/html; charset=utf-8'});
      return route.fulfill({path});
    });
    await visit(page, url?.href || origin + '/', { waitUntil: 'load', timeout: 20000,
      onBlocked: (_, reason) => notes.add('Blocked ' + reason) });
    if (css !== undefined) {
      const style = await page.addStyleTag({content:css});
      if (!await style.evaluate(el => el.sheet?.cssRules.length)) throw Error('Empty or blocked trial CSS');
      await page.evaluate(() => dispatchEvent(new Event('resize')));
    }
    const snap = async (stage, label) => {
      await settle(page);
      const file = device + (stage === 'open' ? '' : '-' + stage) + '.png';
      const details = await page.evaluate(frameDetails);
      if (details.overflow) errors.add(stage + ' overflows by ' + details.overflow + 'px');
      await page.screenshot({path:join(stage === 'open' ? dir : later,file), scale:'css', timeout:15000});
      frames[stage] = {file, label, ...details, composition:await page.evaluate(composition)};
    };
    const press = control => touch ? control.tap() : control.click();
    await snap('open', 'Opening');
    await assertViewport(page,[width,height],device);
    const opening = await page.locator('html').evaluate(firstScreen);
    result.split = opening.split;
    result.openingIssues = opening.issues;
    for (const note of [...opening.issues, ...opening.warnings]) notes.add(note);
    if (!openings && device !== 'short') {
      const cta = page.locator('[data-hero-cta]:visible').first();
      const flows = page.locator('[data-qa-flow]:visible');
      const primary = flows.filter({has:page.locator('[data-hero-cta][data-qa-action]:visible')}).first();
      const direct = await primary.count() > 0;
      const flow = direct ? primary : flows.filter({has:page.locator('[data-qa-action]:visible')}).first();
      const target = flow.locator('[data-qa-result],[data-artifact-target]').first();
      const action = flow.locator(direct ? '[data-hero-cta][data-qa-action]:visible' : '[data-qa-action]:visible').first();
      if (await cta.count() && await cta.evaluate(sectionLink)) {
        await press(cta);
        await snap('focus', 'After link');
      } else if (!direct || !await target.count()) {
        const focus = page.locator('[data-study-focus]:visible').first();
        if (await focus.count()) await focus.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
        else if (await target.count()) await action.scrollIntoViewIfNeeded();
        else await page.evaluate(() => scrollTo({top:(document.documentElement.scrollHeight-innerHeight)/2, behavior:'instant'}));
        notes.add('Primary route unverified. Inspect the actual destination.');
        await snap('focus', 'Later view');
      }
      if (await target.count()) {
        // A successful correction can remove the action itself. Re-evaluating
        // the :has(action) locator afterwards can jump to an unrelated flow.
        const owner = await flow.elementHandle();
        const control = await safeControl(action);
        if (!await control.evaluate(el => el.matches('button,summary,[role=tab]') &&
            !el.closest('[aria-disabled=true],[inert]') && !el.matches(':disabled'))) throw Error('Unsafe or disabled action');
        await press(control);
        await snap('choice', 'After choice');
        result.resultVisible = await owner.evaluate(root => {
          const el = root.querySelector('[data-qa-result],[data-artifact-target]');
          if (!el?.isConnected) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 &&
            r.right <= innerWidth && el.checkVisibility({opacityProperty:true, visibilityProperty:true});
        });
        await owner.dispose();
        if (!result.resultVisible) notes.add('Result is outside the frame or partly hidden. Inspect after the choice.');
      } else notes.add('No marked choice captured. Try the task manually.');
      await page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      await snap('end', 'Ending');
    }
  } finally { await ctx.close(); }
  return {...result, notes:[...notes], errors:[...errors]};
}

// A study can keep all post-action pixels physically outside the first vote.
// Let both contexts finish before cleanup even if one of the captures fails.
export async function captureViews(browser, {root, preview, css}, dir, {openings, later=dir}) {
  const data = {};
  const take = device => capture(browser, root, preview, dir, device, css, openings, later);
  const captures = await Promise.allSettled(['phone','desktop'].map(async device => {
    data[device] = await take(device);
  }));
  const failed = captures.find(item => item.status === 'rejected');
  if (failed) throw failed.reason;
  data.short = await take('short');
  return data;
}

// Compare the actual winning frames, never a new render of an edited site.
function preserveOpening(source,dir) {
  const folder=join(dir,'reference');
  mkdirSync(folder);
  const saved={};
  for (const device of Object.keys(sizes)) {
    const {bytes,pixels}=readOpening(source,device);
    writeFileSync(join(folder,device+'.png'),bytes);
    saved[device]=pixels.data;
  }
  return saved;
}

// Exact equality is useful when only one breakpoint should have changed.
// Different pixels require inspection. They say nothing about design quality.
function preservation(saved,dir) {
  const matches={}, changed=[], same=[];
  for (const device of Object.keys(sizes)) {
    const {pixels}=readOpening(join(dir,'live'),device);
    matches[device]=saved[device].equals(pixels.data);
    (matches[device] ? same : changed).push(device);
  }
  const summary=[
    same.length && 'Pixel-identical to reference on '+same.join(', '),
    changed.length && 'Inspect changed frames on '+changed.join(', ')
  ].filter(Boolean).join(' · ');
  return {matches,summary};
}

// Surface a weak experiment without grading the art. Equal geometry is
// expected in a palette study. It is less useful for exploring composition.
export function compareOpenings(live,rival,labels=['live','rival']) {
  const notes=[];
  for (const device of Object.keys(sizes)) {
    const a=live[device], b=rival[device];
    if (!a || !b) continue;
    const affected = [a.openingIssues?.length && labels[0], b.openingIssues?.length && labels[1]].filter(Boolean);
    if (affected.length)
      notes.push(device+' · Inspect '+affected.join(' and ')+' before voting. Check the headline and action. Repair real clipping or obstruction, then compare again.');
    if (a.split && b.split)
      notes.push(device+' · Both openings keep the pitch and artwork on opposite sides. Check whether the subject changes the composition.');
    else if (JSON.stringify(a.frames.open.composition)===JSON.stringify(b.frames.open.composition))
      notes.push(device+' · Same visible geometry. For a composition study, change the relationship between the subject and type.');
  }
  return notes;
}

export async function proof(site, {url, trial, out, browser:shared, openings=false, against} = {}) {
  const start = Date.now();
  const preview = url ? localPreview(url) : null;
  site = realpathSync(site);
  if (!preview) staticFile(site, '/');
  // A second concept may need an entirely different document, image and
  // behaviour. Give it its own root, even when the original is a live app.
  const variants = {live: {root:site, preview}};
  if (trial) {
    if (statSync(trial).isDirectory()) {
      const root = realpathSync(trial);
      staticFile(root, '/');
      variants.rival = {root};
    } else variants.rival = {root:site, preview, css:readFileSync(trial, 'utf8')};
  }
  const dir = reviewDirectory(out || join(site,'_work','proofs'), 'proof');
  const saved=against && preserveOpening(against,dir);
  const views = {};
  const browser = shared ?? await launch();
  try {
    for (const [name,variant] of Object.entries(variants)) {
      const folder = join(dir,name);
      mkdirSync(folder);
      views[name] = await captureViews(browser, variant, folder, {openings});
    }
    const lineup = against ? ['reference',...Object.keys(views)] : Object.keys(views);
    await glanceSheet(browser,dir,lineup);
    const rows = lineup.flatMap(name => Object.entries(sizes).map(([device,[w,h]]) =>
      ({file:join(name,device+'.png'),label:name+' · '+w+'×'+h,width:w*510/h})));
    await sheet(browser,dir,'openings.png',rows,3,1);
    if (against || trial) writeFileSync(join(dir,'compare.html'),openingReview({
      reference:Boolean(against), rival:Boolean(trial)
    }));
    if (!openings) for (const [device,[width]] of Object.entries(sizes)) {
      const groups = Object.entries(views).map(([name,view]) =>
        Object.values(view[device].frames).map(f => ({file:join(name,f.file), label:name+' · '+f.label, width})));
      const columns = device === 'short' ? groups.length : Math.max(...groups.map(row => row.length));
      // The rival can change which controls are visible. Never wrap a row
      // from one design into the next if a state couldn't be captured.
      const stages = group => group.map(f => f.file.split('/').at(-1)).join();
      if (groups.some(group => stages(group) !== stages(groups[0]))) {
        for (const group of groups) await sheet(browser,dir,group[0].label.split(' ')[0]+'-'+device+'.png',
          group,group.length,device === 'desktop' ? .28 : .9);
      } else await sheet(browser,dir,device+'.png',groups.flat(),columns,device === 'desktop' ? .28 : .9);
    }
    writeFileSync(join(dir,'structure.png'),compositionSheet(Object.values(views)));
    const comparison = trial ? compareOpenings(views.live,views.rival) : [];
    const report = {skill:workflow,skillVersion,visualReview:'pending',openingsOnly:openings,
      preservation:saved ? preservation(saved,dir) : null,
      trial:trial ? (variants.rival.css === undefined ? 'site' : 'css') : null,
      reference:against ? 'reference' : null, comparison, elapsedMs:Date.now()-start,views};
    writeFileSync(join(dir,'proof.json'),JSON.stringify(report,null,2)+'\n');
    return {dir,report};
  } finally { if (!shared) await browser.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = validateOptions(process.argv.slice(2),['--dir','--url','--try','--out','--against'],['--openings']);
  const site = args.positionals[0] || args.values['--dir'];
  if (!site) throw Error('Usage: proof.mjs SITE [--openings] [--url LOCAL] [--try RIVAL_DIR|RIVAL.css] [--against PROOF/live] [--out DIR]');
  const {dir,report} = await proof(site,{url:args.values['--url'],trial:args.values['--try'],out:args.values['--out'],
    openings:args.flags.has('--openings'),against:args.values['--against']});
  console.log('Visual proof · '+dir);
  if (report.preservation) console.log(report.preservation.summary);
  for (const note of report.comparison) console.log('Compare · '+note);
  for (const [name,views] of Object.entries(report.views)) {
    const notes = new Map();
    for (const [device,view] of Object.entries(views)) {
      for (const note of view.notes) notes.set(note, [...(notes.get(note) || []), device]);
      for (const error of view.errors) {
        console.error(name,device,'ERROR',error);
        process.exitCode = 1;
      }
    }
    for (const [note,devices] of notes) console.log(name,devices.join('/'),'·',note);
  }
  console.log('Review glance.png first, then openings.png and the original frames. Visual judgment is still pending.');
}
