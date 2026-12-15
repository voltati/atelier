#!/usr/bin/env node
// favicon.svg + apple-touch-icon.png in the brand's own mark face, rendered by Chromium from the
// site's self-hosted font (no ImageMagick, no system fonts).
// node icons.mjs --dir <site> --text "RL" --font fonts/display.woff2 --ground "oklch(35% .12 27)" --ink "oklch(95% .03 110)"
//   [--size 0.62]  glyph size as a share of the icon  [--radius 0.18]  corner radius share (svg only;
//   iOS rounds the png itself)  [--weight 700] [--letter-spacing -0.02em] [--upper]
// Writes <site>/favicon.svg (a 64 px rendering wrapped in SVG, so the face survives without web
// fonts) and <site>/apple-touch-icon.png (180x180, square, no transparency).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch } from './lib/pw.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i > -1 ? argv[i + 1] : d; };
const site = resolve(opt('--dir', '.'));
let text = opt('--text');
const fontRel = opt('--font');
if (!text || !fontRel) { console.error('usage: icons.mjs --dir <site> --text "RL" --font fonts/x.woff2 --ground <css colour> --ink <css colour>'); process.exit(1); }
if (argv.includes('--upper')) text = text.toUpperCase();
const fontPath = resolve(site,fontRel);
if (!existsSync(fontPath)) { console.error(`font not found: ${fontPath}`); process.exit(1); }
const ground = opt('--ground', 'black');
const ink = opt('--ink', 'white');
const size = Number(opt('--size', '0.62'));
const radius = Number(opt('--radius', '0.18'));
const weight = opt('--weight', '400');
const ls = opt('--letter-spacing', '0');
const fontB64 = readFileSync(fontPath).toString('base64');
const fmt = /\.woff2$/i.test(fontPath) ? 'woff2' : /\.woff$/i.test(fontPath) ? 'woff' : 'truetype';

const page = (px) => `<!doctype html><html><head><style>
@font-face { font-family: Mark; src: url(data:font/${fmt};base64,${fontB64}) format('${fmt}'); font-weight: 100 900; }
html, body { margin: 0; background: transparent; }
.i { width: ${px}px; height: ${px}px; display: grid; place-items: center; background: ${ground}; color: ${ink};
  font: ${weight} ${Math.round(px * size)}px/1 Mark; letter-spacing: ${ls}; white-space: nowrap; overflow: hidden; }
.i span { transform: translateY(0.04em); }
</style></head><body><div class="i"><span>${text.replace(/</g, '&lt;')}</span></div></body></html>`;

const b = await launch();
const shot = async (px) => {
  const p = await b.newPage({ viewport: { width: px, height: px }, deviceScaleFactor: 1 });
  await p.setContent(page(px));
  await p.evaluate(() => document.fonts.ready);
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const {root}=await cdp.send('DOM.getDocument');
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'.i span'});
  const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
  if (!fonts.length || fonts.some(font=>!font.isCustomFont)) throw Error('Mark font failed or missing glyphs: '+fontPath);
  const buf = await p.locator('.i').screenshot({ omitBackground: false });
  await p.close();
  return buf;
};
try {
const touch = await shot(180);
const fav = (await shot(64)).toString('base64');
writeFileSync(join(site, 'apple-touch-icon.png'), touch);
const r = Math.round(64 * radius);
writeFileSync(join(site, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 64 64"><clipPath id="c"><rect width="64" height="64" rx="${r}"/></clipPath><image width="64" height="64" clip-path="url(#c)" href="data:image/png;base64,${fav}"/></svg>\n`);
} finally { await b.close(); }
console.log(`wrote ${join(site, 'favicon.svg')} and ${join(site, 'apple-touch-icon.png')} ("${text}" in ${fontRel})`);
