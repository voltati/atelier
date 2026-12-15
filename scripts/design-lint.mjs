#!/usr/bin/env node
// Static design-engineering & accessibility linter for Atelier static websites.
// Usage: node design-lint.mjs --dir <siteDir> [--json]
import { qa } from './lib/limits.mjs';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const isDraft = argv.includes('--draft');
const dirIdx = argv.indexOf('--dir');
const siteDir = resolve(dirIdx >= 0 && argv[dirIdx + 1] ? argv[dirIdx + 1] : (argv.find((a) => !a.startsWith('--')) || '.'));

function read(rel) {
  const p = join(siteDir, rel);
  return existsSync(p) && statSync(p).isFile() ? readFileSync(p, 'utf8') : '';
}

const html = read('index.html');
const html404 = read('404.html');
import {elements,styles,activeCSS,scripts} from './lib/source.mjs';
const css = styles(siteDir).map(file=>activeCSS(readFileSync(file,'utf8'))).filter(Boolean).join('\n');
const js = scripts(siteDir);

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
  if (siteDir.endsWith('/dist') && reqDoc.endsWith('.md')) continue;
  check(existsSync(join(siteDir, reqDoc)), `${reqDoc} missing`, true);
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
const nodes=elements(html);
const attr=(n,key)=>n?.attrs?.find(a=>a.name===key)?.value;
function content(n) {
  if (!n || attr(n,'aria-hidden')==='true' || ['script','style','select','textarea'].includes(n.tagName)) return '';
  return n.value || attr(n,'alt')?.trim() || (n.childNodes||[]).map(content).join('').trim();
}
const named=n=>attr(n,'aria-label')?.trim() || attr(n,'title')?.trim() ||
  attr(n,'aria-labelledby')?.trim().split(/\s+/).some(id=>id && content(nodes.find(el=>attr(el,'id')===id)));
for (const n of nodes) {
  const id=attr(n,'id');
  const type=(attr(n,'type')||'').trim().toLowerCase();
  if (['input','select','textarea'].includes(n.tagName) && !/^(hidden|submit|reset)$/.test(type)) {
    const inputName=n.tagName==='input'
      ? (type==='button' ? attr(n,'value')?.trim() : type==='image' ? attr(n,'alt')?.trim() : '')
      : '';
    const hasExplicitLabel=Boolean(id && nodes.some(el=>el.tagName==='label' && attr(el,'for')===id && content(el)));
    let hasWrappingLabel=false;
    for(let parent=n.parentNode;parent;parent=parent.parentNode) {
      if(parent.tagName==='label') {
        const forAttr=attr(parent,'for');
        if((forAttr===undefined || (id && forAttr===id)) && content(parent)) {
          hasWrappingLabel=true;
          break;
        }
      }
    }
    check(named(n)||inputName||hasExplicitLabel||hasWrappingLabel, 'Form control '+(id?'#'+id:n.tagName)+' lacks an accessible label');
  }
  if(n.tagName==='button') check(named(n)||content(n),'Button lacks an accessible name');
  if(n.tagName==='a') check(attr(n,'aria-pressed')===undefined,'Anchor uses aria-pressed');
  if(n.tagName==='img') check(['width','height'].every(k=>/^\d+$/.test(attr(n,k)) && +attr(n,k)>0),
    'Image missing explicit width/height attributes',true);
}

// CSS modern engineering rules
check(!!css,'Missing active stylesheet');
if (css) {
  check(!/\btransition\s*:\s*all\b/i.test(css), 'No "transition: all" in CSS');
  check(!/\bease-in\b(?!-out)/i.test(css), 'No bare "ease-in" curve in CSS (use ease-out or ease-in-out)');
  check(!/\bscale\(\s*0(?:\s*,\s*0)?\s*\)/i.test(css), 'No scale(0) animation start in CSS (start >= 0.9)');
  check(!/\*\s*\{[^}]*transition-duration\s*:\s*\.0?1ms\s*!important/is.test(css), 'Avoid blunt * { transition-duration: 0.01ms !important }');
  check(/:focus-visible\b/.test(css), 'CSS defines :focus-visible styling');
  check(/@media[^{]*prefers-reduced-motion\s*:\s*reduce/i.test(css), 'Respects prefers-reduced-motion');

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
