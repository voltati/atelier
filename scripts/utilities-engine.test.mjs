import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { cases, prepare } from './benchmark.mjs';

const SCRIPTS = import.meta.dirname;

test('R19: font.mjs validates all weights and downloads before creating dir or writing files', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atelier-r19-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  // 1. Face 1 valid, Face 2 invalid weight -> dir not created, zero files written
  for (const badWeight of ['bold', '700 400', '400 500 600', '0']) {
    const outDir = join(dir, 'fonts-' + badWeight.replace(/\s+/g, '-'));
    const mock = join(dir, 'mock-bad-weight.mjs');
    writeFileSync(mock, `
      globalThis.fetch = async (url) => {
        if (url.includes('googleapis')) {
          return new Response(
            "@font-face{font-weight:400;font-style:normal;src:url(https://example.invalid/a.woff2)}" +
            "@font-face{font-weight:${badWeight};font-style:normal;src:url(https://example.invalid/b.woff2)}"
          );
        }
        return new Response('wOF2fixture');
      };
    `);
    const res = spawnSync(process.execPath, ['--import', mock, join(SCRIPTS, 'font.mjs'), 'google', 'Demo', '400,700', '--dir', outDir], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.notEqual(res.status, 0, `expected non-zero exit for weight "${badWeight}"`);
    assert.equal(existsSync(outDir), false, `expected ${outDir} not to be created for invalid weight "${badWeight}"`);
  }

  // 2. Download failure (404 / non-WOFF2) on face 2 -> dir not created, zero files written
  for (const mode of ['404', 'not-woff2']) {
    const outDir = join(dir, 'fonts-' + mode);
    const mock = join(dir, `mock-${mode}.mjs`);
    writeFileSync(mock, `
      globalThis.fetch = async (url) => {
        if (url.includes('googleapis')) {
          return new Response(
            "@font-face{font-weight:400;font-style:normal;src:url(https://example.invalid/a.woff2)}" +
            "@font-face{font-weight:700;font-style:normal;src:url(https://example.invalid/b.woff2)}"
          );
        }
        if (url.endsWith('a.woff2')) return new Response('wOF2fixtureA');
        return ${mode === '404' ? "new Response('missing', { status: 404 })" : "new Response('NOT_WOFF2')"};
      };
    `);
    const res = spawnSync(process.execPath, ['--import', mock, join(SCRIPTS, 'font.mjs'), 'google', 'Demo', '400,700', '--dir', outDir], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.notEqual(res.status, 0, `expected non-zero exit for ${mode}`);
    assert.equal(existsSync(outDir), false, `expected ${outDir} not to be created on ${mode}`);
  }
});

test('R19: font.mjs deduplicates --next localFont src entries across font-stretch/unicode-range faces', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atelier-r19-next-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const mock = join(dir, 'mock-stretch.mjs');
  writeFileSync(mock, `
    globalThis.fetch = async (url) => {
      if (url.includes('googleapis')) {
        return new Response([
          "@font-face{font-weight:400;font-style:normal;font-stretch:75%;src:url(https://example.invalid/var.woff2)}",
          "@font-face{font-weight:400;font-style:normal;font-stretch:100%;src:url(https://example.invalid/var.woff2)}",
          "@font-face{font-weight:700;font-style:italic;font-stretch:100%;src:url(https://example.invalid/var.woff2)}",
        ].join('\\n'));
      }
      return new Response('wOF2variable');
    };
  `);
  const out = execFileSync(
    process.execPath,
    ['--import', mock, join(SCRIPTS, 'font.mjs'), 'google', 'Demo', '400,700', '--next'],
    { cwd: dir, encoding: 'utf8' },
  );
  const normalMatches = out.match(/weight: '400', style: 'normal'/g) || [];
  const italicMatches = out.match(/weight: '700', style: 'italic'/g) || [];
  assert.equal(normalMatches.length, 1, `expected single deduplicated normal 400 entry, got:\n${out}`);
  assert.equal(italicMatches.length, 1, `expected distinct italic 700 entry preserved, got:\n${out}`);
});

test('R20: benchmark.mjs excludes dot/underscore files and QA sidecars and scans svg/webmanifest for revision hints', (t) => {
  function makeBench(extraWriter) {
    const root = mkdtempSync(join(tmpdir(), 'atelier-r20-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    for (const version of ['old', 'new']) {
      for (const name of cases) {
        const site = join(root, version, name, 'site');
        mkdirSync(site, { recursive: true });
        writeFileSync(join(site, 'index.html'), `<!doctype html><title>${version}</title>`);
        writeFileSync(join(site, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
        writeFileSync(join(site, 'site.webmanifest'), '{"name":"Clean App"}');
        if (extraWriter) extraWriter(site, version, name);
      }
    }
    return root;
  }

  // 1. Excluded files do not enter blind/, clean .svg and .webmanifest pass
  const cleanRoot = makeBench((site) => {
    for (const excluded of [
      '.assets.json',
      '.eslintrc.json',
      '_draft.html',
      '.hidden.js',
      'palette.json',
      'triage.json',
      'impeccable.json',
    ]) {
      writeFileSync(join(site, excluded), '{}');
    }
  });
  prepare(cleanRoot);
  for (const side of ['A', 'B']) {
    const out = join(cleanRoot, 'blind', 'caydi', side);
    assert.ok(existsSync(join(out, 'index.html')));
    assert.ok(existsSync(join(out, 'icon.svg')));
    assert.ok(existsSync(join(out, 'site.webmanifest')));
    for (const excluded of [
      '.assets.json',
      '.eslintrc.json',
      '_draft.html',
      '.hidden.js',
      'palette.json',
      'triage.json',
      'impeccable.json',
    ]) {
      assert.equal(existsSync(join(out, excluded)), false, `${excluded} must be excluded from blind/`);
    }
  }

  // 2. Revision hint inside .svg aborts prepare
  const svgHintRoot = makeBench((site, version, name) => {
    if (version === 'new' && name === 'caydi') {
      writeFileSync(join(site, 'icon.svg'), '<svg><!-- candidate revision --></svg>');
    }
  });
  assert.throws(() => prepare(svgHintRoot), /Revision hint/);
  assert.equal(existsSync(join(svgHintRoot, 'blind')), false);
  assert.equal(existsSync(join(svgHintRoot, 'key.json')), false);

  // 3. Revision hint inside .webmanifest aborts prepare
  const manifestHintRoot = makeBench((site, version, name) => {
    if (version === 'old' && name === 'museum') {
      writeFileSync(join(site, 'site.webmanifest'), '{"name":"atelier v2.0 baseline"}');
    }
  });
  assert.throws(() => prepare(manifestHintRoot), /Revision hint/);
  assert.equal(existsSync(join(manifestHintRoot, 'blind')), false);
  assert.equal(existsSync(join(manifestHintRoot, 'key.json')), false);
});

test('R21: palette.py rejects malformed --crop via argparse and does not inflate score from extra crops', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atelier-r21-palette-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  execFileSync('python3', ['-c', `
from PIL import Image
# Photo A: muted olive-green (lower chroma)
Image.new('RGB', (100, 100), (110, 130, 80)).save('a.png')
# Photo B: vivid cobalt blue (higher chroma)
Image.new('RGB', (100, 100), (0, 60, 230)).save('b.png')
`], { cwd: dir });

  // 1. Malformed --crop arguments exit cleanly with argparse error (no raw ValueError traceback)
  for (const bad of ['noequals', 'a.png=1,2,3', 'a.png=1,2,3,nan', 'a.png=0.8,0,0.5,1', 'a.png=-0.1,0,0.5,1', 'a.png=0,0,0,1']) {
    const res = spawnSync('python3', [join(SCRIPTS, 'palette.py'), 'a.png', '--crop', bad, '--out', 'out'], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.equal(res.status, 2, `expected argparse exit code 2 for --crop ${bad}, got ${res.status}: ${res.stderr}`);
    assert.doesNotMatch(res.stderr, /Traceback|ValueError/, `unexpected traceback for --crop ${bad}: ${res.stderr}`);
  }

  // 2. Extra crops of photo A must NOT inflate photo A's colour above photo B's more saturated colour
  const crops = [];
  for (let i = 0; i < 10; i++) crops.push('--crop', 'a.png=0,0,1,1');
  execFileSync('python3', [join(SCRIPTS, 'palette.py'), 'a.png', 'b.png', ...crops, '--out', 'out'], { cwd: dir });
  const data = JSON.parse(readFileSync(join(dir, 'out', 'palette.json'), 'utf8'));
  assert.equal(data.merged.length, 2);
  assert.deepEqual(data.merged[0].from, ['b.png'], 'vivid b.png must stay ranked above 10x-cropped muted a.png');
  assert.deepEqual(data.merged[1].from, ['a.png']);
  assert.equal('scores' in data.merged[0], false, 'internal scores map must not leak to palette.json');
});

test('R21: triage-photos.py skips corrupt slots cleanly, avoids trailing empty sheets, and prints all saved sheets', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atelier-r21-triage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  // Case 1: 80 valid + 1 corrupt at index 80 (sorted last as z-corrupt.png) -> only 1 sheet
  const set1 = join(dir, 'set1');
  const out1 = join(dir, 'out1');
  execFileSync('python3', ['-c', `
import os
from PIL import Image
os.makedirs(${JSON.stringify(set1)}, exist_ok=True)
im = Image.new('RGB', (40, 40), (240, 120, 40))
for i in range(80):
    im.save(os.path.join(${JSON.stringify(set1)}, f'{i:02d}.png'))
open(os.path.join(${JSON.stringify(set1)}, 'z-corrupt.png'), 'wb').write(b'not-an-image')
`]);
  const run1 = execFileSync('python3', [join(SCRIPTS, 'triage-photos.py'), set1, '--out', out1], { encoding: 'utf8' });
  assert.ok(existsSync(join(out1, 'contact-sheet.jpg')));
  assert.equal(existsSync(join(out1, 'contact-sheet-2.jpg')), false, 'must not create empty trailing contact-sheet-2.jpg');
  assert.match(run1, /contact-sheet\.jpg/);

  // Case 2: Corrupt image at index 0 leaves NO blank slot at (0,0)
  const set2 = join(dir, 'set2');
  const out2 = join(dir, 'out2');
  execFileSync('python3', ['-c', `
import os
from PIL import Image
os.makedirs(${JSON.stringify(set2)}, exist_ok=True)
open(os.path.join(${JSON.stringify(set2)}, '00-corrupt.png'), 'wb').write(b'corrupt')
Image.new('RGB', (100, 100), (255, 255, 255)).save(os.path.join(${JSON.stringify(set2)}, '01-white.png'))
`]);
  execFileSync('python3', [join(SCRIPTS, 'triage-photos.py'), set2, '--out', out2], { encoding: 'utf8' });
  const slot0Brightness = Number(execFileSync('python3', ['-c', `
from PIL import Image
im = Image.open(${JSON.stringify(join(out2, 'contact-sheet.jpg'))})
# Center of slot (0,0) is around (190, 142)
r, g, b = im.getpixel((190, 142))
print((r + g + b) // 3)
`], { encoding: 'utf8' }).trim());
  assert.ok(slot0Brightness > 200, `expected bright valid image in slot 0 (no blank slot), got brightness ${slot0Brightness}`);

  // Case 3: All corrupt -> zero contact sheets and clean message
  const set3 = join(dir, 'set3');
  const out3 = join(dir, 'out3');
  mkdirSync(set3, { recursive: true });
  writeFileSync(join(set3, 'bad.png'), 'corrupt');
  const run3 = execFileSync('python3', [join(SCRIPTS, 'triage-photos.py'), set3, '--out', out3], { encoding: 'utf8' });
  assert.equal(existsSync(join(out3, 'contact-sheet.jpg')), false);
  assert.match(run3, /No contact sheets saved/);

  // Case 4: Multiple sheets (81 valid) -> prints ALL saved sheet paths
  const set4 = join(dir, 'set4');
  const out4 = join(dir, 'out4');
  execFileSync('python3', ['-c', `
import os
from PIL import Image
os.makedirs(${JSON.stringify(set4)}, exist_ok=True)
im = Image.new('RGB', (40, 40), (40, 160, 220))
for i in range(81):
    im.save(os.path.join(${JSON.stringify(set4)}, f'{i:02d}.png'))
`]);
  const run4 = execFileSync('python3', [join(SCRIPTS, 'triage-photos.py'), set4, '--out', out4], { encoding: 'utf8' });
  assert.ok(existsSync(join(out4, 'contact-sheet.jpg')));
  assert.ok(existsSync(join(out4, 'contact-sheet-2.jpg')));
  assert.match(run4, /contact-sheet\.jpg/);
  assert.match(run4, /contact-sheet-2\.jpg/);
});

test('R21: retention.mjs rejects flag-like site args and handles missing .qa/ cleanly', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atelier-r21-retention-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  // 1. Flag-like site argument (--apply without path) exits non-zero with usage error
  const badRes = spawnSync(process.execPath, [join(SCRIPTS, 'retention.mjs'), '--apply'], { encoding: 'utf8' });
  assert.notEqual(badRes.status, 0);
  assert.match(badRes.stderr, /Usage: node scripts\/retention\.mjs SITE \[--apply\]/);

  // 2. Missing .qa/ exits 0 cleanly with 0 B / nothing to clean
  const okRes = spawnSync(process.execPath, [join(SCRIPTS, 'retention.mjs'), dir], { encoding: 'utf8' });
  assert.equal(okRes.status, 0, `expected exit 0 for missing .qa/, got ${okRes.status}: ${okRes.stderr}`);
  assert.match(okRes.stdout, /Nothing to clean.*0 B/i);
});
