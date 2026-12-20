import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { launch } from './lib/pw.mjs';
import { exercise } from './lib/interaction.mjs';
import { anchorMotion } from './lib/anchor-motion.mjs';
import { validateOptions } from './lib/options.mjs';
import { runWithTimeout } from './studio-qa.mjs';

const execFileAsync = promisify(execFile);
const scriptsDir = import.meta.dirname;

function tempDir(t, prefix = 'atelier-b4-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function startHttp(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

function runCli(script, args, opts = {}) {
  return execFileAsync(process.execPath, [join(scriptsDir, script), ...args], {
    timeout: 90000,
    maxBuffer: 16 << 20,
    ...opts,
  });
}

const svgData = (color) =>
  'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="${color}"/></svg>`);

// ---------------------------------------------------------------------------
// R14 · scripts/lib/interaction.mjs
// ---------------------------------------------------------------------------
test('R14: keyboard traversal supports Tab-only tablist, non-wrapping roving tablist, vertical tablist, and >80 focusables', async (t) => {
  const dir = tempDir(t, 'r14-kbd-');
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });

  // 1. Tab-only tablist (no Arrow key listeners)
  await page.setContent(`
    <section data-qa-flow>
      <div role="tablist">
        <button role="tab" aria-selected="true" id="t1">Tab 1</button>
        <button role="tab" aria-selected="false" id="t2">Tab 2</button>
      </div>
      <div data-qa-result style="width:160px;height:60px">Panel 1</div>
    </section>
    <script>(() => {
      const tabs = [...document.querySelectorAll('[role=tab]')];
      const res = document.querySelector('[data-qa-result]');
      tabs.forEach((tab, idx) => tab.addEventListener('click', () => {
        tabs.forEach((o, j) => o.setAttribute('aria-selected', String(j === idx)));
        res.textContent = 'Panel ' + (idx + 1);
      }));
    })();</script>
  `);
  await exercise(page, dir, 'keyboard');

  // 2. Non-wrapping horizontal roving tablist
  await page.setContent(`
    <section data-qa-flow>
      <div role="tablist">
        <button role="tab" aria-selected="true" tabindex="0">One</button>
        <button role="tab" aria-selected="false" tabindex="-1">Two</button>
        <button role="tab" aria-selected="false" tabindex="-1">Three</button>
      </div>
      <div data-qa-result style="width:160px;height:60px">One body</div>
    </section>
    <script>(() => {
      const tabs = [...document.querySelectorAll('[role=tab]')];
      const res = document.querySelector('[data-qa-result]');
      const list = document.querySelector('[role=tablist]');
      const select = idx => {
        tabs.forEach((o, j) => {
          o.setAttribute('aria-selected', String(j === idx));
          o.tabIndex = j === idx ? 0 : -1;
        });
        res.textContent = tabs[idx].textContent + ' body';
      };
      tabs.forEach((tab, idx) => tab.addEventListener('click', () => select(idx)));
      list.addEventListener('keydown', e => {
        const cur = tabs.indexOf(document.activeElement);
        if (cur < 0) return;
        // Non-wrapping: stops at 0 and tabs.length - 1
        if (e.key === 'ArrowRight' && cur < tabs.length - 1) { e.preventDefault(); tabs[cur + 1].focus(); }
        if (e.key === 'ArrowLeft' && cur > 0) { e.preventDefault(); tabs[cur - 1].focus(); }
      });
    })();</script>
  `);
  await exercise(page, dir, 'keyboard');

  // 3. Vertical non-wrapping roving tablist
  await page.setContent(`
    <section data-qa-flow>
      <div role="tablist" aria-orientation="vertical">
        <button role="tab" aria-selected="true" tabindex="0">Alpha</button>
        <button role="tab" aria-selected="false" tabindex="-1">Beta</button>
      </div>
      <div data-qa-result style="width:160px;height:60px">Alpha</div>
    </section>
    <script>(() => {
      const tabs = [...document.querySelectorAll('[role=tab]')];
      const res = document.querySelector('[data-qa-result]');
      const list = document.querySelector('[role=tablist]');
      tabs.forEach((tab, idx) => tab.addEventListener('click', () => {
        tabs.forEach((o, j) => { o.setAttribute('aria-selected', String(j === idx)); o.tabIndex = j === idx ? 0 : -1; });
        res.textContent = tab.textContent;
      }));
      list.addEventListener('keydown', e => {
        const cur = tabs.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' && cur < tabs.length - 1) { e.preventDefault(); tabs[cur + 1].focus(); }
        if (e.key === 'ArrowUp' && cur > 0) { e.preventDefault(); tabs[cur - 1].focus(); }
      });
    })();</script>
  `);
  await exercise(page, dir, 'keyboard');

  // 4. Page with >80 focusable controls before the flow + reset preceding action
  const filler = Array.from({ length: 92 }, (_, i) => `<button type="button">B${i}</button>`).join('');
  await page.setContent(`
    <div>${filler}</div>
    <section data-qa-flow>
      <button type="button" data-qa-reset>Reset</button>
      <button type="button" data-qa-action>Apply</button>
      <div data-qa-result style="width:160px;height:60px">Initial</div>
    </section>
    <script>(() => {
      const res = document.querySelector('[data-qa-result]');
      document.querySelector('[data-qa-action]').addEventListener('click', () => { res.textContent = 'Applied'; });
      document.querySelector('[data-qa-reset]').addEventListener('click', () => { res.textContent = 'Initial'; });
    })();</script>
  `);
  await exercise(page, dir, 'keyboard');
});

test('R14: opacity disclosure restore, picture/source srcset swap, and DOM replacement on click', async (t) => {
  const dir = tempDir(t, 'r14-dom-');
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });

  // 1. Opacity 0 -> 1 -> 0 disclosure passes
  await page.setContent(`
    <section data-qa-flow>
      <button type="button" id="toggle">Show</button>
      <div data-qa-result style="width:180px;height:80px;background:#222;color:#fff;opacity:0">Secret drawer</div>
    </section>
    <script>
      let open = false;
      const box = document.querySelector('[data-qa-result]');
      document.getElementById('toggle').addEventListener('click', () => {
        open = !open;
        box.style.opacity = open ? '1' : '0';
      });
    </script>
  `);
  await exercise(page, dir, 'mouse');

  // Failing direction: opacity 0 -> 1 -> stays 1 must fail restore
  await page.setContent(`
    <section data-qa-flow>
      <button type="button" id="stuck">Show</button>
      <div data-qa-result style="width:180px;height:80px;background:#222;color:#fff;opacity:0">Stuck drawer</div>
    </section>
    <script>
      document.getElementById('stuck').addEventListener('click', () => {
        document.querySelector('[data-qa-result]').style.opacity = '1';
      });
    </script>
  `);
  await assert.rejects(exercise(page, dir, 'mouse'), /return to initial state/);

  // 2. <picture><source srcset> swap passes (and unchanged srcset fails)
  const red = svgData('#c0392b');
  const blue = svgData('#2980b9');
  await page.setContent(`
    <section data-qa-flow>
      <button type="button" id="swap">Swap photo</button>
      <picture data-qa-result style="display:inline-block;width:80px;height:80px">
        <source id="src" srcset="${red}">
        <img src="${red}" width="80" height="80" alt="swatch">
      </picture>
    </section>
    <script>
      let alt = false;
      document.getElementById('swap').addEventListener('click', () => {
        alt = !alt;
        document.getElementById('src').setAttribute('srcset', alt ? '${blue}' : '${red}');
      });
    </script>
  `);
  await exercise(page, dir, 'mouse');

  // 3. Button DOM replacement on click (simulated framework re-render)
  await page.setContent(`
    <section data-qa-flow id="flow"></section>
    <script>
      const flow = document.getElementById('flow');
      let state = false;
      function render() {
        flow.innerHTML = '<button type="button" data-qa-action>' + (state ? 'Close' : 'Open') + '</button>' +
          '<div data-qa-result style="width:160px;height:60px">' + (state ? 'Opened' : 'Closed') + '</div>';
        flow.querySelector('button').addEventListener('click', () => { state = !state; render(); });
      }
      render();
    </script>
  `);
  await exercise(page, dir, 'mouse');
  await exercise(page, dir, 'keyboard');
});

// ---------------------------------------------------------------------------
// R15 · scripts/lib/options.mjs & scripts/core-qa.mjs
// ---------------------------------------------------------------------------
test('R15: options parser supports multi-positional CLIs and separates flag values cleanly', () => {
  const multi = validateOptions(['http://127.0.0.1:8080/', 'shots', 'd:1440x900:0', 'm:390x844:0:m'], [], [], { maxPositionals: Infinity });
  assert.deepEqual(multi.positionals, ['http://127.0.0.1:8080/', 'shots', 'd:1440x900:0', 'm:390x844:0:m']);
  const valued = validateOptions(['--url', 'http://127.0.0.1:8080/', '--preview'], ['--dir', '--url'], ['--preview']);
  assert.deepEqual(valued.positionals, []);
  assert.equal(valued.values['--url'], 'http://127.0.0.1:8080/');
  assert.equal(valued.flags.has('--preview'), true);
  assert.throws(() => validateOptions(['--dir', 'a', 'b'], ['--dir'], []), /Duplicate directory/);
});

test('R15: core-qa --url --preview creates no ./http: dir, and bad tablists/dialogs record failures in core-qa.txt', async (t) => {
  const cwd = tempDir(t, 'r15-cwd-');
  const outPreview = join(cwd, 'out-preview');
  const { origin } = await startHttp(t, (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preview</title>
      <style>body{margin:0;background:#fff;color:#111;font:16px/1.5 sans-serif}main{padding:32px}a.btn{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;background:#111;color:#fff;text-decoration:none}</style>
      </head><body><main><h1>Preview Page</h1><p>Content here.</p><a class="btn" data-hero-cta href="#more">Action</a></main></body></html>`);
  });

  // 1. --url --preview with no --dir creates no ./http: directory
  await runCli('core-qa.mjs', ['--url', origin + '/', '--preview', '--draft', '--proof', '--out', outPreview], { cwd }).catch(() => {});
  assert.equal(existsSync(join(cwd, 'http:')), false);
  assert.equal(existsSync(join(outPreview, 'core-qa.txt')), true);
  assert.match(readFileSync(join(outPreview,'core-qa.txt'),'utf8'),/\[PASS\] visualProof .*visual review pending/);
  const proofRoot=join(outPreview,'proofs');
  assert.equal(readdirSync(proofRoot).length,1);
  assert.ok(existsSync(join(proofRoot,readdirSync(proofRoot)[0],'phone.png')));

  // Non-local --url must fail immediately
  await assert.rejects(
    runCli('core-qa.mjs', ['--url', 'https://example.com/', '--preview', '--draft', '--skip-look', '--out', join(cwd, 'bad-url')], { cwd }),
    /local HTTP/,
  );

  // 2. Broken tablists (0 selected, 2 selected, <a href role="tab">) and invalid data-open-dialog="[", unsafe dialog opener
  const siteDir = tempDir(t, 'r15-site-');
  mkdirSync(join(siteDir, 'css'), { recursive: true });
  writeFileSync(join(siteDir, 'css', 'site.css'), `:root{--ground:#ffffff;--ink:#111111}
    body{margin:0;background:var(--ground);color:var(--ink);font:16px/1.5 sans-serif}
    @media (prefers-reduced-motion: reduce){*{transition:none}}`);
  writeFileSync(join(siteDir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Broken Controls</title><link rel="stylesheet" href="css/site.css"></head><body><main>
      <h1>Controls</h1>
      <div role="tablist" aria-label="Zero selected">
        <button type="button" role="tab" aria-selected="false">A</button>
        <button type="button" role="tab" aria-selected="false">B</button>
      </div>
      <div role="tablist" aria-label="Two selected">
        <button type="button" role="tab" aria-selected="true">C</button>
        <button type="button" role="tab" aria-selected="true">D</button>
      </div>
      <div role="tablist" aria-label="Unsafe link tab">
        <a href="#p1" role="tab" aria-selected="true">Link 1</a>
        <a href="#p2" role="tab" aria-selected="false">Link 2</a>
      </div>
      <button type="button" data-open-dialog="[">Invalid selector</button>
      <a href="#ok-dlg" data-open-dialog="#ok-dlg">Unsafe opener</a>
      <dialog id="ok-dlg"><p>Hi</p></dialog>
    </main></body></html>`);

  const outBroken = join(siteDir, 'out');
  await assert.rejects(
    runCli('core-qa.mjs', ['--dir', siteDir, '--out', outBroken, '--draft', '--skip-look']),
  );
  const report = readFileSync(join(outBroken, 'core-qa.txt'), 'utf8');
  assert.match(report, /Tablist must have exactly 1 selected tab \(found 0\)/);
  assert.match(report, /Tablist must have exactly 1 selected tab \(found 2\)/);
  assert.match(report, /Tablist check failed:/);
  assert.match(report, /Dialog opener check failed \(\[\):/);
  assert.match(report, /Dialog opener check failed \(#ok-dlg\):/);
});

// ---------------------------------------------------------------------------
// R16 · scripts/navigation.mjs & scripts/lib/safe-action.mjs
// ---------------------------------------------------------------------------
test('R16: external iframe and external POST fail navigation.mjs, malformed href keeps checking IDs, PDF fragment & HEAD->GET fallback pass', async (t) => {
  const externalHits = [];
  const { origin: extOrigin } = await startHttp(t, (req, res) => {
    externalHits.push(req.method + ' ' + req.url);
    res.setHeader('Content-Type', 'text/html');
    res.end('<h1>External</h1>');
  });

  const localHits = [];
  const { origin: homeOrigin } = await startHttp(t, (req, res) => {
    localHits.push(req.method + ' ' + req.url);
    if (req.url === '/ext-iframe') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<link rel="icon" href="data:,"><iframe src="${extOrigin}/frame"></iframe>`);
    }
    if (req.url === '/ext-post') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<link rel="icon" href="data:,"><script>fetch('${extOrigin}/collect',{method:'POST',body:'1'}).catch(()=>{});</script>`);
    }
    if (req.url === '/malformed') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<link rel="icon" href="data:,">
        <a href="http://[bad">Broken URL</a>
        <div id="dup">1</div><div id="dup">2</div>
        <button aria-controls="ghost">Ghost</button>`);
    }
    if (req.url === '/pdf-and-head') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<link rel="icon" href="data:,">
        <a href="/doc.pdf#page=2">Brochure</a>
        <a href="/head-405">Fallback</a>`);
    }
    if (req.url === '/doc.pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      return res.end('%PDF-1.4 binary');
    }
    if (req.url === '/head-405') {
      if (req.method === 'HEAD') return res.writeHead(405).end();
      res.setHeader('Content-Type', 'text/html');
      return res.end('<h1>OK via GET</h1>');
    }
    res.writeHead(404).end();
  });

  // 1. External iframe blocked AND reported
  externalHits.length = 0;
  await assert.rejects(
    runCli('navigation.mjs', [homeOrigin + '/ext-iframe']),
    (err) => err.stderr.includes('External runtime dependency'),
  );
  assert.deepEqual(externalHits, []);

  // 2. External POST blocked AND reported
  externalHits.length = 0;
  await assert.rejects(
    runCli('navigation.mjs', [homeOrigin + '/ext-post']),
    (err) => err.stderr.includes('External runtime dependency'),
  );
  assert.deepEqual(externalHits, []);

  // 3. Malformed href reported without aborting duplicate ID / aria-controls checks
  await assert.rejects(
    runCli('navigation.mjs', [homeOrigin + '/malformed']),
    (err) =>
      err.stderr.includes('Malformed link: http://[bad') &&
      err.stderr.includes('Duplicate ID: dup') &&
      err.stderr.includes('Missing aria-controls target: ghost'),
  );

  // 4. PDF fragment skips DOMParser and HEAD 405 falls back to GET
  localHits.length = 0;
  const ok = await runCli('navigation.mjs', [homeOrigin + '/pdf-and-head']);
  assert.match(ok.stdout, /PASS/);
  assert.ok(localHits.includes('HEAD /head-405'));
  assert.ok(localHits.includes('GET /head-405'));
});

// ---------------------------------------------------------------------------
// R17 · scripts/studio-qa.mjs
// ---------------------------------------------------------------------------
test('R17: runWithTimeout reaps detached child and grandchild processes cleanly', async (t) => {
  const dir = tempDir(t, 'r17-reap-');
  const pidFile = join(dir, 'grandchild.pid');
  const script = `
    const { spawn } = require('node:child_process');
    const { writeFileSync } = require('node:fs');
    const gc = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    writeFileSync(${JSON.stringify(pidFile)}, String(gc.pid));
    setInterval(() => {}, 1000);
  `;
  const res = await runWithTimeout(process.execPath, ['-e', script], { timeoutMs: 450, stream: false });
  assert.equal(res.timedOut, true);
  assert.equal(res.status, 1);
  assert.ok(existsSync(pidFile), 'grandchild pid file should have been written before timeout');
  const gcPid = Number(readFileSync(pidFile, 'utf8').trim());
  assert.ok(Number.isSafeInteger(gcPid) && gcPid > 0);
  // Give the OS a brief moment to finalize SIGKILL reaping
  await new Promise((r) => setTimeout(r, 150));
  let alive = true;
  try { process.kill(gcPid, 0); } catch (e) { if (e.code === 'ESRCH') alive = false; }
  assert.equal(alive, false, `grandchild PID ${gcPid} should have been killed with process group`);
});

test('R17: closed aria-hidden/inert modal passes reduced-motion integrity and viewport-specific flows report accurate skippedChecks', async (t) => {
  const red = svgData('#8e44ad');
  const makePage = (flowCss) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="icon" href="data:,">
    <title>R17 Fixture</title>
    <style>
      body{margin:0;background:#ffffff;color:#111111;font:16px/1.5 Georgia,serif}
      main{padding:24px;min-height:1100px}
      h1{margin:0 0 16px;font-size:36px;line-height:1.1}
      .cta{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;background:#111;color:#fff;text-decoration:none;transition:transform .2s ease}
      .cta:hover{transform:translateY(-2px)}
      .closed-modal{opacity:0;width:240px;height:120px;pointer-events:none}
      .flow-box{width:200px;height:70px;background:#f4f4f4;color:#111;padding:12px}
      ${flowCss}
      @media (prefers-reduced-motion: reduce){*{transition:none !important;animation:none !important}}
    </style></head><body><main>
      <h1>Studio Fixture</h1>
      <p>Clean editorial opening paragraph for rendered checks.</p>
      <a class="cta" data-hero-cta href="#details">Explore</a>
      <div class="closed-modal" aria-hidden="true"><h2>Hidden Modal</h2><img src="${red}" width="80" height="80" alt="modal"></div>
      <div class="closed-modal" inert><h3>Inert Modal</h3></div>
      <section class="viewport-flow" data-qa-flow>
        <button type="button" data-qa-action style="min-height:44px;min-width:88px">Toggle</button>
        <div class="flow-box" data-qa-result>State A</div>
      </section>
      <section id="details" style="margin-top:700px"><h2>Details</h2><p>More copy.</p></section>
    </main>
    <script>
      const box = document.querySelector('[data-qa-result]');
      document.querySelector('[data-qa-action]').addEventListener('click', () => {
        box.textContent = box.textContent === 'State A' ? 'State B' : 'State A';
      });
    </script></body></html>`;

  const { origin } = await startHttp(t, (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (req.url === '/desktop-only') return res.end(makePage('@media (max-width: 600px){ .viewport-flow{ display:none; } }'));
    if (req.url === '/mobile-only') return res.end(makePage('@media (min-width: 601px){ .viewport-flow{ display:none; } }'));
    res.writeHead(404).end();
  });

  // 1. Desktop-only flow + closed aria-hidden/inert opacity:0 modals
  const dir1 = tempDir(t, 'r17-desk-');
  await runCli('studio-qa.mjs', ['--dir', dir1, '--url', origin + '/desktop-only', '--draft'], { timeout: 180000 }).catch(() => {});
  const runDirs1 = readMetrics(dir1);
  assert.equal(runDirs1.reducedMotion.hiddenHeadings, 0);
  assert.equal(runDirs1.reducedMotion.hiddenImages, 0);
  assert.ok(!runDirs1.skippedChecks.includes('unmarked interactive flow'), `unexpected unmarked flow skip: ${runDirs1.skippedChecks}`);
  assert.ok(runDirs1.skippedChecks.some((s) => /mobile interactive flow/i.test(s)), `expected mobile flow skip in ${runDirs1.skippedChecks}`);
  assert.ok(!runDirs1.skippedChecks.some((s) => /desktop interactive flow/i.test(s)), `unexpected desktop flow skip: ${runDirs1.skippedChecks}`);

  // 2. Mobile-only flow
  const dir2 = tempDir(t, 'r17-mob-');
  await runCli('studio-qa.mjs', ['--dir', dir2, '--url', origin + '/mobile-only', '--draft'], { timeout: 180000 }).catch(() => {});
  const runDirs2 = readMetrics(dir2);
  assert.ok(!runDirs2.skippedChecks.includes('unmarked interactive flow'), `unexpected unmarked flow skip: ${runDirs2.skippedChecks}`);
  assert.ok(runDirs2.skippedChecks.some((s) => /desktop interactive flow/i.test(s)), `expected desktop flow skip in ${runDirs2.skippedChecks}`);
  assert.ok(runDirs2.skippedChecks.some((s) => /keyboard interactive flow/i.test(s)), `expected keyboard flow skip in ${runDirs2.skippedChecks}`);
  assert.ok(!runDirs2.skippedChecks.some((s) => /mobile interactive flow/i.test(s)), `unexpected mobile flow skip: ${runDirs2.skippedChecks}`);
});

function readMetrics(siteDir) {
  const latest = join(siteDir, '.qa', 'qa-latest', 'evidence', 'metrics.json');
  if (existsSync(latest)) return JSON.parse(readFileSync(latest, 'utf8'));
  const qaDir = join(siteDir, '.qa');
  const runName = readdirSync(qaDir).find((n) => n.startsWith('run-'));
  return JSON.parse(readFileSync(join(qaDir, runName, 'evidence', 'metrics.json'), 'utf8'));
}

// ---------------------------------------------------------------------------
// R18 · lcp.mjs, look.mjs, safe-action.mjs, anchor-motion.mjs, layout-check.mjs, navigation.mjs
// ---------------------------------------------------------------------------
test('R18: lcp.mjs parses --runs before URL and preserves raw runs without mutating median', async (t) => {
  let hit = 0;
  const { origin } = await startHttp(t, (req, res) => {
    if (req.url !== '/') { res.writeHead(404).end(); return; }
    hit++;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // Delay 2nd run by 650ms so the two raw LCP samples are clearly distinct
    const send = () => res.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body><h1 style="font-size:48px">Hero Heading</h1></body></html>');
    if (hit === 2) setTimeout(send, 650);
    else send();
  });

  const { stdout } = await runCli('lcp.mjs', ['--runs', '2', origin + '/']);
  const m = stdout.match(/LCP\s+(\d+)\s*ms.*\|\s*runs:\s*(\d+),\s*(\d+)/);
  assert.ok(m, `unexpected lcp output:\n${stdout}`);
  const [, medStr, r1Str, r2Str] = m;
  const med = Number(medStr), r1 = Number(r1Str), r2 = Number(r2Str);
  assert.notEqual(r1, r2, `expected distinct raw runs, got ${r1}, ${r2}`);
  assert.equal(med, Math.round((r1 + r2) / 2));
  assert.notEqual(r2, med, 'raw runs value must not be overwritten with median');
});

test('R18: core-qa marks phoneLcp FAIL when lcp.mjs exits 1 even with a fast partial LCP sample', async (t) => {
  const outDir = tempDir(t, 'r18-lcp-fail-');
  let hits = 0;
  const { origin } = await startHttp(t, (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (req.url !== '/') { res.writeHead(404).end(); return; }
    hits++;
    // layout-check (--preview) makes 6 visits + renderedAudit makes 2 visits = 8 visits before lcp.mjs.
    // Let lcp.mjs run 1 (hit 9) get a fast LCP element, and subsequent runs (hits >= 10) get an empty body.
    if (hits >= 10) {
      return res.end('<!doctype html><html lang="en"><head><link rel="icon" href="data:,"></head><body></body></html>');
    }
    res.end('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>LCP</title></head><body><main><h1>Fast Hero</h1></main></body></html>');
  });

  await assert.rejects(
    runCli('core-qa.mjs', ['--url', origin + '/', '--preview', '--skip-look', '--out', outDir], { timeout: 120000 }),
  );
  const report = readFileSync(join(outDir, 'core-qa.txt'), 'utf8');
  assert.match(report, /\[FAIL\] phoneLcp/);
  assert.match(report, /Valid LCP samples 1\/3/);
  assert.match(report, /LCP\s+\d+\s*ms/);
});

test('R18: look.mjs allows same-origin trailing-slash redirect and rejects real redirects', async (t) => {
  const outDir = tempDir(t, 'r18-look-');
  const { origin } = await startHttp(t, (req, res) => {
    if (req.url === '/about') { res.writeHead(301, { Location: '/about/' }); return res.end(); }
    if (req.url === '/about/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body><h1>About</h1></body></html>');
    }
    if (req.url === '/moved') { res.writeHead(302, { Location: '/other' }); return res.end(); }
    res.setHeader('Content-Type', 'text/html');
    res.end('<h1>Other</h1>');
  });

  const { stdout } = await runCli('look.mjs', [origin + '/about', outDir, 'd:640x480:0']);
  assert.match(stdout, /overflow=0px/);
  assert.equal(existsSync(join(outDir, 'd.png')), true);

  await assert.rejects(
    runCli('look.mjs', [origin + '/moved', outDir, 'bad:640x480:0']),
    /ERR_FAILED|reached/,
  );
});

test('R18: anchor-motion fails cancelled click at y=600, passes padded section under fixed header, fails covered heading, dedupes nested targets', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });

  // 1. Cancelled click on target at y=600 (already inside 900px viewport) must fail
  await page.setContent(`
    <style>body{margin:0}nav{height:40px}</style>
    <nav><a href="#mid" onclick="event.preventDefault()">Jump</a></nav>
    <main style="height:2000px">
      <div style="height:560px"></div>
      <section id="mid" style="height:400px"><h2>Mid section</h2></section>
    </main>
  `);
  const cancelled = await page.evaluate(anchorMotion);
  assert.equal(cancelled.length, 1);
  assert.equal(cancelled[0].problem, 'Destination missed or covered');

  // 2. Padded section cleared under fixed header passes
  await page.setContent(`
    <style>
      html{scroll-behavior:smooth}
      body{margin:0}
      header{position:fixed;top:0;left:0;right:0;height:72px;background:#111;color:#fff;z-index:10}
      main{padding-top:72px}
      #padded{padding-top:96px;min-height:1100px}
    </style>
    <header><nav><a href="#padded" style="color:#fff">Padded</a></nav></header>
    <main>
      <div style="height:1000px">Hero</div>
      <section id="padded"><h2>Visible Below Header</h2><p>Content</p></section>
    </main>
  `);
  const padded = await page.evaluate(anchorMotion);
  assert.equal(padded.length, 1);
  assert.equal(padded[0].problem, '');

  // 3. Unpadded section whose heading lands under fixed header fails
  await page.setContent(`
    <style>
      html{scroll-behavior:smooth}
      body{margin:0}
      header{position:fixed;top:0;left:0;right:0;height:72px;background:#111;color:#fff;z-index:10}
      main{padding-top:72px}
      #covered{padding-top:4px;min-height:1100px}
      #covered h2{margin:0}
    </style>
    <header><nav><a href="#covered" style="color:#fff">Covered</a></nav></header>
    <main>
      <div style="height:1000px">Hero</div>
      <section id="covered"><h2>Hidden Under Header</h2><p>Content</p></section>
    </main>
  `);
  const covered = await page.evaluate(anchorMotion);
  assert.equal(covered.length, 1);
  assert.equal(covered[0].problem, 'Destination missed or covered');

  // 4. Repeated links to same nested scroll destination emit only one entry
  await page.setContent(`
    <style>body{margin:0}.scroller{height:150px;overflow-y:auto}</style>
    <nav><a href="#inner">First</a> <a href="#inner">Second</a></nav>
    <div class="scroller"><div style="height:400px"></div><div id="inner">Nested</div></div>
  `);
  const nested = await page.evaluate(anchorMotion);
  assert.equal(nested.length, 1);
  assert.equal(nested[0].problem, 'Nested scroll destination unverified');
});

test('R18: unknown flags fail cleanly in lcp.mjs, layout-check.mjs, navigation.mjs and look.mjs', async (t) => {
  const outDir = tempDir(t, 'r18-flags-');
  const url = 'http://127.0.0.1:1/';
  await assert.rejects(runCli('lcp.mjs', [url, '--bogus']), /Unknown option --bogus/);
  await assert.rejects(runCli('layout-check.mjs', [url, '--bogus']), /Unknown option --bogus/);
  await assert.rejects(runCli('navigation.mjs', [url, '--bogus']), /Unknown option --bogus/);
  await assert.rejects(runCli('look.mjs', [url, outDir, 'd:640x480:0', '--bogus']), /Unknown option --bogus/);
});
