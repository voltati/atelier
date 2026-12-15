// Diagnostic for the audit revision. Each assertion describes the observed defect.
// After a fix, replace the corresponding assertion with the desired regression test.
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
const run = (name, ...args) => promisify(execFile)(process.execPath,
  [join(root, 'scripts', name + '.mjs'), ...args], {cwd: temp, timeout: 45000});
const results = [];
async function probe(id, check) {
  try {
    results.push({id, observed: await check()});
  } catch (error) {
    results.push({id, investigate: error.message});
    process.exitCode = 1;
  }
}
async function publish(id, files, ...flags) {
  const dir = join(temp, String(id));
  for (const [file, text] of Object.entries(files)) {
    const path = join(dir, file);
    mkdirSync(dirname(path), {recursive: true});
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
    case '/jump': return res.writeHead(302, {Location: '/missing'}).end();
    case '/offer': return res.end('<button onclick="fetch(\'/accepted\')">Accept offer</button>');
    case '/accepted': return res.end('Fixture only');
    case '/favicon.ico': return res.writeHead(204).end();
    default: return res.writeHead(404).end('Missing');
  }
});
let browser;
try {
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await launch();
  const page = await browser.newPage();
  await page.route('**/*', route => route.abort());
  await probe(1, async () => {
    await page.setContent(`<form id="owner"></form><section data-qa-flow>
      <button form="owner" data-qa-action>Toggle</button>
      <p data-qa-result>Before</p></section>
      <script>window.attempts=0; document.querySelector('form').onsubmit=e=>{
        e.preventDefault(); document.querySelector('p').textContent=++window.attempts%2?'After':'Before'
      }</script>`);
    await exercise(page, temp, 'mouse', [], {preview:true});
    const count = await page.evaluate(() => window.attempts);
    assert.equal(count, 2);
    return count + ' submit events intercepted during preview action and reset';
  });
  await probe(2, async () => {
    await run('inspect-ref', '--out', join(temp, 'ref'), origin + '/offer');
    assert.ok(requests.includes('GET /accepted'));
    return 'Inspector clicked the unrelated Accept offer button on loopback';
  });
  await probe(3, async () => {
    await page.setContent('<form data-wa-form data-wa-phone="000"><button data-wa-copy>Copy</button></form>');
    await page.evaluate(() => {
      window.calls = [];
      window.open = () => window.calls.push('open');
      Object.defineProperty(navigator, 'clipboard', {value:{writeText: async () => window.calls.push('copy')}});
    });
    await page.addScriptTag({path:join(root, 'assets/atelier-engine.js')});
    await page.locator('button').click();
    const calls = await page.evaluate(() => window.calls);
    assert.deepEqual(calls, ['copy','open']);
    return calls;
  });
  for (const [id, route, expected] of [[5,'/start?lang=en','HEAD /detail?lang=en'],[6,'/redirect-test','HEAD /jump']]) {
    await probe(id, async () => {
      requests.length = 0;
      const {stdout} = await run('navigation', origin + route);
      assert.match(stdout, /PASS/);
      assert.ok(requests.includes(expected));
      assert.ok(!requests.some(r => /id=|\/missing/.test(r)));
      return [...requests];
    });
  }
  await probe(21, async () => {
    await publish(21, {'index.html':'<script type=module>import "./missing.js"</script>'});
    return 'Missing module accepted';
  });
  await probe(23, async () => {
    writeFileSync(join(temp,'assets.json'), '["img/other.png"]');
    await publish(23, {'index.html':'<script>let id=1;new Image().src="img/missing-"+id+".png"</script>',
      'img/other.png':'unrelated'}, '--assets', join(temp,'assets.json'));
    return 'Unrelated asset declaration accepted';
  });
  await probe(24, async () => {
    const dir = await publish(24, {'index.html':'<a href="pages/other.html">Page</a>',
      'pages/other.html':'<script src="/js/app.js"></script>',
      'js/app.js':'new Image().src="hero.png"', 'pages/hero.png':'required'});
    assert.ok(existsSync(join(dir,'js/app.js')));
    assert.ok(!existsSync(join(dir,'pages/hero.png')));
    return 'Nested document image omitted';
  });
  await probe(35, async () => {
    const scene = await browser.newPage();
    await scene.setContent(`<div data-qa-scene style="height:2200px">
      <div style="opacity:0;position:sticky;top:50px;height:40px">Hidden</div></div>
      <script>onscroll=()=>document.querySelector('div div').style.transform='translateX('+scrollY/100+'px)'</script>`);
    const {issues,tracks:[track]} = await captureScenes(scene,temp,'d',{required:true});
    assert.deepEqual(issues, []);
    assert.ok(track.visibleForward > 0 && track.visibleReverse > 0);
    return {visibleForward:track.visibleForward,visibleReverse:track.visibleReverse,issues};
  });
  await probe(48, async () => {
    const {stdout} = await run('contrast','--pair','rgba(0,0,0,0)','#fff','--json');
    const {ratio,verdict} = JSON.parse(stdout);
    assert.deepEqual([ratio,verdict], [21,'AAA']);
    return {ratio,verdict};
  });
} finally {
  await browser?.close();
  server.close();
  rmSync(temp, {recursive:true,force:true});
  console.log(JSON.stringify(results,null,2));
}
