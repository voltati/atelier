// Browser, capture, and gate regression tests migrated from the audit verification harness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { PNG } from 'pngjs';
import { launch } from './lib/pw.mjs';
import { firstScreen } from './lib/first-screen.mjs';
import { exercise } from './lib/interaction.mjs';
import { captureScenes } from './lib/scenes.mjs';
import { compareOpening } from './lib/visual-review.mjs';

const SCRIPTS = import.meta.dirname;
const execFileAsync = promisify(execFile);

function tempDir(t, prefix = 'atelier-audit-browser-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function startHttp(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

function runCli(script, args, opts = {}) {
  return execFileAsync(process.execPath, [join(SCRIPTS, script), ...args], {
    timeout: 120000,
    maxBuffer: 16 << 20,
    ...opts,
  });
}

function findSystemTtf(dir = '/usr/share/fonts') {
  if (!existsSync(dir)) return null;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findSystemTtf(full);
      if (found) return found;
    } else if (/\.ttf$/i.test(entry.name)) {
      return full;
    }
  }
  return null;
}

function readStudioMetrics(siteDir) {
  const latest = join(siteDir, '.qa', 'qa-latest', 'evidence', 'metrics.json');
  if (existsSync(latest)) return JSON.parse(readFileSync(latest, 'utf8'));
  const qaDir = join(siteDir, '.qa');
  const runName = readdirSync(qaDir).find(n => n.startsWith('run-'));
  return JSON.parse(readFileSync(join(qaDir, runName, 'evidence', 'metrics.json'), 'utf8'));
}

function readStudioManifest(siteDir) {
  const latest = join(siteDir, '.qa', 'qa-latest', 'evidence', 'manifest.json');
  if (existsSync(latest)) return JSON.parse(readFileSync(latest, 'utf8'));
  const qaDir = join(siteDir, '.qa');
  const runName = readdirSync(qaDir).find(n => n.startsWith('run-'));
  return JSON.parse(readFileSync(join(qaDir, runName, 'evidence', 'manifest.json'), 'utf8'));
}

test('inspect-ref.mjs: 48-char URL prefix collision keeps distinct screenshots, HTTP 500 excluded, all-error exits 1', async (t) => {
  const dir = tempDir(t, 'audit-inspect-ref-');
  const hits = [];
  const { origin } = await startHttp(t, (req, res) => {
    hits.push(req.url);
    res.writeHead(req.url === '/error' ? 500 : 200, { 'Content-Type': 'text/html' });
    res.end(`<dialog open><button>Accept all</button><button>Reject all</button></dialog>
      <button>Accept offer</button><script>onclick=()=>fetch('/clicked')</script>`);
  });

  const prefix = origin + '/' + 'same'.repeat(12);
  await runCli('inspect-ref.mjs', ['--out', dir, prefix + '1', prefix + '2', origin + '/error'], { cwd: dir });
  const results = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
  assert.equal(results.length, 3);
  assert.equal(hits.includes('/clicked'), false);
  for (const entry of results.slice(0, 2)) {
    assert.ok(entry.obstructed && existsSync(entry.heroPath));
  }
  assert.notEqual(results[0].heroPath, results[1].heroPath);
  assert.ok(results[2].blocked && !results[2].heroPath && results[2].status === 500);

  await assert.rejects(
    runCli('inspect-ref.mjs', ['--out', dir, origin + '/error'], { cwd: dir }),
    err => err.code === 1 && /Captured 0/.test(err.stdout),
  );
});

test('render-board.mjs: second-origin request blocked before network and identical spec panels flagged', async (t) => {
  const dir = tempDir(t, 'audit-render-board-');
  const hits = [];
  const { origin } = await startHttp(t, (req, res) => {
    hits.push(req.url);
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end('');
  });

  const meta = '<meta name="viewport" content="width=device-width, initial-scale=1">';
  writeFileSync(join(dir, 'roughs.html'), `${meta}<img src="${origin}/pixel"><p>Fixture</p>`);
  await assert.rejects(
    runCli('render-board.mjs', ['roughs.html'], { cwd: dir }),
    /external or non-read/,
  );
  assert.equal(hits.includes('/pixel'), false);

  const spec = ['spec-hero', 'spec-artifact', 'spec-mobile', 'spec-mobile-flow'].map(name => {
    const mobile = name.includes('mobile');
    return `<article data-artboard="${name}" ${mobile ? 'data-viewport="390x844"' : ''} style="height:${mobile ? 844 : 900}px;display:flow-root"><h1>Same</h1><button data-hero-cta>Visit</button></article>`;
  }).join('');
  writeFileSync(join(dir, 'spec-board.html'), `${meta}<link rel="stylesheet" href="style.css">${spec}`);
  writeFileSync(join(dir, 'style.css'), 'body{color:navy}');
  await assert.rejects(
    runCli('render-board.mjs', ['spec-board.html'], { cwd: dir }),
    /spec-artifact: identical rendering to spec-hero/,
  );
});

test('layout-check.mjs: tap-size threshold, no-JS hidden/JS-only main, and growing page truncation', async (t) => {
  const meta = '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">';
  const { origin } = await startHttp(t, (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url === '/taps') {
      return res.end(
        `${meta}<title>Taps</title><header style="position:fixed;inset:0 0 auto;height:50px">`
        + [23, 24, 35, 36, 44].map(n => `<button style="padding:0;width:${n}px;height:${n}px">${n}</button>`).join('')
        + `<button style="opacity:0;width:10px">hidden</button></header>`
        + `<main style="padding-top:60px"><h1>Taps</h1><p>Long paragraph with <a href="#">x</a> inline link.</p></main>`,
      );
    }
    if (req.url === '/hidden-main') {
      return res.end(`${meta}<title>Hidden</title><main style="display:none"><h1>Hidden</h1></main>`);
    }
    if (req.url === '/js-only') {
      return res.end(`${meta}<title>Empty</title><main></main><script>document.querySelector("main").innerHTML="<h1>JS</h1>"</script>`);
    }
    if (req.url === '/grow') {
      return res.end(`${meta}<title>Grow</title><main style="height:3000px"><h1>Grow</h1></main><script>onscroll=()=>document.body.style.height=document.body.scrollHeight+innerHeight+"px"</script>`);
    }
    if (req.url === '/decorative') {
      const artwork='<svg aria-hidden="true" width="100%" height="400"><rect width="100%" height="400" fill="navy"/></svg>';
      const photo='<img alt="" height="150" src="data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><path d="M0 0h8v8H0z"/></svg>')+'">';
      return res.end(`${meta}<title>Drawings</title><style>section{width:min(500px,100%);height:400px;background:gold}</style>
        <main><h1>Drawings</h1><section id="painted">${artwork}</section>
        <section id="empty"><div style="opacity:0">${artwork}</div></section>
        <style>#grid img{width:168px} #lone img{width:245px}</style>
        <section id="grid"><div><button>${photo}</button><button>${photo}</button></div></section>
        <section id="lone">${photo}</section></main>`);
    }
    res.writeHead(404).end();
  });

  async function runLayout(path) {
    try {
      const { stdout } = await runCli('layout-check.mjs', [origin + path, '--json']);
      return { ok: true, data: JSON.parse(stdout) };
    } catch (err) {
      return { ok: false, data: JSON.parse(err.stdout) };
    }
  }

  // Tap-size: on 390 phone only the 23x23 button triggers a blocking tap-size failure (24, 35, 36, 44, hidden, inline exempted).
  const taps = await runLayout('/taps');
  assert.equal(taps.ok, false);
  const phoneTapFails = taps.data.fails.filter(x => x.check === 'tap-size' && x.size === '390 phone');
  assert.equal(phoneTapFails.length, 1, JSON.stringify(taps.data.fails));
  assert.match(phoneTapFails[0].msg, /23x23/);

  // No-JS catches both hidden <main> and JS-populated <main>.
  for (const path of ['/hidden-main', '/js-only']) {
    const res = await runLayout(path);
    assert.equal(res.ok, false);
    const noJsFails = res.data.fails.filter(x => x.check === 'no-js' && x.msg.includes('empty or hidden main'));
    assert.ok(noJsFails.length >= 2, `expected desktop and phone no-js fails for ${path}: ${JSON.stringify(res.data.fails)}`);
  }

  // Infinite append-on-scroll page stops with a bounded truncation warning.
  const grow = await runLayout('/grow');
  assert.ok(grow.data.warns.some(x => x.check === 'scroll' && /truncated/i.test(x.msg)), JSON.stringify(grow.data.warns));

  const art = await runLayout('/decorative');
  const offsets = art.data.warns.filter(x => x.check === 'phone-img-offset').map(x => x.msg).join(' ');
  assert.match(offsets,/#lone/);
  assert.doesNotMatch(offsets,/#grid/);
  for (const check of ['bare-block','empty-area']) {
    const messages = art.data.warns.filter(x => x.check === check).map(x => x.msg).join(' ');
    assert.match(messages,/#empty/);
    assert.doesNotMatch(messages,/#painted/);
  }
});

test('studio-qa.mjs: fixed-chrome height union, overlay detection, small chrome targets, and reduced-motion hidden ancestor', async (t) => {
  const dir = tempDir(t, 'audit-chrome-');
  const { origin } = await startHttp(t, (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html lang="en"><head>
      <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="icon" href="data:,"><title>Chrome Union</title>
      <style>
        body{margin:0;background:#fff;color:#111;font:16px/1.5 sans-serif}
        main{padding:140px 16px 60px;min-height:1100px}
      </style></head><body>
      <header style="position:fixed;inset:0 0 auto;height:50px;background:#eee">
        ${[23, 24, 35, 36, 44].map(n => `<button type="button" style="padding:0;width:${n}px;height:${n}px">${n}</button>`).join('')}
        <button type="button" style="opacity:0;width:10px">hidden</button>
      </header>
      <nav style="position:fixed;width:100%;height:40px;top:40px"></nav>
      <nav style="position:fixed;width:100%;height:40px;top:80px"></nav>
      <nav style="position:fixed;width:100%;height:40px;top:-80px"></nav>
      <aside data-fixed-chrome style="position:fixed;width:100%;height:600px;top:0;pointer-events:none"></aside>
      <main>
        <section style="opacity:0"><h1>Invisible</h1></section>
        <div hidden><h2>Inactive</h2></div>
        <p>Body content</p>
      </main></body></html>`);
  });

  await runCli('studio-qa.mjs', ['--dir', dir, '--url', origin + '/', '--draft'], { timeout: 180000 }).catch(() => {});
  const metrics = readStudioMetrics(dir);
  const manifest = readStudioManifest(dir);

  // Union of [0,50], [40,80], [80,120] = 120px; offscreen [-80,-40] excluded; 600px aside tracked as overlay.
  assert.equal(metrics.mobile.combinedChromePx, 120, JSON.stringify(metrics.mobile));
  assert.equal(metrics.mobile.overlays.length, 1, JSON.stringify(metrics.mobile));
  // 23, 24, 35px are below 36px chrome tap threshold; 36, 44px and opacity:0 button excluded.
  assert.equal(metrics.mobile.smallTapTargets, 3, JSON.stringify(metrics.mobile));

  // Reduced-motion integrity catches opacity:0 ancestor on both desktop & phone while ignoring [hidden].
  assert.ok(manifest.failures.some(f => /Phone hidden with reduced motion: Invisible/.test(f)), JSON.stringify(manifest.failures));
  assert.ok(manifest.failures.some(f => /Desktop hidden with reduced motion: Invisible/.test(f)), JSON.stringify(manifest.failures));
  assert.equal(manifest.failures.some(f => /Inactive/.test(f)), false);
});

test('core-qa.mjs: phone-only axe failure, multi-tablist + named dialog check, payload accounting, and no-JS check', async (t) => {
  const dir = tempDir(t, 'audit-core-qa-');
  const compressed = gzipSync(Buffer.concat([Buffer.alloc(500000), randomBytes(24000)]));
  let dataHits = 0;

  const sendAsset = (req, res) => {
    dataHits++;
    res.writeHead(200, {
      'Content-Encoding': 'gzip',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    res.end(compressed);
  };

  const { origin: otherOrigin } = await startHttp(t, sendAsset);

  const tabs = i => `<div role="tablist" aria-label="Group ${i}" onclick="for(const el of this.children){el.ariaSelected=String(event.target===el);document.getElementById(el.getAttribute('aria-controls')).hidden=event.target!==el}">
    <button type="button" role="tab" aria-selected="true" aria-controls="a${i}">First ${i}</button>
    <button type="button" role="tab" aria-selected="false" aria-controls="b${i}">Second ${i}</button></div>
    <div role="tabpanel" id="a${i}">Panel A${i}</div><div role="tabpanel" hidden id="b${i}">Panel B${i}</div>`;

  const mainHtml = `<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="icon" href="data:,"><title>Core QA Fixture</title>
    <style>
      :root{--ink:#111;--ground:#fff}
      body{margin:0;background:#fff;color:#111;font:16px/1.5 sans-serif}
      @media(min-width:500px){#mobile{display:none}}
      dialog[open]{top:400px}
      a:focus-visible,button:focus-visible{outline:2px solid #111}
      @media (prefers-reduced-motion:reduce){*{transition:none}}
    </style></head><body><main>
      <h1>Core QA Test</h1>
      <button type="button" id="mobile"></button>
      ${tabs(1)}${tabs(2)}
      <dialog open>Unrelated</dialog>
      <dialog id="own">Own</dialog>
      <button type="button" data-open-dialog="#own" onclick="document.getElementById('own').showModal()">Open</button>
    </main>
    <script>(async()=>{for(const u of ['/data','/data','${otherOrigin}/data'])await (await fetch(u)).arrayBuffer()})()</script>
    </body></html>`;

  const noJsHtml = `<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="icon" href="data:,"><title>JS Only</title></head><body>
    <main></main><script>document.querySelector('main').innerHTML='<h1>JS Rendered</h1>';</script></body></html>`;

  const { origin } = await startHttp(t, (req, res) => {
    if (req.url === '/data') return sendAsset(req, res);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url === '/nojs') return res.end(noJsHtml);
    res.end(mainHtml);
  });

  // Minimal local source directory so core-qa runs in non-preview mode (exercising tablists, dialogs, and no-JS).
  const siteDir = join(dir, 'site');
  mkdirSync(join(siteDir, 'css'), { recursive: true });
  writeFileSync(join(siteDir, 'css', 'site.css'), ':root{--ink:#111;--ground:#fff}a:focus-visible{outline:2px solid}@media(prefers-reduced-motion:reduce){a{transition:none}}');
  writeFileSync(join(siteDir, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local</title><link rel="stylesheet" href="css/site.css"></head><body><main><h1>Local</h1></main></body></html>');

  const out1 = join(dir, 'out-main');
  await assert.rejects(
    runCli('core-qa.mjs', ['--dir', siteDir, '--url', origin + '/', '--draft', '--skip-look', '--out', out1]),
  );
  const report1 = readFileSync(join(out1, 'core-qa.txt'), 'utf8');

  // Phone-only unnamed button fails only on phone, not desktop.
  assert.match(report1, /- Phone Initial axe \[critical\] button-name/);
  assert.doesNotMatch(report1, /- Initial axe \[critical\] button-name/);
  // Multi-tablist and named dialog checks pass cleanly.
  assert.doesNotMatch(report1, /Tab did|Dialog did|ambiguous/);
  // Compressed + third-party payload accounting.
  const payloadMatch = report1.match(/initial payload (\d+) KiB, bytes and cache counts (\{.*\})/);
  assert.ok(payloadMatch, report1);
  const transferKB = Number(payloadMatch[1]);
  const traffic = JSON.parse(payloadMatch[2]);
  assert.ok(transferKB >= 70 && transferKB < 90, `unexpected transferKB=${transferKB}`);
  for (const side of ['desktop', 'phone']) {
    assert.ok(traffic[side].decoded > 1500000, JSON.stringify(traffic[side]));
    assert.ok(
      traffic[side].thirdParty >= compressed.length && traffic[side].thirdParty < compressed.length + 1000,
      JSON.stringify(traffic[side]),
    );
  }
  assert.ok(dataHits >= 6, `expected >= 6 compressed fetches across desktop/phone, got ${dataHits}`);

  // No-JS check via core-qa catches JS-only hidden content.
  const out2 = join(dir, 'out-nojs');
  await assert.rejects(
    runCli('core-qa.mjs', ['--dir', siteDir, '--url', origin + '/nojs', '--draft', '--skip-look', '--out', out2]),
  );
  const report2 = readFileSync(join(out2, 'core-qa.txt'), 'utf8');
  assert.match(report2, /\[FAIL\] layoutCheck/);
  assert.match(report2, /no-js .*empty or hidden main/);
});

test('lcp.mjs: provisional mode, valid retry, and retry exhaustion on unpainted page', async (t) => {
  let retryHits = 0;
  const { origin } = await startHttp(t, (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url === '/ok') {
      return res.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body><h1 style="font-size:48px">Painted</h1></body></html>');
    }
    if (req.url === '/retry') {
      retryHits++;
      if (retryHits === 1) {
        return res.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body></body></html>');
      }
      return res.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body><h1 style="font-size:48px">Recovered</h1></body></html>');
    }
    if (req.url === '/empty') {
      return res.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body></body></html>');
    }
    res.writeHead(404).end();
  });

  // Provisional single-run mode succeeds and reports status + provisional notice.
  const prov = await runCli('lcp.mjs', [origin + '/ok', '--runs', '1']);
  assert.match(prov.stdout, /Navigation 200 /);
  assert.match(prov.stdout, /Provisional measurement/);
  assert.match(prov.stdout, /Valid LCP samples 1\/1 in 1 attempts/);
  assert.match(prov.stdout, /LCP \d+ ms/);

  // Missing first sample retries once and succeeds on second attempt.
  const retried = await runCli('lcp.mjs', [origin + '/retry', '--runs', '1']);
  assert.match(retried.stdout, /Valid LCP samples 1\/1 in 2 attempts/);
  assert.match(retried.stdout, /LCP \d+ ms/);

  // Persistent unpainted page exhausts retries and exits non-zero.
  await assert.rejects(
    runCli('lcp.mjs', [origin + '/empty', '--runs', '1']),
    err => /Valid LCP samples 0\/1 in 2 attempts/.test(err.stdout) && /No valid LCP samples/.test(err.stderr),
  );
});

test('icons.mjs: resolves --dir font over cwd collision, writes valid icons, and keeps old output on corrupt font', async (t) => {
  const fontSrc = findSystemTtf();
  assert.ok(fontSrc, 'Expected at least one .ttf system font under /usr/share/fonts');

  const work = tempDir(t, 'audit-icons-');
  const cwd = join(work, 'cwd');
  const site = join(work, 'site');
  mkdirSync(join(cwd, 'fonts'), { recursive: true });
  mkdirSync(join(site, 'fonts'), { recursive: true });

  // Place a corrupt colliding font in cwd and a valid font in --dir site.
  writeFileSync(join(cwd, 'fonts', 'mark.ttf'), 'corrupt-cwd-font');
  copyFileSync(fontSrc, join(site, 'fonts', 'mark.ttf'));

  const res = await runCli(
    'icons.mjs',
    ['--dir', site, '--text', 'AB', '--font', 'fonts/mark.ttf', '--ground', '#1d3535', '--ink', '#f5f1e8'],
    { cwd },
  );
  assert.match(res.stdout, /favicon\.svg.*apple-touch-icon\.png/);

  const favPath = join(site, 'favicon.svg');
  const touchPath = join(site, 'apple-touch-icon.png');
  assert.equal(existsSync(favPath), true);
  assert.equal(existsSync(touchPath), true);

  const favSvg = readFileSync(favPath, 'utf8');
  assert.match(favSvg, /viewBox="0 0 64 64"/);
  assert.match(favSvg, /data:image\/png;base64,/);

  const touchBuf = readFileSync(touchPath);
  const touchPng = PNG.sync.read(touchBuf);
  assert.equal(touchPng.width, 180);
  assert.equal(touchPng.height, 180);

  // Corrupting the site font must fail BEFORE replacing existing icon files.
  writeFileSync(join(site, 'fonts', 'mark.ttf'), 'corrupt-site-font');
  await assert.rejects(
    runCli(
      'icons.mjs',
      ['--dir', site, '--text', 'AB', '--font', 'fonts/mark.ttf', '--ground', '#000', '--ink', '#fff'],
      { cwd },
    ),
    /Mark font failed/,
  );
  assert.equal(readFileSync(favPath, 'utf8'), favSvg);
  assert.deepEqual(readFileSync(touchPath), touchBuf);
});

test('look.mjs: preserves CSS selector colons (.card:nth-child(2)) in desktop mode', async (t) => {
  const outDir = tempDir(t, 'audit-look-selector-');
  const { origin } = await startHttp(t, (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><link rel="icon" href="data:,">
      <style>body{margin:0}.card{height:800px;width:100%}.c1{background:rgb(220,20,20)}.c2{background:rgb(20,40,220)}</style>
      </head><body><div class="card c1">One</div><div class="card c2">Two</div></body></html>`);
  });

  const { stdout } = await runCli('look.mjs', [origin + '/', outDir, 'card:640x480:.card:nth-child(2)']);
  assert.match(stdout, /card 640x480 overflow=0px/);
  assert.doesNotMatch(stdout, /phone/);

  const png = PNG.sync.read(readFileSync(join(outDir, 'card.png')));
  assert.equal(png.width, 640);
  assert.equal(png.height, 480);
  const idx = (240 * png.width + 320) * 4;
  assert.ok(png.data[idx + 2] > 200 && png.data[idx] < 40, `expected blue second card pixel, got rgb(${png.data[idx]},${png.data[idx + 1]},${png.data[idx + 2]})`);
});

test('firstScreen CTA validity, clock-only exercise rejection, one-way scene reveal, and failed evidence manifest', async (t) => {
  const dir = tempDir(t, 'audit-modules-');
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 400, height: 500 } });

  // Finding 38: CTA contract on boards.
  for (const [control, valid] of [
    ['<div data-hero-cta>Fake</div>', false],
    ['<button data-hero-cta disabled>Off</button>', false],
    ['<button data-hero-cta>A</button><button data-hero-cta>B</button>', false],
    ['<a data-hero-cta href="#target">Go</a>', true],
  ]) {
    await page.setContent('<h1>Heading</h1>' + control + '<p id=target>Details</p>');
    const result = await page.locator('body').evaluate(firstScreen, { board: true });
    assert.equal(result.issues.length === 0, valid, JSON.stringify(result.issues));
  }

  // Finding 12: ticking clock beside unchanged copy rejected.
  await page.setContent('<section data-qa-flow><button type="button" onclick="this.nextElementSibling.firstElementChild.textContent=Date.now()">Tick</button><p data-qa-result><time>Before</time> Unchanged</p></section>');
  await assert.rejects(exercise(page, dir, 'mouse'), /unchanged/);

  // Finding 36: one-way reveal fails with required:true.
  await page.setContent(`<style>body{margin:0}section{height:1200px}div{position:sticky;top:0;height:300px}span{display:block;width:40px;height:40px;background:red}</style>
    <section data-qa-scene><div><span>Test</span></div></section>
    <script>const item=document.querySelector('span');onscroll=()=>{if(scrollY>100)item.style.transform="translateX(60px)"}</script>`);
  const oneWay = await captureScenes(page, dir, 'one-way', { required: true });
  assert.ok(oneWay.issues.length > 0);

  // Finding 41: failed prior QA evidence manifest rejected.
  const prior = join(dir, 'evidence');
  mkdirSync(prior, { recursive: true });
  for (const name of ['mhero', 'dhero']) await page.screenshot({ path: join(prior, name + '.png') });
  writeFileSync(join(prior, 'manifest.json'), '{"passed":false}');
  await assert.rejects(compareOpening(browser, prior, dir), /failed reference/);
});
