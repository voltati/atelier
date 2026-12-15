#!/usr/bin/env node
// Self-host a font (performance + no third-party request): downloads woff2 files and prints
// @font-face CSS plus <link rel="preload"> tags, or with --next a next/font/local snippet.
//   node font.mjs fontshare <slug> <weights>        e.g. fontshare satoshi 400,500,700
//   node font.mjs google "<Family Name>" <weights>  e.g. google "Inter Tight" 400,600   (variable: 100..900)
//                                                   axes: google "Instrument Sans" "wdth,wght@75..100,400..700"
//   options: --italic  --ext (also latin-ext: Polish, Czech, Turkish...)  --dir public/fonts  --as "Display"
//            --next  write to src/fonts and print a next/font/local block for src/app/fonts.ts
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a === '--italic' || a === '--ext' || a === '--next'));
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i > -1 ? args[i + 1] : d; };
const [provider, family, weights = '400'] = args.filter((a, i) => !a.startsWith('--') && !['--dir', '--as'].includes(args[i - 1]));
if (!provider || !family) {
  console.error('usage: node font.mjs <fontshare|google> <family> <weights> [--italic] [--as Name] [--dir public/fonts]');
  process.exit(1);
}
const next = flags.has('--next');
const URL_BASE = opt('url-base', next ? '/fonts/' : '../fonts/');
const SAVED = new Map();
const dir = path.resolve(opt('dir', next ? 'src/fonts' : 'public/fonts'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

function parseFaceWeights(weight) {
  const parts = weight.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 1 || parts.length > 2) throw Error('Invalid font weight ' + weight);
  const nums = parts.map(Number);
  if (!nums.every((n) => Number.isFinite(n) && n >= 1 && n <= 1000)) {
    throw Error('Invalid font weight ' + weight);
  }
  if (nums.length === 2 && nums[0] > nums[1]) {
    throw Error('Invalid font weight ' + weight);
  }
  return nums;
}

let cssUrl;
if (provider === 'fontshare') {
  const ws = weights.split(',').flatMap((w) => (flags.has('--italic') ? [w, `${+w + 1}`] : [w])).join(',');
  cssUrl = `https://api.fontshare.com/v2/css?f[]=${family}@${ws}&display=swap`;
} else if (provider === 'google') {
  // Raw axis spec passes through, e.g. "wdth,wght@75..100,400..700" for a width axis.
  const range = weights.includes('..') ? weights : weights.split(',').join(';');
  const axis = weights.includes('@') ? weights
    : flags.has('--italic') ? `ital,wght@${range.split(';').flatMap((w) => [`0,${w}`, `1,${w}`]).join(';')}` : `wght@${range}`;
  cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:${axis}&display=swap`;
} else { console.error('provider must be fontshare or google'); process.exit(1); }

const res = await fetch(cssUrl, { signal:AbortSignal.timeout(15000), headers: { 'user-agent': UA } });
if (!res.ok) { console.error(`font CSS request failed ${res.status}: ${cssUrl}`); process.exit(1); }
const css = await res.text();
const blocks = css.match(/@font-face\s*{[^}]+}/g) || [];
// Google splits by unicode subset; keep latin + latin-ext only.
const keep = blocks.filter((b, i) => provider !== 'google' || /\/\* latin(-ext)? \*\//.test(css.slice(css.lastIndexOf('/*', css.indexOf(b)), css.indexOf(b))) || !/unicode-range/.test(b));
const name = opt('as', family.replace(/(^|-)(\w)/g, (_, s, c) => (s ? ' ' : '') + c.toUpperCase()));
if (!/^[\p{L}\p{M}\p{N} _-]+$/u.test(name)) throw Error('Use --as with a plain local family name');
const out = [];
const preloads = [];
const localEntries = [];
const downloads = new Map(), descriptors = [];
const VARS = new Map(); // [hash,style,range,stretch] -> { idx, weights } for variable fonts served as one file
const pendingWrites = new Map(); // hash -> { file, buf }
const wanted = new Set(weights.split(','));
for (const b of keep) {
  const src = (b.match(/url\(['"]?([^'")]+\.woff2)['"]?\)/) || [])[1];
  if (!src) continue;
  const weight = (b.match(/font-weight:\s*([^;]+);/) || [])[1]?.trim() || '400';
  const style = (b.match(/font-style:\s*([^;]+);/) || [])[1]?.trim() || 'normal';
  const range = (b.match(/unicode-range:\s*([^;]+);/) || [])[1]?.trim();
  const stretch = (b.match(/font-stretch:\s*([^;]+);/) || [])[1]?.trim();
  const subset = range && /U\+0100/.test(range) && !/U\+0000/.test(range) ? '-ext' : '';
  if (subset && !flags.has('--ext')) continue;
  if (provider === 'fontshare' && !wanted.has(String(+weight - (style === 'italic' ? 1 : 0))) && !wanted.has(weight)) continue;
  const faceWeights = parseFaceWeights(weight);
  const url = new URL(src, cssUrl).href;
  descriptors.push({ url, weight, faceWeights, style, range, stretch, subset });
}
if (!descriptors.length) { console.error('no woff2 found in provider CSS'); process.exit(1); }
const pending = [...new Set(descriptors.map((face) => face.url))];
async function download() {
  while (pending.length) {
    const url = pending.shift();
    const response = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Error('Font request failed ' + response.status);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.subarray(0, 4).toString() !== 'wOF2') throw Error('Invalid WOFF2 for ' + url);
    downloads.set(url, bytes);
  }
}
await Promise.all(Array.from({ length: 3 }, download));
for (const { url, faceWeights, style, range, stretch, subset } of descriptors) {
  const buf = downloads.get(url);
  const hash = createHash('sha256').update(buf).digest('hex');
  const face = JSON.stringify([hash, style, range, stretch]);
  const existing = VARS.get(face);
  if (existing) {
    existing.weights.push(...faceWeights);
    const lo = Math.min(...existing.weights), hi = Math.max(...existing.weights);
    const descriptor = lo === hi ? String(lo) : lo + ' ' + hi;
    out[existing.idx] = out[existing.idx].replace(/font-weight: [^;]+;/, 'font-weight: ' + descriptor + ';');
    localEntries[existing.idx].weight = descriptor;
    continue;
  }
  const lo = Math.min(...faceWeights), hi = Math.max(...faceWeights);
  const descriptor = lo === hi ? String(lo) : lo + ' ' + hi;
  const file = SAVED.get(hash) || name.toLowerCase().replace(/\s+/g, '-') + '-' + hash.slice(0, 12) + '.woff2';
  if (!SAVED.has(hash)) pendingWrites.set(hash, { file, buf });
  SAVED.set(hash, file);
  VARS.set(face, { idx: out.length, weights: [...faceWeights] });
  out.push(`@font-face {\n  font-family: '${name}';\n  src: url('${URL_BASE}${file}') format('woff2');\n  font-weight: ${descriptor};\n  font-style: ${style};${stretch ? `\n  font-stretch: ${stretch};` : ''}\n  font-display: swap;${range ? `\n  unicode-range: ${range};` : ''}\n}`);
  const rel = path.relative(path.resolve('src/app'), path.join(dir, file)).split(path.sep).join('/');
  localEntries.push({ path: rel.startsWith('.') ? rel : `./${rel}`, weight: descriptor, style });
  if (!subset && style === 'normal') preloads.push(`<link rel="preload" href="${URL_BASE.replace(/^\.\.\//, '')}${file}" as="font" type="font/woff2" crossorigin />`);
}
if (!out.length) { console.error('no woff2 found in provider CSS'); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
for (const { file, buf } of pendingWrites.values()) {
  fs.writeFileSync(path.join(dir, file), buf);
  console.error(`saved ${file} (${Math.round(buf.length / 1024)} KB)`);
}
if (next) {
  const seenLocal = new Set();
  const local = [];
  for (const entry of localEntries) {
    const key = JSON.stringify([entry.path, entry.weight, entry.style]);
    if (seenLocal.has(key)) continue;
    seenLocal.add(key);
    local.push(`    { path: '${entry.path}', weight: '${entry.weight}', style: '${entry.style}' },`);
  }
  const id = name.replace(/[^a-z0-9]+(.)?/gi, (_, c) => (c ? c.toUpperCase() : '')).replace(/^./, (c) => c.toLowerCase());
  const cssVar = `--font-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  console.log(`// src/app/fonts.ts  (add ${id}.variable to <html className>, use var(${cssVar}) in CSS)
import localFont from 'next/font/local';
export const ${id} = localFont({
  src: [
${local.join('\n')}
  ],
  variable: '${cssVar}',
  display: 'swap',
});`);
  process.exit(0);
}
console.log(`/* ${family} (${provider}) */\n${out.join('\n')}`);
console.error(`\n<!-- preload in the layout <head> (only fonts used above the fold) -->\n${[...new Set(preloads)].slice(0, 2).join('\n')}`);
