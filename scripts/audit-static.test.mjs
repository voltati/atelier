// Fast non-browser regression tests migrated from the audit verification harness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const SCRIPTS = import.meta.dirname;

function tempDir(t, prefix = 'atelier-audit-static-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function runTool(tool, args, { failure = null, cwd = undefined, env = undefined } = {}) {
  const isPy = tool.endsWith('.py');
  const res = spawnSync(
    isPy ? 'python3' : process.execPath,
    [join(SCRIPTS, tool), ...args],
    { encoding: 'utf8', cwd, env, timeout: 30000 },
  );
  const combined = (res.stderr || '') + (res.stdout || '');
  if (failure) {
    assert.notEqual(res.status, 0, `expected ${tool} ${args.join(' ')} to fail, got status 0:\n${combined}`);
    if (failure instanceof RegExp) assert.match(combined, failure);
    else assert.ok(combined.includes(failure), `expected "${failure}" in output:\n${combined}`);
  } else {
    assert.equal(res.status, 0, `expected ${tool} ${args.join(' ')} to succeed, got ${res.status}:\n${combined}`);
  }
  return res.stdout || '';
}

test('publish.mjs: module cycles, shared scripts across routes, CSS escapes, og:image:secure_url, and ZIP parity', (t) => {
  const root = tempDir(t);
  const site = join(root, 'site');
  const dist = join(site, 'dist');
  const write = (rel, text) => {
    const file = join(site, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  const publish = (args, opts) => runTool('publish.mjs', [site, ...args], opts);

  write(
    'index.html',
    '<link rel=canonical href="https://site.test"><a href="https://site.test">A</a><a href="https://site.test/">B</a><script src="/shared.js"></script>',
  );
  write('sub/index.html', '<script type=module src="a.mjs"></script><script src="/shared.js"></script>');
  write('sub/a.mjs', 'export * from "./b.mjs"');
  write('shared.js', '');
  publish([], { failure: 'b.mjs' });

  write('sub/b.mjs', 'import "./a.mjs"');
  write('tool.mjs', 'throw Error()');
  write('shared.js', 'new Image().src="hero.png";const label="bad%crop.png"');
  for (const f of ['hero.png', 'sub/hero.png', 'decoy.png', 'sub/decoy.png', 'sub/hero image.png', 'social.png', 'secure.png']) {
    write(f, f);
  }
  write(
    'base.html',
    String.raw`<base href="/sub/"><img src="decoy.png">
      <style>body{background:url(hero\ image.png),url("hero\20 image.png"),url(hero%20image.png)}</style>
      <link rel=alternate href="/sub/" hreflang=en><link rel=preconnect href="/">
      <meta property="og:image:url" content="//site.test/social.png">
      <meta property="og:image:secure_url" content="https://site.test/secure.png">
      <img srcset="//site.test/social.png 1x, //site.test/secure.png 2x">
      <style>aside{background:url(//site.test/social.png)}</style>
      <script type="application/ld+json">{"a":"https:\/\/site.test\/a","b":"//site.test/b","c":"https://other.test/"}</script>`,
  );

  publish(['--preview', 'https://draft.test']);
  for (const f of ['sub/a.mjs', 'sub/b.mjs', 'hero.png', 'sub/hero.png', 'sub/decoy.png', 'sub/hero image.png', 'social.png', 'secure.png']) {
    assert.deepEqual(readFileSync(join(dist, f)), readFileSync(join(site, f)), f);
  }
  assert.equal(existsSync(join(dist, 'tool.mjs')), false);
  assert.equal(existsSync(join(dist, 'decoy.png')), false);

  const html = readFileSync(join(dist, 'base.html'), 'utf8');
  assert.equal(html.includes('site.test'), false, html);
  const ldJson = JSON.parse(html.split('ld+json">')[1].split('</script>')[0]);
  assert.deepEqual(ldJson, { a: 'https://draft.test/a', b: 'https://draft.test/b', c: 'https://other.test/' });

  // Dynamic asset expression under non-img directory rejects unrelated declaration.
  write('media/other.png', 'other');
  write('dynamic.html', '<script>new Image().src="media/card-"+id+".png"</script>');
  write('.assets.json', '["media/other.png"]');
  publish(['--assets', join(site, '.assets.json')], { failure: 'Declare dynamic' });
  unlinkSync(join(site, 'dynamic.html'));

  // Live vs inert robots metadata and invalid manifest.json.
  const home = readFileSync(join(site, 'index.html'), 'utf8');
  write('index.html', home + '<meta name=robots content=noindex>');
  publish(['--index'], { failure: 'noindex' });
  write(
    'index.html',
    home + `<!-- <meta name=robots content=noindex> --><script>const text='<meta name=robots content=noindex>'</script>`,
  );
  write('manifest.json', '{');
  publish([], { failure: 'manifest.json' });
  write('manifest.json', '{}');

  // ZIP parity: production --zip followed by edit + draft publish refreshes archive to match dist/.
  publish(['--index', '--zip']);
  write('hero.png', 'changed');
  publish([]);
  const zipPath = join(site, 'site-site.zip');
  execFileSync('python3', [
    '-I', '-B', '-c',
    `import sys, zipfile
from pathlib import Path
zip_path, dist_path = Path(sys.argv[1]), Path(sys.argv[2])
with zipfile.ZipFile(zip_path) as archive:
    assert archive.read('hero.png') == b'changed'
    assert b'noindex' in archive.read('_headers')
    zip_entries = {f: archive.read(f) for f in archive.namelist() if not f.endswith('/')}
    dist_entries = {str(f.relative_to(dist_path)): f.read_bytes() for f in dist_path.rglob('*') if f.is_file()}
    assert zip_entries == dist_entries`,
    zipPath,
    dist,
  ]);
});

test('CLI option validation and contrast.mjs malformed RGB / out-of-range clamp', (t) => {
  const root = tempDir(t);

  runTool('studio-qa.mjs', ['--require-scenes', '--draft'], { failure: 'option' });
  runTool('studio-qa.mjs', ['--dir', '--draft'], { failure: 'Missing value' });
  runTool('core-qa.mjs', ['--fast', '--preview'], { failure: 'zero checks' });
  for (const flags of [[],['--draft','--fast'],['--draft','--skip-look']])
    runTool('core-qa.mjs',['--proof',...flags],{failure:'Use --proof with --draft'});
  runTool('lcp.mjs', ['http://127.0.0.1/', '--runs', '-1'], { failure: /Missing value|Expected/ });
  for (const badRuns of ['1.5', 'NaN', 'Infinity', '0']) {
    runTool('lcp.mjs', ['http://127.0.0.1/', '--runs', badRuns], { failure: 'Expected' });
  }

  for (const extra of [[], ['--json']]) {
    runTool('contrast.mjs', ['--check', '#fff/#fff', ...extra], { failure: 'FAIL' });
  }

  const pair = JSON.parse(runTool('contrast.mjs', ['--pair', 'rgb(999,999,999)', '#000', '--json']));
  assert.equal(pair.ratio, 21);
  assert.equal(pair.fgInGamut, false);

  for (const badColor of ['rgba(0,0,0,0)', 'rgb(0 0 0 / 0.2)', 'rgb(0 0 0 1)', 'rgb(0 0 / 1)']) {
    runTool('contrast.mjs', ['--pair', badColor, '#fff'], { failure: 'Error' });
  }
  for (const opaqueColor of ['rgba(0,0,0,1)', 'rgb(0 0 0 / 100%)']) {
    const out = JSON.parse(runTool('contrast.mjs', ['--pair', opaqueColor, '#fff', '--json']));
    assert.equal(out.ratio, 21);
  }

  const bodyCss = join(root, 'body.css');
  writeFileSync(bodyCss, 'body{--ink:black;--ground:white}');
  runTool('contrast.mjs', ['--check', '--require-root', '--css', bodyCss], { failure: 'Missing root' });
  writeFileSync(bodyCss, ':root{--x:#000;--ink:var(--x,#fff);--ground:#fff}');
  runTool('contrast.mjs', ['--check', '--require-root', '--css', bodyCss]);
});

test('design-lint.mjs: dormant CSS ignored, nested @import checked, and no .md warnings on dist', (t) => {
  const root = tempDir(t);
  const dist = join(root, 'dist');
  const write = (rel, text) => {
    const file = join(dist, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };

  write(
    'index.html',
    `<link rel="stylesheet" href="css/site.css"><main>
      <input type=checkbox><input type=radio><button aria-label="" title=""></button>
      <img data-width=1 data-height=1><img width="" height=1><img width=0 height=1><img width=20 height=10></main>`,
  );
  write('css/site.css', '@import "nested/theme.css";');
  const rules = ':focus-visible{outline:1px solid}@media screen and (prefers-reduced-motion:reduce){a{color:red}}';
  write('css/nested/theme.css', '/*' + rules + '*/');
  write('css/unused.css', rules + 'a{transition:all 1s}');

  const lint = () => JSON.parse(runTool('design-lint.mjs', ['--dir', dist, '--json'], { failure: 'fails' }));

  const first = lint();
  assert.equal(first.fails.filter(s => s.includes('Form control')).length, 2);
  assert.ok(first.fails.some(s => s.includes('Button lacks')));
  assert.equal(first.warns.filter(s => s.includes('Image missing')).length, 3);
  assert.equal(first.warns.some(s => s.includes('.md')), false);
  assert.equal(first.fails.filter(s => s.includes('focus-visible') || s.includes('reduced-motion')).length, 2);

  write('css/nested/theme.css', rules + '/* a{transition:all 1s} */');
  const second = lint();
  assert.equal(
    second.fails.some(s => s.includes('focus-visible') || s.includes('reduced-motion') || s.includes('transition: all')),
    false,
  );
});

test('prep-images.py: --og --focus selects opposite crops and invalid --widths leaves no partial output', (t) => {
  const root = tempDir(t);
  const source = join(root, 'wide.png');

  execFileSync('python3', [
    '-c',
    `from PIL import Image
import sys
im = Image.new('RGBA', (400, 100), 'red')
im.paste('blue', (200, 0, 400, 100))
im.save(sys.argv[1])`,
    source,
  ]);

  for (const [x, channel] of [[0, 0], [1, 2]]) {
    const outPath = join(root, `${x}.jpg`);
    runTool('prep-images.py', [source, outPath, '--og', '--focus', `${x},0.5`, '--quality', '90']);
    execFileSync('python3', [
      '-c',
      `from PIL import Image
import sys
with Image.open(sys.argv[1]) as out:
    assert out.mode == 'RGB', out.mode
    px = out.getpixel((600, 315))
    assert px[int(sys.argv[2])] > 240, px`,
      outPath,
      String(channel),
    ]);
  }

  runTool('prep-images.py', [source, join(root, 'no', 'partial'), '--widths', '-1'], { failure: 'positive' });
  assert.equal(existsSync(join(root, 'no')), false);
});

test('palette.py: ambiguous basename rejection, paged palette, and EXIF orientation-6 handling', (t) => {
  const root = tempDir(t);
  const source = join(root, 'wide.png');
  const other = join(root, 'other', 'wide.png');
  mkdirSync(dirname(other), { recursive: true });

  execFileSync('python3', [
    '-c',
    `from PIL import Image
import sys
im = Image.new('RGBA', (400, 100), 'red')
im.paste('blue', (200, 0, 400, 100))
im.save(sys.argv[1])
im.save(sys.argv[2])`,
    source,
    other,
  ]);

  // Ambiguous basename rejected when two inputs share the same filename.
  runTool('palette.py', [source, other, '--out', root, '--crop', 'wide.png=0,0,1,1'], { failure: 'ambiguous' });

  // Disambiguated full-path crops + paginated sheet (26 entries -> palette-2.png).
  const oneCrop = ['--crop', `${source}=0,0,0.5,1`];
  runTool('palette.py', [source, other, '--out', root, ...oneCrop]);
  const first = JSON.parse(readFileSync(join(root, 'palette.json'), 'utf8'));

  const manyCrops = [];
  for (let i = 0; i < 25; i++) manyCrops.push(...oneCrop);
  runTool('palette.py', [source, other, '--out', root, ...manyCrops]);
  const last = JSON.parse(readFileSync(join(root, 'palette.json'), 'utf8'));
  assert.equal(last.photos.length, 26);
  assert.equal(existsSync(join(root, 'palette-2.png')), true);
  assert.deepEqual(first.photos[0].colours, last.photos[0].colours);
  assert.equal(new Set(last.photos.map(p => p.source)).size, 2);
  assert.ok(last.merged.every(c => new Set(c.from).size === c.from.length && c.from.length <= 2));

  // EXIF orientation 6 turns the lower-left of the stored image into the displayed top-left.
  const rotated = join(root, 'rotated.jpg');
  execFileSync('python3', [
    '-c',
    `from PIL import Image
import sys
q = Image.new('RGB', (100, 80), 'red')
q.paste('blue', (0, 40, 50, 80))
q.paste('green', (50, 0, 100, 40))
q.paste('yellow', (50, 40, 100, 80))
exif = Image.Exif()
exif[274] = 6
q.save(sys.argv[1], exif=exif, quality=100, subsampling=0)`,
    rotated,
  ]);
  runTool('palette.py', [rotated, '--out', root, '--crop', 'rotated.jpg=0,0,0.5,0.5']);
  const sample = JSON.parse(readFileSync(join(root, 'palette.json'), 'utf8')).photos[0];
  assert.deepEqual(sample.pixels, [0, 0, 40, 50]);
  const hex = sample.colours[0].hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  assert.ok(b > 220 && r < 20, `expected blue quadrant after EXIF orientation-6 transpose, got ${hex}`);
});

test('benchmark.mjs: stale key rejection, revision hint guard, and isolated serve.py roots', async (t) => {
  const root = tempDir(t);
  const bench = join(root, 'benchmark');
  const caseNames = ['caydi', 'service', 'software', 'framework', 'local', 'event', 'museum', 'catalogue', 'service2', 'software2'];
  let lastFolder;

  for (const version of ['old', 'new']) {
    for (const name of caseNames) {
      const folder = join(bench, version, name, 'site');
      mkdirSync(join(folder, 'about'), { recursive: true });
      writeFileSync(join(folder, 'index.html'), '<link href="/style.css"><a href="/about/">About</a>');
      writeFileSync(join(folder, 'style.css'), version);
      writeFileSync(join(folder, 'about', 'index.html'), version);
      for (const excluded of ['DESIGN.md', 'package.json', 'backup.zip']) {
        writeFileSync(join(folder, excluded), 'private');
      }
      lastFolder = folder;
    }
  }

  const note = join(lastFolder, 'note.js');
  writeFileSync(note, '// candidate revision');
  runTool('benchmark.mjs', ['prepare', bench], { failure: 'Revision hint' });
  assert.equal(existsSync(join(bench, 'blind')), false);
  assert.equal(existsSync(join(bench, 'key.json')), false);

  unlinkSync(note);
  runTool('benchmark.mjs', ['prepare', bench]);
  runTool('benchmark.mjs', ['prepare', bench], { failure: 'Existing key' });

  const values = new Set();
  for (const side of ['A', 'B']) {
    const sideDir = join(bench, 'blind', 'caydi', side);
    assert.equal(existsSync(join(sideDir, 'DESIGN.md')), false);
    assert.equal(existsSync(join(sideDir, 'package.json')), false);
    assert.equal(existsSync(join(sideDir, 'backup.zip')), false);

    const srv = spawn('python3', [join(SCRIPTS, 'serve.py'), sideDir, '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      const port = await new Promise((resolvePort, rejectPort) => {
        let buf = '';
        const timer = setTimeout(() => rejectPort(new Error('serve.py timed out')), 5000);
        srv.stdout.on('data', chunk => {
          buf += chunk.toString();
          const m = buf.match(/READY\s+(\d+)/);
          if (m) {
            clearTimeout(timer);
            resolvePort(Number(m[1]));
          }
        });
        srv.on('exit', code => {
          clearTimeout(timer);
          rejectPort(new Error(`serve.py exited with ${code}`));
        });
      });
      const origin = `http://127.0.0.1:${port}`;
      const [cssRes, aboutRes] = await Promise.all([fetch(origin + '/style.css'), fetch(origin + '/about/')]);
      const cssText = await cssRes.text();
      const aboutText = await aboutRes.text();
      assert.equal(aboutText, cssText);
      values.add(cssText);
    } finally {
      srv.kill('SIGTERM');
      await new Promise(resolve => srv.once('exit', resolve));
    }
  }
  assert.deepEqual(values, new Set(['old', 'new']));
});

test('font.mjs: fetch timeout signal, distinct stretch/style CSS faces sharing one binary, and range in --next', (t) => {
  const root = tempDir(t);
  const mock = join(root, 'mock.mjs');
  writeFileSync(
    mock,
    `const seen = new Set();
     globalThis.fetch = async (url, options) => {
       if (!options?.signal) throw Error('Missing timeout');
       if (url.includes('googleapis')) {
         return new Response(['normal', 'condensed'].map(width =>
           '@font-face{font-weight:300 800;font-stretch:' + width + ';src:url(https://local/a.woff2)}'
           + '@font-face{font-weight:400;font-style:italic;src:url(https://local/b.woff2)}'
         ).join(''));
       }
       if (seen.has(url)) throw Error('Duplicate fetch');
       seen.add(url);
       return new Response('wOF2fixture');
     };`,
  );
  const fonts = join(root, 'fonts');
  const runFont = (...opts) => execFileSync(
    process.execPath,
    ['--import', mock, join(SCRIPTS, 'font.mjs'), 'google', 'Demo', '300..800', '--dir', fonts, ...opts],
    { encoding: 'utf8', stdio: 'pipe', cwd: root },
  );

  const faces = runFont();
  assert.equal((faces.match(/@font-face/g) || []).length, 3);
  assert.match(faces, /font-stretch: condensed/);
  assert.match(faces, /font-style: italic/);
  assert.match(runFont('--next'), /weight: '300 800'/);
});
