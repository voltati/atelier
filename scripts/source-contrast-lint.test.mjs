import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { activeCSS, scripts, styles } from './lib/source.mjs';

const CONTRAST_CLI = join(import.meta.dirname, 'contrast.mjs');
const LINT_CLI = join(import.meta.dirname, 'design-lint.mjs');

function makeTemp(t, prefix = 'atelier-b1-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function runCli(script, args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

function minimalPage({ head = '', body = '', css = null }) {
  const link = css !== null ? '<link rel="stylesheet" href="css/site.css">' : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Test Page</title>
  ${link}
  ${head}
</head>
<body>
  <a href="#main">Skip</a>
  <main id="main">
    <h1>Heading</h1>
    ${body}
  </main>
</body>
</html>`;
}

const VALID_CSS = `
:root { --ink: #000; --ground: #fff; }
a:focus-visible { outline: 2px solid currentColor; }
@media (prefers-reduced-motion: reduce) {
  a { transition: none; }
}
`;

// ---------------- R1: scripts/lib/source.mjs ----------------

test('R1: @import cascade order lets importing file override imported tokens (fail->pass and pass->fail)', t => {
  // fail -> pass: tokens.css has low-contrast --ink, site.css overrides it to #000
  const passDir = makeTemp(t);
  mkdirSync(join(passDir, 'css'));
  writeFileSync(join(passDir, 'index.html'), minimalPage({ css: true }));
  writeFileSync(join(passDir, 'css/tokens.css'), ':root { --ink: #eee; --ground: #fff; }');
  writeFileSync(join(passDir, 'css/site.css'), '@import "tokens.css";\n:root { --ink: #000; }');

  const passFiles = styles(passDir);
  assert.deepEqual(passFiles, [join(passDir, 'css/tokens.css'), join(passDir, 'css/site.css')]);
  const passRes = runCli(CONTRAST_CLI, ['--check', '--require-root', ...passFiles.flatMap(f => ['--css', f]), '--json']);
  assert.equal(passRes.status, 0, passRes.stderr);

  // pass -> fail: tokens.css passes, site.css overrides --ink to #eee
  const failDir = makeTemp(t);
  mkdirSync(join(failDir, 'css'));
  writeFileSync(join(failDir, 'index.html'), minimalPage({ css: true }));
  writeFileSync(join(failDir, 'css/tokens.css'), ':root { --ink: #000; --ground: #fff; }');
  writeFileSync(join(failDir, 'css/site.css'), '@import "tokens.css";\n:root { --ink: #eee; }');

  const failFiles = styles(failDir);
  assert.deepEqual(failFiles, [join(failDir, 'css/tokens.css'), join(failDir, 'css/site.css')]);
  const failRes = runCli(CONTRAST_CLI, ['--check', '--require-root', ...failFiles.flatMap(f => ['--css', f]), '--json']);
  assert.notEqual(failRes.status, 0);
  const report = JSON.parse(failRes.stdout);
  assert.ok(report.coreFails.some(m => m.includes('--ink') && m.includes('--ground')));
});

test('R1: @import cycles terminate safely without infinite recursion', t => {
  const dir = makeTemp(t);
  mkdirSync(join(dir, 'css'));
  writeFileSync(join(dir, 'index.html'), minimalPage({ css: true }));
  writeFileSync(join(dir, 'css/site.css'), '@import "b.css";\nbody { color: #000; }');
  writeFileSync(join(dir, 'css/b.css'), '@import "site.css";\nbody { background: #fff; }');

  const files = styles(dir);
  assert.deepEqual(files, [join(dir, 'css/b.css'), join(dir, 'css/site.css')]);
});

test('R1: missing index.html returns empty results and design-lint --json emits valid JSON without crashing', t => {
  const dir = makeTemp(t);
  assert.deepEqual(styles(dir), []);
  assert.equal(scripts(dir), '');

  const res = runCli(LINT_CLI, ['--dir', dir, '--json']);
  assert.equal(res.status, 1);
  const report = JSON.parse(res.stdout);
  assert.equal(report.ok, false);
  assert.ok(report.fails.includes('index.html exists'));
  assert.ok(report.fails.includes('Missing active stylesheet'));
});

test('R1: directory href/src, malformed percent-encoding, and invalid URLs are skipped cleanly', t => {
  const dir = makeTemp(t);
  mkdirSync(join(dir, 'css'));
  mkdirSync(join(dir, 'js'));
  writeFileSync(join(dir, 'css/real.css'), VALID_CSS);
  writeFileSync(join(dir, 'js/real.js'), 'export const ok = 1;');
  writeFileSync(
    join(dir, 'index.html'),
    minimalPage({
      head: `
        <link rel="stylesheet" href="/css/">
        <link rel="stylesheet" href="/">
        <link rel="stylesheet" href="/css/%ZZ.css">
        <link rel="stylesheet" href="http://[::invalid/a.css">
        <link rel="stylesheet" href="/css/real.css">
        <script type="module" src="./js/"></script>
        <script type="module" src="/js/%ZZ.js"></script>
        <script type="module" src="http://[::invalid/a.js"></script>
        <script type="module" src="/js/real.js"></script>
      `,
    }),
  );

  assert.deepEqual(styles(dir), [join(dir, 'css/real.css')]);
  assert.equal(scripts(dir), 'export const ok = 1;');
});

test('R1: quoted @import and url() preserve spaces inside quotes', t => {
  const dir = makeTemp(t);
  mkdirSync(join(dir, 'css'));
  writeFileSync(join(dir, 'index.html'), minimalPage({ css: true }));
  writeFileSync(join(dir, 'css/my theme.css'), ':root { --a: #000; }');
  writeFileSync(join(dir, 'css/other theme.css'), ':root { --b: #111; }');
  writeFileSync(join(dir, 'css/single quote.css'), ':root { --c: #222; }');
  writeFileSync(join(dir, 'css/bare.css'), ':root { --d: #333; }');
  writeFileSync(
    join(dir, 'css/site.css'),
    [
      '@import "my theme.css";',
      '@import url("other theme.css") screen;',
      "@import url('single quote.css');",
      '@import url(bare.css);',
      'body { color: var(--a); }',
    ].join('\n'),
  );

  assert.deepEqual(styles(dir), [
    join(dir, 'css/my theme.css'),
    join(dir, 'css/other theme.css'),
    join(dir, 'css/single quote.css'),
    join(dir, 'css/bare.css'),
    join(dir, 'css/site.css'),
  ]);
});

test('R1: first <base> element with href is used (ignoring earlier <base target="_blank">)', t => {
  const dir = makeTemp(t);
  mkdirSync(join(dir, 'sub/css'), { recursive: true });
  mkdirSync(join(dir, 'sub/js'), { recursive: true });
  writeFileSync(join(dir, 'sub/css/site.css'), VALID_CSS);
  writeFileSync(join(dir, 'sub/js/app.js'), 'export const x = 42;');
  writeFileSync(
    join(dir, 'index.html'),
    minimalPage({
      head: `
        <base target="_blank">
        <base href="/sub/">
        <base href="/ignored/">
        <link rel="stylesheet" href="css/site.css">
        <script type="module" src="js/app.js"></script>
      `,
    }),
  );

  assert.deepEqual(styles(dir), [join(dir, 'sub/css/site.css')]);
  assert.equal(scripts(dir), 'export const x = 42;');
});

test('R1: symlinks escaping site root are ignored while internal symlinks still resolve', t => {
  const outside = makeTemp(t, 'atelier-outside-');
  const site = makeTemp(t, 'atelier-site-');
  mkdirSync(join(site, 'css'));
  mkdirSync(join(site, 'js'));
  writeFileSync(join(outside, 'secret.css'), 'body { color: red; }');
  writeFileSync(join(outside, 'secret.js'), 'window.pwn = true;');
  writeFileSync(join(site, 'css/real.css'), VALID_CSS);
  writeFileSync(join(site, 'js/real.js'), 'export const safe = true;');

  symlinkSync(join(outside, 'secret.css'), join(site, 'css/escape.css'));
  symlinkSync(join(outside, 'secret.js'), join(site, 'js/escape.js'));
  symlinkSync(join(site, 'css/real.css'), join(site, 'css/alias.css'));

  writeFileSync(
    join(site, 'index.html'),
    minimalPage({
      head: `
        <link rel="stylesheet" href="css/escape.css">
        <link rel="stylesheet" href="css/alias.css">
        <script type="module" src="js/escape.js"></script>
        <script type="module" src="js/real.js"></script>
      `,
    }),
  );

  assert.deepEqual(styles(site), [join(site, 'css/alias.css')]);
  assert.equal(scripts(site), 'export const safe = true;');
});

// ---------------- R2: activeCSS comment stripping ----------------

test('R2: activeCSS strips inline comments while preserving quoted strings and unquoted url()', () => {
  const strippedTransition = activeCSS('a { transition: /* all */ opacity 0.2s; }');
  assert.doesNotMatch(strippedTransition, /\btransition\s*:\s*all\b/i);
  assert.match(strippedTransition, /opacity 0\.2s/);

  const strippedSelector = activeCSS('a /* :focus-visible */ { color: red; }');
  assert.doesNotMatch(strippedSelector, /:focus-visible/);

  const strippedMedia = activeCSS('@media /* (prefers-reduced-motion: reduce) */ screen { a { color: red; } }');
  assert.doesNotMatch(strippedMedia, /prefers-reduced-motion/);

  const keptString = activeCSS('a::after { content: "/* keep */"; } b::after { content: \'escaped \\\' /* keep */\'; }');
  assert.match(keptString, /content:\s*"\/\* keep \*\/"/);
  assert.match(keptString, /escaped \\' \/\* keep \*\//);

  const keptUrl = activeCSS('a { background: url(https://site.invalid/a/*b*/c.png); /* drop */ }');
  assert.match(keptUrl, /url\(https:\/\/site\.invalid\/a\/\*b\*\/c\.png\)/);
  assert.doesNotMatch(keptUrl, /drop/);
});

test('R2: design-lint respects inline comment stripping for transition: all, :focus-visible, and reduced-motion', t => {
  // 1. transition: /* all */ opacity 0.2s should PASS design-lint
  const passDir = makeTemp(t);
  mkdirSync(join(passDir, 'css'));
  writeFileSync(join(passDir, 'index.html'), minimalPage({ css: true }));
  writeFileSync(join(passDir, 'css/site.css'), VALID_CSS + '\na { transition: /* all */ opacity 0.2s; }\n');
  const passRes = runCli(LINT_CLI, ['--dir', passDir, '--json']);
  assert.equal(passRes.status, 0, passRes.stdout);

  // 2. a /* :focus-visible */ and @media /* (prefers-reduced-motion: reduce) */ must FAIL both checks
  const failDir = makeTemp(t);
  mkdirSync(join(failDir, 'css'));
  writeFileSync(join(failDir, 'index.html'), minimalPage({ css: true }));
  writeFileSync(
    join(failDir, 'css/site.css'),
    `a /* :focus-visible */ { color: red; }
     @media /* (prefers-reduced-motion: reduce) */ screen { a { color: red; } }`,
  );
  const failRes = runCli(LINT_CLI, ['--dir', failDir, '--json']);
  assert.equal(failRes.status, 1);
  const report = JSON.parse(failRes.stdout);
  assert.ok(report.fails.includes('CSS defines :focus-visible styling'));
  assert.ok(report.fails.includes('Respects prefers-reduced-motion'));
});

// ---------------- R3: scripts/contrast.mjs ----------------

test('R3: @layer wrappers on :root/html satisfy --require-root while conditional @media inside @layer still fails', t => {
  const dir = makeTemp(t);
  const css = join(dir, 'site.css');

  writeFileSync(css, '@layer tokens { :root { --ink: #000; --ground: #fff; } }');
  assert.equal(runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']).status, 0);

  writeFileSync(css, '@layer base { @layer tokens { html { --ground: #fff; } :root { --ink: #000; } } }');
  assert.equal(runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']).status, 0);

  writeFileSync(css, '@layer tokens { :root { --ink: #000; --ground: #fff; } @media print { :root { --ink: #fff; } } }');
  const failRes = runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']);
  assert.notEqual(failRes.status, 0);
  const report = JSON.parse(failRes.stdout);
  assert.ok(report.coreFails.some(m => m.startsWith('@media print :root')));
});

test('R3: conditional non-root selector inherits unconditional overrides for the same selector', t => {
  const dir = makeTemp(t);
  const css = join(dir, 'site.css');

  // Unconditional dark body ground (#111) preserved under @media override (--ink: #eee) -> PASS
  writeFileSync(
    css,
    `:root { --ink: #000; --ground: #fff; }
     body { --ground: #111; --ink: #f5f5f5; }
     @media (prefers-contrast: more) { body { --ink: #eee; } }`,
  );
  const passRes = runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']);
  assert.equal(passRes.status, 0, passRes.stderr);

  // Low-contrast override against unconditional dark body ground (#222 on #111) -> FAIL
  writeFileSync(
    css,
    `:root { --ink: #000; --ground: #fff; }
     body { --ground: #111; --ink: #f5f5f5; }
     @media (prefers-contrast: more) { body { --ink: #222; } }`,
  );
  const failRes = runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']);
  assert.notEqual(failRes.status, 0);
  const report = JSON.parse(failRes.stdout);
  assert.ok(report.coreFails.some(m => m.includes('@media (prefers-contrast: more) body')));
});

test('R3: non-color scopes do not duplicate base pairs/failures, while referenced-token overrides are evaluated', t => {
  const dir = makeTemp(t);
  const css = join(dir, 'site.css');

  // Failing base + layout-only .card scope -> single failure (base only, no .card duplicate)
  writeFileSync(
    css,
    `:root { --ink: #eee; --ground: #fff; }
     .card { --gap: 1rem; --radius: 8px; }`,
  );
  const noDupRes = runCli(CONTRAST_CLI, ['--css', css, '--json']);
  const noDup = JSON.parse(noDupRes.stdout);
  assert.equal(noDup.coreFails.length, 1);
  assert.ok(noDup.coreFails[0].startsWith('base '));
  assert.equal(noDup.pairs.some(p => p.scope === '.card'), false);

  // Non-root scope overriding a token referenced by --ink MUST be evaluated
  writeFileSync(
    css,
    `:root { --brand: #000; --ink: var(--brand); --ground: #fff; }
     .card { --gap: 1rem; }
     .accent { --brand: #eee; }`,
  );
  const refRes = runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']);
  assert.notEqual(refRes.status, 0);
  const refReport = JSON.parse(refRes.stdout);
  assert.equal(refReport.pairs.some(p => p.scope === '.card'), false);
  assert.ok(refReport.coreFails.some(m => m.startsWith('.accent ')));
});

test('R3: cyclic custom properties with fallbacks fail as invalid while absent fallbacks pass', t => {
  const dir = makeTemp(t);
  const css = join(dir, 'site.css');

  // Absent fallback passes
  writeFileSync(css, ':root { --ink: var(--absent, #000); --ground: #fff; }');
  assert.equal(runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']).status, 0);

  // Direct self-cycle with fallback fails
  writeFileSync(css, ':root { --ink: var(--ink, #000); --ground: #fff; }');
  const direct = runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']);
  assert.notEqual(direct.status, 0);
  assert.ok(JSON.parse(direct.stdout).missing.includes('base unresolved --ink'));

  // Mutual cycle with fallback fails
  writeFileSync(css, ':root { --a: var(--b); --b: var(--a, #000); --ink: var(--a); --ground: #fff; }');
  const mutual = runCli(CONTRAST_CLI, ['--check', '--require-root', '--css', css, '--json']);
  assert.notEqual(mutual.status, 0);
  assert.ok(JSON.parse(mutual.stdout).missing.includes('base unresolved --ink'));
});

test('R3: positional --check enforces gamut, splits slash outside parens, and clamps alpha >= 1 as opaque', () => {
  // Out of gamut fails under --check
  const oog = runCli(CONTRAST_CLI, ['--check', 'rgb(999,999,999)/#000']);
  assert.notEqual(oog.status, 0);

  // Slash-alpha inside parens parses cleanly
  const slashAlpha = runCli(CONTRAST_CLI, ['--check', 'rgb(0 0 0 / 1)/#fff', '--json']);
  assert.equal(slashAlpha.status, 0, slashAlpha.stderr);
  assert.equal(JSON.parse(slashAlpha.stdout)[0].ratio, 21);

  // Alpha >= 1 clamped to opaque 1
  for (const fg of ['rgba(0,0,0,2)', 'rgb(0 0 0 / 150%)', 'rgb(0 0 0 / 100%)']) {
    const res = runCli(CONTRAST_CLI, ['--check', `${fg}/#fff`, '--json']);
    assert.equal(res.status, 0, `${fg} failed: ${res.stderr}`);
    assert.equal(JSON.parse(res.stdout)[0].ratio, 21);
  }

  // Alpha < 1 (including negative) rejected as translucent
  for (const fg of ['rgb(0 0 0 / 0)', 'rgba(0,0,0,0.2)', 'rgb(0 0 0 / 50%)', 'rgba(0,0,0,-0.5)']) {
    const res = runCli(CONTRAST_CLI, ['--check', `${fg}/#fff`]);
    assert.notEqual(res.status, 0, `${fg} should fail`);
    assert.match(res.stderr, /Translucent color requires a known background/);
  }
});

// ---------------- R4: scripts/design-lint.mjs ----------------

test('R4: input type=button value and type=image alt count as accessible names; missing/blank still fail', t => {
  const passDir = makeTemp(t);
  mkdirSync(join(passDir, 'css'));
  writeFileSync(join(passDir, 'css/site.css'), VALID_CSS);
  writeFileSync(
    join(passDir, 'index.html'),
    minimalPage({
      css: true,
      body: `
        <input type="button" value="Save">
        <input type="image" alt="Go" src="go.png">
      `,
    }),
  );
  const passRes = runCli(LINT_CLI, ['--dir', passDir, '--json']);
  assert.equal(passRes.status, 0, passRes.stdout);

  const failDir = makeTemp(t);
  mkdirSync(join(failDir, 'css'));
  writeFileSync(join(failDir, 'css/site.css'), VALID_CSS);
  writeFileSync(
    join(failDir, 'index.html'),
    minimalPage({
      css: true,
      body: `
        <input id="btn-empty" type="button">
        <input id="btn-blank" type="button" value="   ">
        <input id="img-empty" type="image" src="go.png">
        <input id="txt-val" type="text" value="Not a label">
      `,
    }),
  );
  const failRes = runCli(LINT_CLI, ['--dir', failDir, '--json']);
  assert.equal(failRes.status, 1);
  const formFails = JSON.parse(failRes.stdout).fails.filter(f => f.startsWith('Form control'));
  assert.deepEqual(
    formFails.map(f => f.split(' ')[2]),
    ['#btn-empty', '#btn-blank', '#img-empty', '#txt-val'],
  );
});

test('R4: empty wrapping <label> does not overwrite a valid explicit <label for="x">', t => {
  const passDir = makeTemp(t);
  mkdirSync(join(passDir, 'css'));
  writeFileSync(join(passDir, 'css/site.css'), VALID_CSS);
  writeFileSync(
    join(passDir, 'index.html'),
    minimalPage({
      css: true,
      body: `
        <label for="x">Email</label>
        <label><input id="x" type="email"></label>
      `,
    }),
  );
  const passRes = runCli(LINT_CLI, ['--dir', passDir, '--json']);
  assert.equal(passRes.status, 0, passRes.stdout);

  // Conflicting wrapping <label for="other"> must NOT satisfy #y
  const failDir = makeTemp(t);
  mkdirSync(join(failDir, 'css'));
  writeFileSync(join(failDir, 'css/site.css'), VALID_CSS);
  writeFileSync(
    join(failDir, 'index.html'),
    minimalPage({
      css: true,
      body: `
        <label for="other">Other <input id="y" type="text"></label>
      `,
    }),
  );
  const failRes = runCli(LINT_CLI, ['--dir', failDir, '--json']);
  assert.equal(failRes.status, 1);
  const formFails = JSON.parse(failRes.stdout).fails.filter(f => f.startsWith('Form control'));
  assert.deepEqual(formFails.map(f => f.split(' ')[2]), ['#y']);
});

test('R4: empty or comment-only stylesheet emits a single Missing active stylesheet failure', t => {
  for (const cssBody of [null, '/* only comments */']) {
    const dir = makeTemp(t);
    if (cssBody !== null) {
      mkdirSync(join(dir, 'css'));
      writeFileSync(join(dir, 'css/site.css'), cssBody);
    }
    writeFileSync(join(dir, 'index.html'), minimalPage({ css: cssBody !== null }));
    const res = runCli(LINT_CLI, ['--dir', dir, '--json']);
    assert.equal(res.status, 1);
    const { fails } = JSON.parse(res.stdout);
    const cssFails = fails.filter(f => /stylesheet|No CSS files/i.test(f));
    assert.deepEqual(cssFails, ['Missing active stylesheet']);
  }
});
