// Loopback regression coverage for all ten high-priority audit cases.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { launch } from '../scripts/lib/pw.mjs';
import { exercise } from '../scripts/lib/interaction.mjs';
import { captureScenes } from '../scripts/lib/scenes.mjs';

const root = dirname(import.meta.dirname);
const temp = mkdtempSync(join(tmpdir(), 'atelier-audit-'));
const run = (name, ...args) => promisify(execFile)(
  process.execPath,
  [join(root, 'scripts', name + '.mjs'), ...args],
  { cwd: temp, timeout: 45000 },
);

async function publish(id, files, ...flags) {
  const dir = join(temp, String(id));
  for (const [file, text] of Object.entries(files)) {
    const path = join(dir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  await run('publish', dir, ...flags);
  const dist = join(dir, 'dist');
  assert.ok(existsSync(join(dist, 'index.html')));
  return dist;
}

const requests = [];
const server = createServer((req, res) => {
  requests.push(req.method + ' ' + req.url);
  res.setHeader('Content-Type', 'text/html');
  switch (req.url) {
    case '/start?lang=en': return res.end('<a href="/detail?id=4">Detail</a><a href="?id=5">Query</a>');
    case '/detail?lang=en': return res.end('Wrong route');
    case '/redirect-test': return res.end('<a href="/jump">Jump</a>');
    case '/jump': return res.writeHead(302, { Location: '/missing' }).end();
    case '/offer': return res.end('<button onclick="fetch(\'/accepted\')">Accept offer</button>');
    case '/accepted': return res.end('Fixture only');
    case '/favicon.ico': return res.writeHead(204).end();
    default: return res.writeHead(404).end('Missing');
  }
});

let origin;
let browser;
let page;

before(async () => {
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await launch();
  page = await browser.newPage();
  await page.route('**/*', route => route.abort());
});

after(async () => {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  rmSync(temp, { recursive: true, force: true });
});

test('P1 #1: preview exercise blocks form-associated external submitter', async () => {
  await page.setContent(`<form id="owner"></form><section data-qa-flow>
    <button form="owner" data-qa-action>Toggle</button>
    <p data-qa-result>Before</p></section>
    <script>window.attempts=0; document.querySelector('form').onsubmit=e=>{
      e.preventDefault(); document.querySelector('p').textContent=++window.attempts%2?'After':'Before'
    }</script>`);
  await assert.rejects(exercise(page, temp, 'mouse', [], { preview: true }), /Unsafe/);
  const count = await page.evaluate(() => window.attempts);
  assert.equal(count, 0);
});

test('P1 #2: reference inspector ignores unrelated Accept offer button', async () => {
  requests.length = 0;
  await run('inspect-ref', '--out', join(temp, 'ref'), origin + '/offer');
  assert.ok(!requests.includes('GET /accepted'));
});

test('P1 #3: copy button writes clipboard without opening WhatsApp', async () => {
  await page.setContent('<form data-wa-form data-wa-phone="000"><button data-wa-copy>Copy</button></form>');
  await page.evaluate(() => {
    window.calls = [];
    window.open = () => window.calls.push('open');
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => window.calls.push('copy') } });
  });
  await page.addScriptTag({ path: join(root, 'assets/atelier-engine.js') });
  await page.locator('button').click();
  const calls = await page.evaluate(() => window.calls);
  assert.deepEqual(calls, ['copy']);
});

test('P1 #5: navigation checks real query-preserving link destinations', async () => {
  requests.length = 0;
  await assert.rejects(run('navigation', origin + '/start?lang=en'), /404/);
  assert.ok(requests.includes('HEAD /detail?id=4') || requests.includes('GET /detail?id=4'));
  assert.ok(requests.includes('HEAD /start?id=5') || requests.includes('GET /start?id=5'));
});

test('P1 #6: navigation follows same-origin redirects to final 404', async () => {
  requests.length = 0;
  await assert.rejects(run('navigation', origin + '/redirect-test'), /404/);
  assert.ok(requests.includes('HEAD /missing') || requests.includes('GET /missing'));
});

test('P1 #21: publisher rejects missing local module import', async () => {
  await assert.rejects(
    publish(21, { 'index.html': '<script type=module>import "./missing.js"</script>' }),
    /Missing local asset/,
  );
});

test('P1 #23: publisher rejects unrelated dynamic asset declaration', async () => {
  writeFileSync(join(temp, 'assets.json'), '["img/other.png"]');
  await assert.rejects(
    publish(
      23,
      {
        'index.html': '<script>let id=1;new Image().src="img/missing-"+id+".png"</script>',
        'img/other.png': 'unrelated',
      },
      '--assets',
      join(temp, 'assets.json'),
    ),
    /--assets/,
  );
});

test('P1 #24: publisher includes shared script assets relative to nested document', async () => {
  const dir = await publish(24, {
    'index.html': '<a href="pages/other.html">Page</a>',
    'pages/other.html': '<script src="/js/app.js"></script>',
    'js/app.js': 'new Image().src="hero.png"',
    'pages/hero.png': 'required',
  });
  assert.ok(existsSync(join(dir, 'js/app.js')));
  assert.ok(existsSync(join(dir, 'pages/hero.png')));
});

test('P1 #35: scene capture rejects invisible opacity-0 movement', async () => {
  const scene = await browser.newPage();
  try {
    await scene.setContent(`<div data-qa-scene style="height:2200px">
      <div style="opacity:0;position:sticky;top:50px;height:40px">Hidden</div></div>
      <script>onscroll=()=>document.querySelector('div div').style.transform='translateX('+scrollY/100+'px)'</script>`);
    const { issues, tracks: [track] } = await captureScenes(scene, temp, 'd', { required: true });
    assert.ok(issues.length);
    assert.ok(!track.visibleForward && !track.visibleReverse);
  } finally {
    await scene.close();
  }
});

test('P1 #48: contrast rejects transparent rgba pair', async () => {
  await assert.rejects(run('contrast', '--pair', 'rgba(0,0,0,0)', '#fff', '--json'), /Translucent/);
});
