// Screenshot chosen spots of a page at chosen sizes, and report overflow and console errors.
// node look.mjs <url> <outDir> <spec>...
//   spec = name:WxH:Y[:m]   Y = a scroll offset in px, or a CSS selector ("#schedule", ".menu-board")
//   a selector may take an offset after "~": "#schedule~72" scrolls so the element sits 72px below the top
//   :m = phone (touch, 2x)
//   Y = full: scroll through once (reveals settle), back to the top, then one full-page capture
//   Y = 45%: scroll there the way a thumb does (pinned phone bars show; a full-page capture hides them)
// Example: node look.mjs http://127.0.0.1:4411/ shots d1:1440x900:0 d2:1440x900:#schedule~72 m1:390x844:0:m
import { mkdirSync } from 'node:fs';
import { launch } from './lib/pw.mjs';

const [url, outDir, ...specs] = process.argv.slice(2);
if (!url || !outDir || !specs.length) { console.error('usage: look.mjs <url> <outDir> name:WxH:Y[:m] ...'); process.exit(1); }
mkdirSync(outDir, { recursive: true });
const b = await launch();
// Each spec gets its own context, all at once: a fixed 4.6 s of waits per spec adds up when run one by one.
const lines = await Promise.all(specs.map(async (spec) => {
  const [name, size, y = '0', m] = spec.split(':');
  const [w, h] = size.split('x').map(Number);
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: m ? 2 : 1, isMobile: !!m, hasTouch: !!m });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (c) => c.type() === 'error' && errs.push(c.text()));
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForTimeout(3000); // entrances settle
  if (y === 'full') {
    await p.evaluate(async () => {
      for (let v = 0; v < document.documentElement.scrollHeight; v += innerHeight * 0.7) { window.scrollTo(0, v); await new Promise((r) => setTimeout(r, 160)); }
      window.scrollTo(0, 0);
    });
  } else if (/^\d+%$/.test(y)) {
    await p.evaluate(async (pc) => {
      const t = document.documentElement.scrollHeight * pc / 100;
      for (let v = 0; v < t; v += 300) { window.scrollTo(0, v); await new Promise((r) => setTimeout(r, 110)); }
      window.scrollTo(0, t);
    }, parseInt(y, 10));
  } else if (/^[#.\[a-z]/i.test(y)) {
    const [sel, off = '0'] = y.split('~');
    const ok = await p.evaluate(([s, o]) => {
      const el = document.querySelector(s);
      if (!el) return false;
      window.scrollTo(0, el.getBoundingClientRect().top + scrollY - o);
      return true;
    }, [sel, +off]);
    if (!ok) errs.push(`selector not found: ${sel}`);
  } else {
    await p.evaluate((v) => window.scrollTo(0, v), +y);
  }
  await p.waitForTimeout(1600); // reveals on arrival
  await p.screenshot({ path: `${outDir}/${name}.png`, fullPage: y === 'full' });
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await ctx.close();
  return `${name} ${w}x${h}${m ? ' phone' : ''} overflow=${over}px${errs.length ? ` errors: ${errs.join(' | ')}` : ''}`;
}));
console.log(lines.join('\n'));
await b.close();
