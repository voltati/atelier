import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { launch } from './lib/pw.mjs';
import { selection } from './lib/continuity.mjs';
import { compareOpening } from './lib/visual-review.mjs';
import { captureScenes } from './lib/scenes.mjs';
import { sequence, sheet } from './lib/sequence.mjs';

const here = import.meta.dirname;
const renderBoard = join(here, 'render-board.mjs');

function workspace(t, prefix = 'atelier-r9-13-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function runRender(target, extra = [], opts = {}) {
  const stdout = execFileSync(process.execPath, [renderBoard, target, ...extra], {
    encoding: 'utf8',
    stdio: 'pipe',
    ...opts,
  });
  return JSON.parse(readFileSync(stdout.match(/Redlines written -> (.+)/)[1], 'utf8'));
}

// ---------------------------------------------------------------------------
// R9 · scripts/render-board.mjs
// ---------------------------------------------------------------------------

test('R9: cached snapshot bytes stay consistent during a reverted mid-capture CSS mutation and un-reverted mutation fails', async t => {
  const dir = workspace(t);
  const cssFile = join(dir, 'theme.css');
  const originalCss = '[data-artboard]{background-color:rgb(10, 20, 30);color:rgb(255, 255, 255);display:flow-root;overflow:clip;margin:0}\n';
  const mutatedCss = '[data-artboard]{background-color:rgb(255, 0, 0);color:rgb(255, 255, 255);display:flow-root;overflow:clip;margin:0}\n';
  writeFileSync(cssFile, originalCss);

  const boards = ['a', 'b', 'c'].flatMap(c => [false, true].map(m => {
    const name = 'concept-' + c + (m ? '-mobile' : '');
    const width = m ? 390 : 1440, height = m ? 844 : 900;
    return `<section data-artboard="${name}" ${m ? 'data-viewport="390x844"' : ''} style="width:${width}px;height:${height}px">` +
      `<h1>Concept ${c.toUpperCase()}</h1><button data-hero-cta>Open ${c}</button></section>`;
  }));
  const htmlFile = join(dir, 'sketchboard.html');
  writeFileSync(htmlFile, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<link rel="stylesheet" href="theme.css">${boards.join('')}`);

  // Pass case: mutate CSS after concept-a, revert after concept-b -> all boards must use cached original bytes.
  const runWithHook = (revert) => new Promise((res, rej) => {
    const child = spawn(process.execPath, [renderBoard, htmlFile], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', mutated = false, reverted = false;
    child.stdout.on('data', chunk => {
      out += chunk.toString();
      if (!mutated && out.includes('Rendered concept-a ')) {
        mutated = true;
        writeFileSync(cssFile, mutatedCss);
      }
      if (revert && mutated && !reverted && out.includes('Rendered concept-b ')) {
        reverted = true;
        writeFileSync(cssFile, originalCss);
      }
    });
    child.stderr.on('data', chunk => { err += chunk.toString(); });
    child.on('exit', code => res({ code, out, err, mutated, reverted }));
    child.on('error', rej);
  });

  const ok = await runWithHook(true);
  assert.equal(ok.code, 0, ok.err);
  assert.equal(ok.mutated, true);
  assert.equal(ok.reverted, true);
  const redlines = JSON.parse(readFileSync(ok.out.match(/Redlines written -> (.+)/)[1], 'utf8'));
  assert.equal(redlines.artboards['concept-a'].backgroundColor, 'rgb(10, 20, 30)');
  assert.equal(redlines.artboards['concept-b'].backgroundColor, 'rgb(10, 20, 30)');
  assert.equal(redlines.artboards['concept-c'].backgroundColor, 'rgb(10, 20, 30)');

  // Fail case: mutate CSS mid-capture without reverting -> sourceDigest rejects the run.
  const fail = await runWithHook(false);
  assert.notEqual(fail.code, 0);
  assert.match(fail.err, /Source changed during capture/);
});

test('R9: malformed percent-encoded URL is recorded as a clear error without crashing route handling', t => {
  const dir = workspace(t);
  const file = join(dir, 'roughs.html');
  writeFileSync(file, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="/bad%ZZ.css"><p>Malformed URL test</p>`);
  assert.throws(
    () => runRender(file),
    error => {
      assert.match(error.stderr, /malformed URL path \/bad%ZZ\.css/);
      assert.doesNotMatch(error.stderr, /URIError/);
      return true;
    }
  );
});

// ---------------------------------------------------------------------------
// R10 · scripts/lib/visual-review.mjs & scripts/lib/continuity.mjs
// ---------------------------------------------------------------------------

test('R10: heroes/sketchboard critiques pass, relative/corrupt critique keys fail, and spec-board without redlines.json is rejected', async t => {
  const dir = workspace(t);
  const browser = await launch();
  t.after(() => browser.close());

  // Generate real 390x844 and 1440x900 PNGs for fixtures.
  const samples = join(dir, 'samples');
  mkdirSync(samples);
  for (const [name, width, height] of [['phone', 390, 844], ['desktop', 1440, 900]]) {
    const p = await browser.newPage({ viewport: { width, height } });
    await p.setContent(`<body style="margin:0;background:#1d3535;color:white"><h1>${name}</h1></body>`);
    await p.screenshot({ path: join(samples, name + '.png') });
    await p.close();
  }

  const makeLiveRun = (label) => {
    const runDir = join(dir, 'live-' + label);
    mkdirSync(join(runDir, 'evidence'), { recursive: true });
    copyFileSync(join(samples, 'phone.png'), join(runDir, 'evidence', 'mhero.png'));
    copyFileSync(join(samples, 'desktop.png'), join(runDir, 'evidence', 'dhero.png'));
    return runDir;
  };

  // 1. Valid heroes/critique/01 passes compareOpening (without run.studies).
  const heroesDir = join(dir, 'heroes-run');
  const heroesCritique = join(heroesDir, 'critique', '01');
  mkdirSync(heroesCritique, { recursive: true });
  copyFileSync(join(samples, 'phone.png'), join(heroesCritique, 'phone.png'));
  copyFileSync(join(samples, 'desktop.png'), join(heroesCritique, 'desktop.png'));
  writeFileSync(join(heroesDir, 'redlines.json'), JSON.stringify({
    pass: 'heroes',
    critiqueKey: { '01': 'a', '02': 'b' },
    errors: [],
  }));
  assert.equal(selection(heroesCritique)?.id, 'a');
  const heroesWarnings = [];
  assert.deepEqual(
    await compareOpening(browser, heroesCritique, makeLiveRun('heroes'), heroesWarnings, {}),
    ['phone.png', 'desktop.png']
  );

  // 2. Valid sketchboard/critique/01 passes compareOpening (without run.studies).
  const sketchDir = join(dir, 'sketchboard-run');
  const sketchCritique = join(sketchDir, 'critique', '01');
  mkdirSync(sketchCritique, { recursive: true });
  copyFileSync(join(samples, 'phone.png'), join(sketchCritique, 'phone.png'));
  copyFileSync(join(samples, 'desktop.png'), join(sketchCritique, 'desktop.png'));
  writeFileSync(join(sketchDir, 'redlines.json'), JSON.stringify({
    pass: 'sketchboard',
    critiqueKey: { '01': 'b', '02': 'a', '03': 'c' },
    errors: [],
  }));
  assert.equal(selection(sketchCritique)?.id, 'b');
  assert.deepEqual(
    await compareOpening(browser, sketchCritique, makeLiveRun('sketch'), [], {}),
    ['phone.png', 'desktop.png']
  );

  // 3. Missing critique key fails for BOTH absolute and relative critique/01 paths.
  const badCritiqueParent = join(dir, 'bad-critique');
  const badCritique = join(badCritiqueParent, 'critique', '01');
  mkdirSync(badCritique, { recursive: true });
  copyFileSync(join(samples, 'phone.png'), join(badCritique, 'phone.png'));
  copyFileSync(join(samples, 'desktop.png'), join(badCritique, 'desktop.png'));

  await assert.rejects(
    () => compareOpening(browser, badCritique, makeLiveRun('bad-abs'), [], {}),
    /Missing or invalid critique key/
  );

  const prevCwd = process.cwd();
  try {
    process.chdir(badCritiqueParent);
    await assert.rejects(
      () => compareOpening(browser, 'critique/01', makeLiveRun('bad-rel'), [], {}),
      /Missing or invalid critique key/
    );
  } finally {
    process.chdir(prevCwd);
  }

  // 4. Failed run (errors.length > 0) and corrupt critique/key.json are both rejected.
  writeFileSync(join(badCritiqueParent, 'redlines.json'), JSON.stringify({
    pass: 'heroes',
    critiqueKey: { '01': 'a' },
    errors: ['concept-a: clipped'],
  }));
  await assert.rejects(
    () => compareOpening(browser, badCritique, makeLiveRun('bad-errors'), [], {}),
    /Missing or invalid critique key/
  );

  writeFileSync(join(badCritiqueParent, 'redlines.json'), JSON.stringify({
    pass: 'heroes',
    critiqueKey: { '01': 'a' },
    errors: [],
  }));
  writeFileSync(join(badCritiqueParent, 'critique', 'key.json'), '{not valid json');
  await assert.rejects(
    () => compareOpening(browser, badCritique, makeLiveRun('bad-keyjson'), [], {}),
    /Missing or invalid critique key/
  );

  // 5. spec-board folder without redlines.json is rejected; valid spec-board redlines.json passes.
  const specDir = join(dir, 'spec-board-run');
  mkdirSync(specDir);
  copyFileSync(join(samples, 'phone.png'), join(specDir, 'spec-mobile.png'));
  copyFileSync(join(samples, 'desktop.png'), join(specDir, 'spec-hero.png'));

  await assert.rejects(
    () => compareOpening(browser, specDir, makeLiveRun('spec-missing'), [], {}),
    /Missing redlines\.json for spec-board reference/
  );

  writeFileSync(join(specDir, 'redlines.json'), JSON.stringify({ pass: 'spec-board', errors: ['failed'] }));
  await assert.rejects(
    () => compareOpening(browser, specDir, makeLiveRun('spec-failed'), [], {}),
    /Invalid or failed reference run/
  );

  writeFileSync(join(specDir, 'redlines.json'), JSON.stringify({ pass: 'spec-board', errors: [] }));
  assert.deepEqual(
    await compareOpening(browser, specDir, makeLiveRun('spec-ok'), [], {}),
    ['phone.png', 'desktop.png']
  );
});

// ---------------------------------------------------------------------------
// R11 · scripts/lib/scenes.mjs
// ---------------------------------------------------------------------------

test('R11: below-fold sticky scene passes with html/body overflow-x:hidden while genuinely clipped child fails', async t => {
  const dir = workspace(t);
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 420, height: 600 } });

  const markup = (rootCss, wrapClip = false) => `<!doctype html>
    <style>${rootCss} body{margin:0} .spacer{height:1200px}
    section{height:1200px} .sticky{position:sticky;top:0;height:600px;background:#111;color:#fff}
    .box{width:120px;height:60px;background:#fd502f}
    ${wrapClip ? '.clip{overflow:hidden;height:0}' : ''}</style>
    <div class="spacer">Opening</div>
    <section data-qa-scene><div class="sticky">${wrapClip ? '<div class="clip"><div class="box">Move</div></div>' : '<div class="box">Move</div>'}</div></section>
    <div class="spacer">Footer</div>
    <script>onscroll=()=>{
      const p=Math.min(1,Math.max(0,(scrollY-1200)/600));
      document.querySelector('.box').style.transform='translateY('+Math.round(p*240)+'px)';
    }</script>`;

  // html { height: 100%; overflow-x: hidden; }
  await page.setContent(markup('html{height:100%;overflow-x:hidden}'));
  const htmlRes = await captureScenes(page, dir, 'html-ox', { required: true });
  assert.deepEqual(htmlRes.issues, []);
  assert.ok(htmlRes.tracks[0].visibleForward > 0);
  assert.ok(htmlRes.tracks[0].visibleReverse > 0);

  // body { height: 100%; overflow-x: hidden; } with default html
  await page.setContent(markup('body{height:100%;overflow-x:hidden}'));
  const bodyRes = await captureScenes(page, dir, 'body-ox', { required: true });
  assert.deepEqual(bodyRes.issues, []);
  assert.ok(bodyRes.tracks[0].visibleForward > 0);
  assert.ok(bodyRes.tracks[0].visibleReverse > 0);

  // Genuine ancestor clip inside the scene still fails.
  await page.setContent(markup('html{height:100%;overflow-x:hidden}', true));
  const clipped = await captureScenes(page, dir, 'clipped', { required: true });
  assert.equal(clipped.tracks[0].visibleForward, 0);
  assert.match(clipped.issues.join(), /outside the viewport/);
});

test('R11: touch [data-sc-pan] and visible [data-qa-renderer] emit manual-review notes with required:true while hidden/undeclared fail', async t => {
  const dir = workspace(t);
  const browser = await launch();
  t.after(() => browser.close());

  // Phone touch [data-sc-pan] with required: true
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.setContent(`<style>body{margin:0}section{height:1688px}</style>
    <section data-qa-scene data-sc-pan><div data-sc-rail>Swipe gallery</div></section>`);
  const panRes = await captureScenes(phone, dir, 'm-pan', { required: true });
  assert.equal(panRes.tracks[0].pan, true);
  assert.deepEqual(panRes.issues, []);
  assert.match(panRes.notes.join(), /Manual review pending/);
  await phone.close();

  // Desktop visible <canvas data-qa-renderer> with required: true
  const page = await browser.newPage({ viewport: { width: 420, height: 600 } });
  await page.setContent(`<style>body{margin:0}section{height:1200px}</style>
    <section data-qa-scene><canvas data-qa-renderer width="300" height="200" style="display:block;background:#222"></canvas></section>`);
  const canvasRes = await captureScenes(page, dir, 'd-canvas', { required: true });
  assert.equal(canvasRes.tracks[0].canvas, true);
  assert.deepEqual(canvasRes.issues, []);
  assert.match(canvasRes.notes.join(), /Manual review pending/);

  // Hidden <canvas data-qa-renderer> still fails with required: true
  await page.setContent(`<style>body{margin:0}section{height:1200px}</style>
    <section data-qa-scene><canvas data-qa-renderer width="300" height="200" style="display:none"></canvas></section>`);
  const hiddenCanvas = await captureScenes(page, dir, 'd-hidden', { required: true });
  assert.equal(hiddenCanvas.tracks[0].canvas, false);
  assert.match(hiddenCanvas.issues.join(), /No scene-local rendered change/);

  // Undeclared <canvas> (no data-qa-renderer) still fails with required: true
  await page.setContent(`<style>body{margin:0}section{height:1200px}</style>
    <section data-qa-scene><canvas width="300" height="200" style="display:block"></canvas></section>`);
  const undeclared = await captureScenes(page, dir, 'd-undeclared', { required: true });
  assert.equal(undeclared.tracks[0].canvas, false);
  assert.match(undeclared.issues.join(), /No scene-local rendered change/);
});

test('R11: reversible 600ms CSS transition scene passes required:true and autonomous spinner is flagged when required:false', async t => {
  const dir = workspace(t);
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 420, height: 600 } });

  // Reversible 600ms CSS transition scene (previously failed 420ms settle timeout)
  await page.setContent(`<style>body{margin:0}section{height:1200px}
    .stage{position:sticky;top:0;height:600px;display:grid;place-items:center}
    .card{width:140px;height:80px;background:#1d3535;color:white;
      transform:translateY(0px);opacity:1;transition:transform 600ms ease,opacity 600ms ease}
    .card.mid{transform:translateY(90px);opacity:.65}
    .card.end{transform:translateY(180px);opacity:.35}</style>
    <section data-qa-scene><div class="stage"><div class="card">Chapter</div></div></section>
    <script>const card=document.querySelector('.card');
    onscroll=()=>{
      card.classList.toggle('mid', scrollY>=150 && scrollY<350);
      card.classList.toggle('end', scrollY>=350);
    }</script>`);
  const trans = await captureScenes(page, dir, 'd-trans', { required: true });
  assert.deepEqual(trans.issues, []);
  assert.deepEqual(trans.tracks[0].mismatches, []);
  assert.equal(trans.tracks[0].restored, true);

  // Autonomous CSS spinner on directions board (required: false) is flagged as non-stationary.
  await page.setContent(`<style>body{margin:0}section{height:1200px}
    .stage{position:sticky;top:0;height:600px;display:grid;place-items:center}
    @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
    .spinner{width:80px;height:80px;background:#c0392b;animation:spin 1.2s linear infinite}</style>
    <section data-qa-scene><div class="stage"><div class="spinner"></div></div></section>`);
  const spin = await captureScenes(page, dir, 'd-spin', { required: false });
  assert.equal(spin.tracks[0].stationary, false);
  assert.match(spin.issues.join(), /Motion continues at rest/);
});

// ---------------------------------------------------------------------------
// R12 · scripts/lib/sequence.mjs
// ---------------------------------------------------------------------------

test('R12: failed initial goto on sheet() does not poison idleProof or mask the error, and scroll-driven animations settle early', async t => {
  const dir = workspace(t);
  const browser = await launch();
  t.after(() => browser.close());

  // Create a valid PNG file for sheet().
  const samplePage = await browser.newPage({ viewport: { width: 40, height: 40 } });
  await samplePage.setContent('<body style="margin:0;background:teal"></body>');
  await samplePage.screenshot({ path: join(dir, 'sample.png') });
  await samplePage.close();

  // Simulate a failed initial goto on the first proof page.
  const origNewPage = browser.newPage.bind(browser);
  let poisonedOnce = false;
  browser.newPage = async (...args) => {
    const p = await origNewPage(...args);
    if (!poisonedOnce) {
      poisonedOnce = true;
      p.goto = async () => { throw new Error('simulated goto failure'); };
    }
    return p;
  };
  try {
    await assert.rejects(
      () => sheet(browser, dir, 'failed.png', [{ file: 'sample.png', label: 'A', width: 40 }], 1, 1),
      /simulated goto failure/
    );
  } finally {
    browser.newPage = origNewPage;
  }

  // Subsequent sheet() on the SAME browser must succeed with a fresh proof page.
  await sheet(browser, dir, 'recovered.png', [{ file: 'sample.png', label: 'A', width: 40 }], 1, 1);
  assert.ok(readFileSync(join(dir, 'recovered.png')).length > 100);

  // Scroll-driven animation (ScrollTimeline) settles early instead of stalling for 680ms per stop.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const makeScrollDoc = (css) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{margin:0}main{height:3400px}${css}</style>
    <div class="bar"></div><main><h1>Scroll test</h1></main>`;

  await page.setContent(makeScrollDoc(`
    @keyframes progress{from{transform:scaleX(.1)}to{transform:scaleX(1)}}
    .bar{position:fixed;top:0;left:0;width:100%;height:8px;background:navy;transform-origin:0 50%;
      animation:progress linear both;animation-timeline:scroll()}`));
  const scrollDriven = await page.evaluate(() => {
    const anims = document.getAnimations();
    return { count: anims.length, nonDocument: anims.some(a => a.timeline && a.timeline !== document.timeline) };
  });
  assert.ok(scrollDriven.count >= 1 && scrollDriven.nonDocument, 'Expected a ScrollTimeline animation');

  const t0 = performance.now();
  const res = await sequence(page, dir, 'scroll-driven');
  const elapsedScrollDriven = performance.now() - t0;
  const nonZeroStops = res.frames.length - 1;
  assert.ok(nonZeroStops >= 3);
  // Each non-zero stop should settle around ~360-440ms rather than stalling the full 680ms.
  // Compare against an active finite document.timeline animation to keep the assertion machine-independent.
  await page.setContent(makeScrollDoc(`
    @keyframes slow{from{opacity:.5}to{opacity:1}}
    .bar{position:fixed;top:0;left:0;width:100%;height:8px;background:navy;animation:slow 10s linear 1}`));
  const t1 = performance.now();
  await sequence(page, dir, 'doc-timeline');
  const elapsedDocTimeline = performance.now() - t1;
  assert.ok(
    elapsedScrollDriven < elapsedDocTimeline - 400,
    `Expected scroll-driven sequence (${Math.round(elapsedScrollDriven)}ms) to finish noticeably faster than stalled document.timeline sequence (${Math.round(elapsedDocTimeline)}ms)`
  );
  await page.close();
});

// ---------------------------------------------------------------------------
// R13 · scripts/lib/studies.mjs
// ---------------------------------------------------------------------------

test('R13: compact directions passes, multi-screen sequence with opening focus fails, and single-view + reference sequence pass', t => {
  const dir = workspace(t);

  // 1. Compact 1100px-tall directions study (900px hero + 200px [data-study-focus]) passes.
  const pages = join(dir, '_work', 'directions');
  mkdirSync(pages, { recursive: true });
  for (const [id, bg] of Object.entries({ a: '#3d1c5a', b: '#0d4f4f', c: '#6a1b1b' })) {
    writeFileSync(join(pages, id + '.html'), `<!doctype html>
      <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Compact ${id}</title>
      <style>body{margin:0}header{display:flow-root;height:900px;background:${bg};color:white}
      @media(max-width:500px){header{height:844px}}
      section{display:flow-root;height:200px;background:#f4f1ea;color:#111}
      button{padding:16px}</style>
      <header><h1>Study ${id.toUpperCase()}</h1><p data-hero-detail>Compact format</p><button data-hero-cta>View ${id}</button></header>
      <section data-study-focus><h2>Decision ${id}</h2><p>Compact second band</p></section>`);
  }
  const compact = runRender(pages);
  assert.equal(compact.studies['a-d'].height, 1100);
  assert.equal(compact.studies['a-d'].focus.y, 200);
  assert.equal(compact.studies['a-d'].focus.markerY, 900);

  // 2. Multi-screen sequence.html with [data-study-focus] on opening <h1> fails.
  const badSeq = join(dir, 'sequence.html');
  writeFileSync(badSeq, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{margin:0}header{display:flow-root;height:100svh}section{height:1200px}</style>
    <article data-sequence="bad"><header><h1 data-study-focus>Opening title</h1></header><section><p>Later</p></section></article>`);
  assert.throws(
    () => runRender(badSeq),
    error => {
      assert.match(error.stderr, /study focus must be below the opening/);
      return true;
    }
  );

  // 3. Single-view sequence.html (maxScroll === 0) still passes.
  const singleSeq = join(dir, 'single', 'sequence.html');
  mkdirSync(dirname(singleSeq), { recursive: true });
  writeFileSync(singleSeq, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{margin:0}</style>
    <article data-sequence="one"><h1 data-study-focus>Single view</h1></article>`);
  const single = runRender(singleSeq);
  assert.equal(single.artboards['one-d'].focus.y, 0);

  // 4. references/label/sequence.html still passes.
  const refLabel = resolve(here, '..', 'references', 'label', 'sequence.html');
  const labelOut = join(dir, 'label-boards');
  const label = runRender(refLabel, ['--out', labelOut]);
  assert.ok(existsSync(label.comparison));
  assert.ok(label.artboards['label-d'].focus.y > 0);
});
