#!/usr/bin/env node
// Static design-engineering & accessibility linter for Atelier static websites.
// Usage: node design-lint.mjs --dir <siteDir> [--json]
import { qa } from './lib/limits.mjs';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const isDraft = argv.includes('--draft');
const dirIdx = argv.indexOf('--dir');
const siteDir = resolve(dirIdx >= 0 && argv[dirIdx + 1] ? argv[dirIdx + 1] : (argv.find((a) => !a.startsWith('--')) || '.'));

function read(rel) {
  const p = join(siteDir, rel);
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

function readAll(subdir, ext) {
  const d = join(siteDir, subdir);
  if (!existsSync(d)) return '';
  return readdirSync(d)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => readFileSync(join(d, f), 'utf8'))
    .join('\n');
}

const html = read('index.html');
const html404 = read('404.html');
const css = readAll('css', '.css');
const js = readAll('js', '.js');

const fails = [];
const warns = [];
const check = (cond, msg, isWarn = false) => {
  if (!cond) (isWarn ? warns : fails).push(msg);
};

// Required structure
check(html.length > 0, 'index.html exists');
check(/<html[^>]+lang=["']?[a-z]{2}/i.test(html), 'index.html declares <html lang="...">');
check(/<main\b/i.test(html), 'index.html has <main> landmark');
check((html.match(/<h1\b/gi) || []).length === 1, `index.html has exactly one <h1> (found ${(html.match(/<h1\b/gi) || []).length})`);
check(/<a\b[^>]+href=["']#(?:main|content)["']/i.test(html), 'index.html includes skip link to #main');
check(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\.0)?\b/i.test(html), 'Viewport does not block user zoom');
// <title> length: keep titles concise
{
  const t = (html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '';
  const len = [...t.replace(/&[a-z#0-9]+;/gi, 'x').trim()].length;
  check(len > 0 && len <= 70, `<title> is ${len} chars (keep 1-70): "${t.trim().slice(0, 80)}"`);
}

if (html404) {
  check(/<a\b[^>]+href=["']#(?:main|content)["']/i.test(html404), '404.html includes skip link to #main', isDraft);
  check(/<main\b/i.test(html404), '404.html includes <main> landmark', isDraft);
  check(/<footer\b/i.test(html404), '404.html includes <footer>', true);
} else {
  check(false, '404.html missing', true);
}

// Project & foundation files
for (const reqDoc of qa.advisoryFiles) {
  check(existsSync(join(siteDir, reqDoc)), `${reqDoc} present`, true);
}

// SEO & metadata hygiene + ban third-party Google Maps iframes (400KB+ & cookies)
check(/<meta\b[^>]+name=["']description["'][^>]+content=["'][^"']{20,}/i.test(html), 'index.html includes <meta name="description">', true);
check(/<meta\b[^>]+property=["']og:image["'][^>]+content=["'][^"']+/i.test(html), 'index.html includes og:image meta tag', true);
check(!/<iframe\b[^>]+(?:google\.com\/maps|maps\.google)/i.test(html), 'No embedded Google Maps <iframe> (use direct external Maps link to stay cookie-free & fast)');

// No external CDN/Google Fonts/stock hotlinks
check(
  !/https?:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|images\.unsplash\.com|images\.pexels\.com)/i.test(html + css + js),
  'No external Google Fonts, CDN scripts, or stock image hotlinks',
);

// Visible HTML checks
const visibleHtml = html
  .replace(/<head[\s\S]*?<\/head>/gi, '')
  .replace(/<script[\s\S]*?<\/script>/gi, '')
  .replace(/<style[\s\S]*?<\/style>/gi, '');
const visibleText = visibleHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

check(!/<[^>]*class=["'][^"']*\bmbar\b[^"']*["'][^>]*aria-hidden=["']true["']/i.test(visibleHtml), 'Visible .mbar action bar must not carry aria-hidden="true"');
// Form control labels. Match attribute names separately so data-id and
// quoted text cannot stand in for an id. Compare literal, case-sensitive IDs.
const labelTargets = new Set();
const controls = [];
let wrappingLabel;
const formTags = /<(\/?label|input|textarea|select)(?=\s|>)(?:[^"'>]|"[^"]*"|'[^']*')*>/gi;
for (const [tag, name] of visibleHtml.replace(/<!--[\s\S]*?-->/g, '').matchAll(formTags)) {
  const type = name.toLowerCase();
  if (type === '/label') { wrappingLabel = undefined; continue; }
  const attributes = new Map();
  for (const [, key, double, single, plain] of tag.matchAll(/\s+([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)) {
    attributes.set(key.toLowerCase(), double ?? single ?? plain);
  }
  if (type === 'label') {
    wrappingLabel = attributes;
    if (attributes.get('for')) labelTargets.add(attributes.get('for'));
    continue;
  }
  if (type === 'input' && /^(hidden|radio|checkbox|submit|button)$/i.test(attributes.get('type'))) continue;
  if (attributes.get('aria-label')?.trim() || attributes.get('aria-labelledby')?.trim()) continue;
  const id = attributes.get('id');
  const wrapped = wrappingLabel && !wrappingLabel.has('for');
  controls.push({ tag, id, wrapped });
}
for (const { tag, id, wrapped } of controls) {
  check(labelTargets.has(id) || wrapped, `Form control ${id ? `#${id}` : tag.slice(0, 48)} lacks an explicit <label> or aria-label`);
}

// Semantic button / ARIA guards (catches critical axe aria-allowed-attr and nameless buttons statically)
const badAnchorAria = visibleHtml.match(/<a\b[^>]*\baria-pressed=/gi) || [];
check(badAnchorAria.length === 0, `${badAnchorAria.length} <a> tag(s) use aria-pressed (causes critical axe aria-allowed-attr — use <button type="button" aria-pressed> instead)`);

const buttonRe = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
const namelessButtons = [];
for (const m of visibleHtml.matchAll(buttonRe)) {
  const attrs = m[1] || '';
  const inner = m[2] || '';
  if (/\baria-label(?:ledby)?=/i.test(attrs) || /\btitle=/i.test(attrs)) continue;
  const innerText = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const imgAlt = /<img\b[^>]*\balt=["'][^"']+["']/i.test(inner);
  if (!innerText && !imgAlt) namelessButtons.push(m[0].slice(0, 60));
}
check(namelessButtons.length === 0, `${namelessButtons.length} <button> element(s) lack an accessible name (add text or aria-label)`);

// Images have explicit width/height for CLS
const imgs = visibleHtml.match(/<img\b[^>]*>/gi) || [];
const missingDims = imgs.filter((t) => !(/\bwidth=/i.test(t) && /\bheight=/i.test(t)));
check(missingDims.length === 0, `${missingDims.length} <img> tag(s) missing explicit width/height attributes`, true);

// CSS modern engineering rules
if (css) {
  check(!/\btransition\s*:\s*all\b/i.test(css), 'No "transition: all" in CSS');
  check(!/\bease-in\b(?!-out)/i.test(css), 'No bare "ease-in" curve in CSS (use ease-out or ease-in-out)');
  check(!/\bscale\(\s*0(?:\s*,\s*0)?\s*\)/i.test(css), 'No scale(0) animation start in CSS (start >= 0.9)');
  check(!/\*\s*\{[^}]*transition-duration\s*:\s*\.0?1ms\s*!important/is.test(css), 'Avoid blunt * { transition-duration: 0.01ms !important }');
  check(/:focus-visible\b/.test(css), 'CSS defines :focus-visible styling');
  check(/prefers-reduced-motion/.test(html + css + js), 'Respects prefers-reduced-motion');

  check(/@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/.test(css), 'Hover styles guarded with @media (hover: hover) and (pointer: fine)', true);
  check(/:active\b[^{]*\{[^}]*\b(?:transform|translate|scale|color|background(?:-color)?|opacity|box-shadow|border(?:-color)?|filter)\s*:/i.test(css),
    'Inspect held press and release on a touch control. No explicit press styling detected.', true);
  check(/text-wrap\s*:\s*(?:balance|pretty)/i.test(css), 'Uses text-wrap: balance/pretty', true);
  check(/scroll-margin-top\s*:/i.test(css), 'Uses scroll-margin-top on anchored sections', true);
  check(/@media\s+print\b/i.test(css), 'Includes @media print readability rules', true);
  check(!/\b100vh\b/i.test(css), 'Avoids bare 100vh (prefer 100svh / 100dvh)', true);
  check(!/(?:^|[\s,}])(?:html|body)\s*(?:,\s*(?:html|body)\s*)?\{[^}]*overflow(?:-x)?\s*:\s*hidden/i.test(css), 'html/body use overflow-x: clip, not hidden (hidden breaks position: sticky)', true);
  check(!/(?:^|[\s;{])(?:min-|max-)?width\s*:\s*100vw\b/.test(css),'Avoids 100vw widths (they include the scrollbar and cause horizontal scroll)', true);
  check(!/\bwill-change\s*:\s*all\b/i.test(css), 'No "will-change: all"');
  // Catch silently unused --f-mark (brand lettering defined but never applied to header wordmark)
  if (/--f-mark\s*:/.test(css)) {
    check(/var\(\s*--f-mark\s*\)/.test(css), 'Defined --f-mark token must be applied via var(--f-mark) (do not drop the brand lettering)');
  }
  // Catch SaaS pulsing status-dot clichés that also wreck settledMs
  check(!/\.(?:status-dot|live-dot|pulse-dot)\b[^}]*animation\s*:/is.test(css), 'No pulsing .status-dot / .live-dot badge animations (AI SaaS cliché and hurts settledMs)');
} else {
  check(false, 'No CSS files found under css/');
}

// JS layout reflow guard
if (js) {
  check(!/void\s+[a-z0-9_$.]+\.(?:offsetWidth|offsetHeight)\b/i.test(js), 'No forced layout reflow hack (void el.offsetWidth) in JS: to replay a CSS animation, remove the class, then add it back inside requestAnimationFrame(() => requestAnimationFrame(...)), or use el.animate()');
}

const result = { dir: siteDir, fails, warns, ok: fails.length === 0 };
if (asJson) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`=== Design & Craft Lint (${siteDir}) ===`);
  console.log(`FAILS (${fails.length}):`);
  for (const f of fails) console.log(`  [FAIL] ${f}`);
  console.log(`WARNS (${warns.length}):`);
  for (const w of warns) console.log(`  [WARN] ${w}`);
}
process.exit(fails.length ? 1 : 0);
