// Screenshot chosen spots of a page at chosen sizes, and report overflow and console errors.
// node look.mjs <url> <outDir> <spec>...
//   spec = name:WxH:Y[:m]   Y = a scroll offset in px, or a CSS selector ("#schedule", ".menu-board")
//   a selector may take an offset after "~": "#schedule~72" scrolls so the element sits 72px below the top
//   :m = phone (touch, 2x)
//   Y = full: reduced-motion overview from the top after visiting the page
//   Y = 45%: move through 45% of the scrollable range in steps to show pinned layers
// Example: node look.mjs http://127.0.0.1:4411/ shots d1:1440x900:0 d2:1440x900:#schedule~72 m1:390x844:0:m
import { mkdirSync } from 'node:fs';
import { overview } from './lib/sequence.mjs';
import { launch } from './lib/pw.mjs';
import { visit } from './lib/safe-action.mjs';
import { validateOptions } from './lib/options.mjs';
import { localPreview } from './lib/preview.mjs';

const parsed = validateOptions(process.argv.slice(2), [], [], { maxPositionals: Infinity });
const [rawUrl, outDir, ...specs] = parsed.positionals;
if (!rawUrl || !outDir || !specs.length) { console.error('usage: look.mjs <url> <outDir> name:WxH:Y[:m] ...'); process.exit(1); }
const url = localPreview(rawUrl).href;
mkdirSync(outDir, { recursive: true });
const b = await launch();
try {
  // Each spec gets its own context, all at once: a fixed 4.6 s of waits per spec adds up when run one by one.
  const lines = await Promise.all(specs.map(async (spec) => {
    const m=spec.endsWith(':m');
    const [name,size,...parts]=(m?spec.slice(0,-2):spec).split(':');
    const y=parts.join(':') || '0';
    const [w, h] = size.split('x').map(Number);
    const ctx = await b.newContext({serviceWorkers:'block', reducedMotion: y === 'full' ? 'reduce' : 'no-preference', viewport: { width: w, height: h }, deviceScaleFactor: m ? 2 : 1, isMobile: !!m, hasTouch: !!m });
    try {
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', (e) => errs.push(e.message));
      p.on('console', (c) => c.type() === 'error' && errs.push(c.text()));
      await visit(p,url, { waitUntil: 'load' });
      await p.waitForTimeout(3000); // entrances settle
      if (y === 'full') {
        await overview(p,`${outDir}/${name}.png`);
      } else if (/^\d+%$/.test(y)) {
        await p.evaluate(async (pc) => {
          const t = (document.documentElement.scrollHeight - innerHeight) * pc / 100;
          for (let v = 0; v < t; v += 300) { window.scrollTo({top:v,behavior:'instant'}); await new Promise((r) => setTimeout(r, 110)); }
          window.scrollTo({top:t,behavior:'instant'});
        }, parseInt(y, 10));
      } else if (/^[#.\[a-z]/i.test(y)) {
        const [sel, off = '0'] = y.split('~');
        const ok = await p.evaluate(([s, o]) => {
          const el = document.querySelector(s);
          if (!el) return false;
          window.scrollTo({top:el.getBoundingClientRect().top + scrollY - o,behavior:'instant'});
          return true;
        }, [sel, +off]);
        if (!ok) errs.push(`selector not found: ${sel}`);
      } else {
        await p.evaluate((v) => window.scrollTo({top:v,behavior:'instant'}), +y);
      }
      if (y !== 'full') {
        await p.waitForTimeout(1600);
        await p.screenshot({path:`${outDir}/${name}.png`});
      }
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      return `${name} ${w}x${h}${m ? ' phone' : ''} overflow=${over}px${errs.length ? ` errors: ${errs.join(' | ')}` : ''}`;
    } finally {
      await ctx.close();
    }
  }));
  console.log(lines.join('\n'));
} finally {
  await b.close();
}
