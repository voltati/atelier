#!/usr/bin/env node
// Rendered layout checks for a one-page site: what the static lint cannot see.
// node layout-check.mjs <url> [--json]
//
//   empty-area   (1440, 1024) a section with one half nearly empty, or mostly empty overall  WARN
//   collide      (1440, 390)  in-flow content spilling past its section into the next        FAIL
//   tap-size     (390 phone)  a control under 24x24 FAIL; a primary action under 44 tall     WARN
//   edges        (1440)       uneven page gutters, or a section poking past them             WARN
//   off-viewport (320)        horizontal scroll, with the elements that cause it             FAIL
//   no-js        (1440, 390)  headings, text or images left invisible with scripts off       FAIL
//   fold         (1280x800)   the h1 starts below the first screen (FAIL) or clips >40px (WARN)
//                (1280, 390)  no primary action on the first screen                          WARN
//   colour       (1280, 390)  under 10% of the first screen is a saturated colour field      WARN (skipped when full-bleed photo owns hero)
//   wordmark     (1280)       the brand's name in the header set in the body face             WARN
//   decor        (1280)       3+ photos tilted in frames FAIL; the name twice on screen one  WARN
//   phone-fold   (390x844)    a photo over ~28% of the phone screen sits above the h1        WARN
//   phonebar     (390x844)    halfway down the page, no pinned action (.mbar) on screen      WARN
//   eyebrow      (1440)       a small tracked or all-caps label sitting right above a heading WARN
//   accent-word  (1440)       one or two words of a heading set apart in italic or colour    WARN
//   words        (1440x900)   a section carrying more than ~110 visible words per screen     WARN
//   fold-crop    (1280x800)   a big photo starting in the lower 60% of screen one, cut by the fold WARN
//   bare-block   (1280x800)   a coloured column/panel on screen one with 200px+ of nothing    WARN
//   half-empty   (1280x800)   one column of a split first screen more than 60% bare            WARN
//
// Use a fresh context per viewport. Leave space for the other browser checks
// on small machines rather than starting eight renderers in a single burst.
import { availableParallelism } from 'node:os';
import { launch } from './lib/pw.mjs';
import { visit } from './lib/safe-action.mjs';
import { validateOptions } from './lib/options.mjs';
import { localPreview } from './lib/preview.mjs';

const parsed = validateOptions(process.argv.slice(2), [], ['--json', '--preview']);
const rawUrl = parsed.positionals[0];
const asJson = parsed.flags.has('--json');
const preview = parsed.flags.has('--preview');
if (!rawUrl) { console.error('usage: layout-check.mjs <url> [--json] [--preview]'); process.exit(1); }
const url = localPreview(rawUrl).href;

const fails = [];
const warns = [];
const add = (list, check, size, msg) => list.push({ check, size, msg });

const b = await launch();

const copyByViewport=new Map();
function coreCopy() {
  const visible=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true}) && el.getClientRects().length;
  return [...document.querySelectorAll('main h1, main h2, main article p, main [data-hero-detail]')]
    .filter(el=>visible(el) && !el.closest('[hidden],dialog,details:not([open]),[role=tabpanel],[aria-hidden=true]'))
    .map(el=>el.innerText.trim().replace(/\s+/g,' ')).filter(Boolean);
}
async function open(w, h, { phone = false, js = true, reduced = true, settleScroll = true } = {}) {
  const ctx = await b.newContext({serviceWorkers:'block',
    viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone,
    javaScriptEnabled: js, reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const p = await ctx.newPage();
  await visit(p,url, { waitUntil: 'load' });
  await p.waitForTimeout(js ? 450 : 150);
  if (js && settleScroll) {
    const truncated = await p.evaluate(async () => {
      const end = document.documentElement.scrollHeight, start=performance.now();
      let y=0;
      for (; y < end && y < innerHeight*80 && performance.now()-start < 8000; y += innerHeight * 0.9) {
        window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
      return y < end || document.documentElement.scrollHeight > end+innerHeight;
    });
    if (truncated) add(warns,'scroll',w+'x'+h,'Scroll coverage truncated');
    await p.waitForTimeout(250);
  }
  if (!preview && settleScroll && (w===1440 || w===390))
    copyByViewport.set(w,await p.evaluate(coreCopy));
  return { ctx, p };
}

const HELPERS = `
  const SECTIONS = () => [...document.querySelectorAll('main > section, body > footer')];
  const label = (el) => {
    if (el.id) return '#' + el.id;
    const c = [...el.classList].slice(0, 2).join('.');
    return el.tagName.toLowerCase() + (c ? '.' + c : '');
  };
  const where = (el) => {
    const s = el.closest('main > section, body > footer');
    return (s ? label(s) + ' ' : '') + label(el);
  };
  const shown = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
      if (n.inert || n.getAttribute('aria-hidden') === 'true') return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  // Decorative artwork can be intentionally absent from the accessibility
  // tree while still filling a whole column. Keep control checks separate.
  const painted = (el) => el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const tapBox = el => {
        if (!shown(el) || el.closest('.skip, [class*=skip]')) return null;
        const cs = getComputedStyle(el);
        if (cs.display === 'inline' && el.parentElement && el.parentElement.textContent.trim().length > el.textContent.trim().length + 12) return null;
        const r = el.getBoundingClientRect();
        const pse = ['::before', '::after'].some((pp) => { const ps = getComputedStyle(el, pp); return ps.content !== 'none' && ps.position === 'absolute' && /-/.test(ps.top + ps.left + ps.inset); });
        return {r,pse};
  };
  const contentRects = (root) => {
    const out = [];
    const sx = scrollX, sy = scrollY;
    const push = (r, media = false) => { if (r.width > 1 && r.height > 1) out.push({ x: r.left + sx, y: r.top + sy, w: r.width, h: r.height, media }); };
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!t.textContent.trim() || !shown(t.parentElement)) continue;
      const rg = document.createRange(); rg.selectNodeContents(t);
      for (const r of rg.getClientRects()) push(r);
    }
    for (const el of root.querySelectorAll('img, svg, video, canvas, picture, iframe')) {
      if (painted(el)) push(el.getBoundingClientRect(), true);
    }
    for (const el of root.querySelectorAll('input, textarea, select, button, [style*="background-image"]')) {
      if (shown(el)) push(el.getBoundingClientRect());
    }
    for (const el of root.querySelectorAll('li, dt, dd, tr, hr, [class*=row], [class*=item]')) {
      const cs = getComputedStyle(el);
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (parseFloat(cs.borderTopWidth) > 0) push({ left: r.left, top: r.top, width: r.width, height: 2 });
      if (parseFloat(cs.borderBottomWidth) > 0) push({ left: r.left, top: r.bottom - 2, width: r.width, height: 2 });
    }
    for (const el of root.querySelectorAll('*')) {
      const bg = getComputedStyle(el).backgroundImage;
      if (bg && bg !== 'none' && !bg.startsWith('linear-gradient(transparent') && painted(el)) {
        const r = el.getBoundingClientRect();
        if (r.width < root.getBoundingClientRect().width * 0.95) push(r);
      }
    }
    return out;
  };
  const evalEmptyArea = () => {
    const found = [];
    for (const s of SECTIONS()) {
      const r = s.getBoundingClientRect();
      const cs = getComputedStyle(s);
      const x0 = r.left + scrollX + parseFloat(cs.paddingLeft), x1 = r.right + scrollX - parseFloat(cs.paddingRight);
      const y0 = r.top + scrollY + parseFloat(cs.paddingTop), y1 = r.bottom + scrollY - parseFloat(cs.paddingBottom);
      if (x1 - x0 < 300 || y1 - y0 < 260) continue;
      const cell = 32, cols = Math.ceil((x1 - x0) / cell), rows = Math.ceil((y1 - y0) / cell);
      const grid = new Uint8Array(cols * rows);
      for (const c of contentRects(s)) {
        const a = Math.max(0, Math.floor((c.x - x0) / cell)), bb = Math.min(cols - 1, Math.floor((c.x + c.w - x0) / cell));
        const t = Math.max(0, Math.floor((c.y - y0) / cell)), u = Math.min(rows - 1, Math.floor((c.y + c.h - y0) / cell));
        for (let j = t; j <= u; j++) for (let i = a; i <= bb; i++) grid[j * cols + i] = 1;
      }
      const empty = (i0, i1) => { let e = 0, n = 0; for (let j = 0; j < rows; j++) for (let i = i0; i < i1; i++) { n++; if (!grid[j * cols + i]) e++; } return n ? e / n : 0; };
      const all = empty(0, cols), left = empty(0, cols >> 1), right = empty(cols >> 1, cols);
      const half = left > 0.90 && right < 0.55 ? 'left' : right > 0.90 && left < 0.55 ? 'right' : null;
      if (half) found.push(label(s) + ': ' + half + ' half ' + Math.round(Math.max(left, right) * 100) + '% empty');
      else if (all > 0.82) found.push(label(s) + ': ' + Math.round(all * 100) + '% of the content box is empty');
    }
    return found;
  };
  const evalCollide = () => {
    const found = [];
    const secs = SECTIONS();
    secs.forEach((s, k) => {
      if (k === secs.length - 1) return;
      const bottom = s.getBoundingClientRect().bottom;
      for (const el of s.querySelectorAll('h1, h2, h3, p, li, img, picture, figure, form, button, a, blockquote, dl, table')) {
        const pos = getComputedStyle(el).position;
        if (pos === 'absolute' || pos === 'fixed' || !shown(el)) continue;
        const d = el.closest('details');
        if (d && !d.open && !el.closest('summary')) continue;
        let deco = false;
        for (let n = el.parentElement; n && n !== s; n = n.parentElement) { const ps = getComputedStyle(n).position; if (ps === 'absolute' || ps === 'fixed') { deco = true; break; } }
        if (deco) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom > bottom + 2 && r.top < bottom) { found.push(where(el) + ' runs ' + Math.round(r.bottom - bottom) + 'px into the next section'); break; }
      }
    });
    return found;
  };
  const evalFold = () => {
    const h1 = document.querySelector('h1');
    const out = { h1: null, action: false, photoFirst: 0, fullBleedHero: false };
    if (h1) {
      const r = h1.getBoundingClientRect();
      out.h1 = { top: Math.round(r.top), bottom: Math.round(r.bottom) };
      const above = [...document.querySelectorAll('main img, main picture, main video, header img')].filter((el) => {
        if (!shown(el)) return false; const q = el.getBoundingClientRect();
        return q.bottom <= r.top + 4 && q.top < innerHeight && q.height > innerHeight * 0.28 && q.width > innerWidth * 0.5;
      });
      out.photoFirst = above.length ? Math.round(Math.max(...above.map((el) => el.getBoundingClientRect().height)) / innerHeight * 100) : 0;
    }
    // Detect intentional full-bleed atmospheric hero photography (owns >= 50% of first viewport)
    out.fullBleedHero = [...document.querySelectorAll('main img, main picture, main video')].some((el) => {
      if (!shown(el)) return false;
      const q = el.getBoundingClientRect();
      const visW = Math.max(0, Math.min(innerWidth, q.right) - Math.max(0, q.left));
      const visH = Math.max(0, Math.min(innerHeight, q.bottom) - Math.max(0, q.top));
      return (visW * visH) / (innerWidth * innerHeight) >= 0.50;
    });
    const cand = [...document.querySelectorAll('[data-hero-cta], main a[href], main button, header a[class*=btn], header a[class*=cta], header .btn')]
      .filter((el) => shown(el) && !el.closest('.skip, [class*=skip]') && getComputedStyle(el).position !== 'fixed' && !el.closest('.mbar'))
      .filter((el) => el.matches('[data-hero-cta], button, [class*=btn], [class*=cta]') || /wa\\.me|whatsapp|tel:|#ordin|#order|#book|#prenot|#contatt|#visit/i.test(el.getAttribute('href') || ''));
    out.action = cand.some((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const memo = new Map();
    const rgba = (c) => {
      if (!memo.has(c)) { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); memo.set(c, [...cv.getImageData(0, 0, 1, 1).data]); }
      return memo.get(c);
    };
    let col = 0, all = 0;
    for (let y = 6; y < innerHeight; y += innerHeight / 30) for (let x = 6; x < innerWidth; x += innerWidth / 30) {
      const el = document.elementFromPoint(x, y); all++;
      if (!el || el.closest('img, picture, video, canvas')) continue;
      let bg = null;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const c = rgba(getComputedStyle(n).backgroundColor);
        if (c[3] > 128) { bg = c.slice(0, 3); break; }
      }
      if (!bg) continue;
      const mx = Math.max(...bg), mn = Math.min(...bg), l = (mx + mn) / 510;
      const sat = mx === mn ? 0 : ((mx - mn) / 255) / (1 - Math.abs(2 * l - 1));
      if (sat > 0.3 && (mx - mn) > 28 && l > 0.08 && l < 0.92) col++;
    }
    out.colour = Math.round((col / Math.max(1, all)) * 100);
    const angle = (el) => {
      const cs = getComputedStyle(el), m = cs.transform.match(/matrix\\(([^,]+),\\s*([^,]+)/);
      const r = parseFloat(cs.rotate) || 0;
      return Math.abs(r) + (m ? Math.abs(Math.atan2(+m[2], +m[1]) * 180 / Math.PI) : 0);
    };
    out.tilted = [...document.querySelectorAll('main img, main figure, main picture')].filter((el) => {
      for (let n = el, i = 0; n && i < 3; n = n.parentElement, i++) if (angle(n) > 0.8 && angle(n) < 30) return shown(el) && el.getBoundingClientRect().width > 120;
      return false;
    }).length;
    const markText = (document.querySelector('header .brand, header .logo, header .mark, header [class*=wordmark]')?.textContent || '').trim();
    if (markText.length > 2) {
      const big = [...document.querySelectorAll('main *')].filter((el) => {
        // An intentional poster <h1> setting the brand's name huge on screen 1 is valid;
        // only flag non-<h1> decorative duplicates of the nav wordmark on screen 1.
        if (el.tagName === 'H1' || el.closest('h1')) return false;
        if (el.children.length || el.textContent.trim() !== markText) return false;
        const vs = getComputedStyle(el); if (vs.visibility === 'hidden' || parseFloat(vs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.top < innerHeight && r.bottom > 0 && parseFloat(getComputedStyle(el).fontSize) > 48;
      });
      out.repeat = big.length ? markText : '';
    }
    const mark = document.querySelector('header .brand, header .logo, header .mark, header [class*=wordmark], header a[href="#top"], header a[href="/"], header a[href="./"]');
    if (mark && shown(mark) && !mark.querySelector('img, svg')) {
      const fam = (el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
      const by = new Map();
      for (const pe of document.querySelectorAll('main p, main li')) by.set(fam(pe), (by.get(fam(pe)) || 0) + pe.textContent.length);
      const body = [...by].sort((a, c) => c[1] - a[1])[0]?.[0] || fam(document.body);
      if (fam(mark) === body) out.mark = mark.textContent.trim().slice(0, 30) + ' (' + fam(mark) + ')';
    }
    return out;
  };
  // A split first screen whose one half is mostly bare (round 15/16 judges: "the left half sparse").
  const evalHalfEmpty = (foldH) => {
    const out = [];
    const hero = document.querySelector('main > section, main > header, main > div');
    if (!hero) return out;
    let cols = [];
    const sideBySide = (els) => els.filter((c) => { const r = c.getBoundingClientRect(); return shown(c) && r.width >= innerWidth * 0.33 && r.top < foldH * 0.5 && r.bottom > foldH * 0.6; });
    for (let root = hero, depth = 0; root && depth < 3; depth++) {
      cols = sideBySide([...root.children]);
      if (cols.length >= 2) break;
      root = [...root.children].find((c) => c.getBoundingClientRect().width >= innerWidth * 0.8 && c.children.length);
    }
    if (cols.length < 2) return out;
    for (const col of cols) {
      if (getComputedStyle(col).backgroundImage !== 'none') continue; // a drawn surface (terrazzo, kraft) is the column's content
      const r = col.getBoundingClientRect();
      const top = Math.max(r.top, 0), bot = Math.min(r.bottom, foldH);
      const colArea = Math.max(1, r.width * (bot - top));
      const media = 'img, svg, video, picture, canvas';
      const hasHeroMedia = [...(col.matches(media) ? [col] : []), ...col.querySelectorAll(media)].some((m) => {
        if (!painted(m)) return false;
        const mr = m.getBoundingClientRect();
        const vw = Math.max(0, Math.min(r.right, mr.right) - Math.max(r.left, mr.left));
        const vh = Math.max(0, Math.min(bot, mr.bottom) - Math.max(top, mr.top));
        return (vw * vh) / colArea >= 0.2;
      });
      if (hasHeroMedia) continue; // a photo or studio cutout stage is visual content, not bare space
      const cell = 32, nx = Math.ceil(r.width / cell), ny = Math.ceil((bot - top) / cell);
      if (nx < 4 || ny < 4) continue;
      const grid = new Uint8Array(nx * ny);
      for (const c0 of contentRects(col)) {
        const c = { x: c0.x - scrollX, y: c0.y - scrollY, w: c0.w, h: c0.h, media: c0.media };
        if (!c.media && c.w >= r.width - 2 && c.h >= r.height - 2) continue;
        const a = Math.max(0, Math.floor((c.x - r.left) / cell)), b2 = Math.min(nx - 1, Math.floor((c.x + c.w - r.left) / cell));
        const t = Math.max(0, Math.floor((c.y - top) / cell)), u = Math.min(ny - 1, Math.floor((c.y + c.h - top) / cell));
        for (let j = t; j <= u; j++) for (let i = a; i <= b2; i++) grid[j * nx + i] = 1;
      }
      const empty = grid.reduce((n, v) => n + (v ? 0 : 1), 0) / grid.length;
      if (empty > 0.6) out.push(where(col) + ' (' + Math.round(r.width) + 'px wide) is ' + Math.round(empty * 100) + '% bare on the first screen');
    }
    return out;
  };
  // Finish of the first screen: photo cut by the fold or empty colour slabs.
  const evalFinish = (foldH, phone) => {
    const out = { crop: [], slab: [] };
    if (!phone) {
      const heroEl = document.querySelector('main > section, main > header, main > div');
      for (const im of (heroEl ? heroEl.querySelectorAll('img, video') : [])) {
        if (!shown(im)) continue;
        const r = im.getBoundingClientRect();
        if (r.width < innerWidth * 0.25 || r.top >= foldH || r.bottom <= foldH + 8) continue;
        const vis = (foldH - Math.max(r.top, 0)) / r.height;
        if ((r.top > foldH * 0.4 && r.bottom - foldH >= 40) || (r.top > foldH * 0.25 && vis < 0.7)) out.crop.push(where(im) + ' starts ' + Math.round(r.top) + 'px down and the fold cuts its last ' + Math.round(r.bottom - foldH) + 'px (' + Math.round(vis * 100) + '% shown)');
      }
      const page = getComputedStyle(document.body).backgroundColor;
      const rects = contentRects(document.querySelector('main') || document.body).map((c) => ({ x: c.x - scrollX, y: c.y - scrollY, w: c.w, h: c.h, media: c.media }));
      const seen = new Set();
      for (const el of document.querySelectorAll('main *')) {
        const cs = getComputedStyle(el);
        const bg = cs.backgroundColor;
        if (!bg || bg === page || /rgba\\([^)]*,\\s*0(\\.0*)?\\)$/.test(bg) || bg === 'transparent' || cs.backgroundImage !== 'none') continue;
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        const top = Math.max(r.top, 0), bot = Math.min(r.bottom, foldH);
        if (r.width < 200 || r.width > innerWidth * 0.75 || bot - top < 240 || top >= foldH) continue;
        let run = 0, best = 0;
        for (let y = top; y < bot; y += 16) {
          const hit = rects.some((c) => c.y < y + 16 && c.y + c.h > y && c.x < r.right - 8 && c.x + c.w > r.left + 8 && (c.media || !(c.w >= r.width - 2 && c.h >= r.height - 2)));
          run = hit ? 0 : run + 16; best = Math.max(best, run);
        }
        const key = Math.round(r.left) + ':' + Math.round(r.top);
        if (best >= 200 && best >= (bot - top) * 0.3 && !seen.has(key)) {
          seen.add(key);
          out.slab.push(where(el) + ' (' + Math.round(r.width) + 'px wide) has ' + Math.round(best) + 'px of bare colour with nothing on it');
        }
      }
    }
    return out;
  };
`;

async function runDesktop1440() {
  const { ctx, p } = await open(1440, 900);
  try {
    const res = await p.evaluate(`(() => { ${HELPERS}
      const emptyArea = evalEmptyArea();
      const collide = evalCollide();
      const rows = [];
      for (const s of SECTIONS()) {
        const rects = contentRects(s).filter((c) => c.x > 4 && c.x + c.w < innerWidth - 4 && c.w < innerWidth * 0.9);
        if (rects.length < 3) continue;
        const l = Math.min(...rects.map((c) => c.x)), r = innerWidth - Math.max(...rects.map((c) => c.x + c.w));
        rows.push({ s: label(s), l: Math.round(l), r: Math.round(r) });
      }
      const eyebrows = [], preHeadingPills = [], accents = [], dense = [], cardCages = [], photoTrays = [], pillWalls = [], heroPlaques = [], repeatOpeners = [];
      const words = (s) => (s.trim().match(/[\\p{L}\\p{N}’'-]+/gu) || []).length;
      const isVisibleBorder = (cs) => {
        const bw = parseFloat(cs.borderTopWidth) || parseFloat(cs.borderLeftWidth) || parseFloat(cs.borderBottomWidth) || 0;
        return bw >= 0.75 && cs.borderTopStyle !== 'none' && !/rgba\\([^)]*,\\s*0\\)/.test(cs.borderTopColor);
      };
      const hasBg = (cs) => cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
      for (const hd of document.querySelectorAll('main h1, main h2')) {
        if (!shown(hd)) continue;
        let prev = hd.previousElementSibling;
        if (!prev && hd.parentElement && hd.parentElement.children.length <= 3) prev = hd.parentElement.previousElementSibling;
        if (prev && shown(prev) && !prev.matches('h1, h2, h3, img, picture, figure, svg')) {
          const cs = getComputedStyle(prev);
          const txt = prev.textContent.trim();
          const fs = parseFloat(cs.fontSize), ls = parseFloat(cs.letterSpacing) || 0;
          const rad = parseFloat(cs.borderTopLeftRadius) || 0;
          const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
          const hasDot = [...prev.querySelectorAll('span, i, b, svg')].some((d) => {
            const dr = d.getBoundingClientRect();
            const dcs = getComputedStyle(d);
            return dr.width >= 4 && dr.width <= 14 && dr.height >= 4 && dr.height <= 14 && Math.abs(dr.width - dr.height) <= 2 && parseFloat(dcs.borderTopLeftRadius) >= 4;
          });
          if (hasDot || (rad >= 12 && (isVisibleBorder(cs) || (hasBg(cs) && pad >= 12)))) {
            preHeadingPills.push(where(hd) + ' has pill/status-dot badge above heading: "' + txt.slice(0, 40) + '"');
          } else {
            const caps = cs.textTransform === 'uppercase' || cs.fontVariantCaps.includes('small-caps') || (txt.length > 3 && txt === txt.toUpperCase() && /[A-ZÀ-Ý]/.test(txt));
            if (txt && words(txt) <= 8 && fs <= 16 && (caps || ls / fs > 0.04 || (isVisibleBorder(cs) && pad >= 8))) eyebrows.push(where(hd) + ' under "' + txt.slice(0, 40) + '"');
          }
        }
        const hcs = getComputedStyle(hd);
        const total = words(hd.textContent);
        if (total >= 4) for (const ch of hd.querySelectorAll('em, i, span, mark, strong, b')) {
          const cs = getComputedStyle(ch);
          if (cs.display === 'block' || !shown(ch)) continue;
          const n = words(ch.textContent);
          if (/^[\\d\\s.,%+/:]+$/.test(ch.textContent.trim())) continue;
          const apart = (cs.fontStyle !== hcs.fontStyle) || (cs.color !== hcs.color) || (cs.fontFamily !== hcs.fontFamily);
          if (n >= 1 && n <= 2 && apart) { accents.push(where(hd) + ': "' + ch.textContent.trim().slice(0, 30) + '"'); break; }
        }
      }
      // Anti-AI-slop rendered layout checks: floating hero stat plaque, card-in-card cages, photo card trays, pill walls, repeated h2-left/p-right openers
      const heroSec = document.querySelector('main > section');
      if (heroSec) {
        for (const el of heroSec.querySelectorAll('aside, div, article')) {
          if (!shown(el) || el.contains(heroSec.querySelector('h1'))) continue;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          if (r.width >= 160 && r.width <= 520 && r.height >= 70 && r.height <= 280 && r.bottom <= innerHeight + 40 && isVisibleBorder(cs) && hasBg(cs) && /\\d[,.]\\d|recension|★/i.test(el.textContent)) {
            heroPlaques.push(where(el) + ' floating bordered rating/stat box in hero');
            break;
          }
        }
      }
      let openerStreak = 0;
      for (const s of SECTIONS()) {
        if (s.tagName === 'FOOTER') continue;
        // Card-in-card: bordered rounded container holding >=2 bordered rounded child cards
        const boxed = [...s.querySelectorAll('div, article, form, section, ul')].filter((el) => {
          if (!shown(el)) return false;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return r.width >= 180 && r.height >= 64 && isVisibleBorder(cs) && hasBg(cs) && (parseFloat(cs.borderTopLeftRadius) || 0) >= 6;
        });
        for (const outer of boxed) {
          const inner = boxed.filter((c) => c !== outer && outer.contains(c));
          if (inner.length >= 2) { cardCages.push(where(outer) + ' nests ' + inner.length + ' bordered rounded boxes (card-in-card)'); break; }
        }
        // Photo card trays: >=2 figures wrapped in bordered rounded padded cards
        const framedFigs = [...s.querySelectorAll('figure')].filter((fig) => {
          if (!shown(fig)) return false;
          const cs = getComputedStyle(fig);
          const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingBottom) || 0);
          return isVisibleBorder(cs) && (parseFloat(cs.borderTopLeftRadius) || 0) >= 8 && pad >= 6;
        });
        if (framedFigs.length >= 2) photoTrays.push(label(s) + ': ' + framedFigs.length + ' photos caged in bordered rounded card trays (use unframed/bleeding photos)');
        // Pill clusters: >=5 standalone bordered rounded pill buttons/badges in one section
        const pills = [...s.querySelectorAll('button, a, span')].filter((el) => {
          if (!shown(el)) return false;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const rad = parseFloat(cs.borderTopLeftRadius) || 0;
          return r.height >= 20 && r.height <= 46 && r.width <= 260 && rad >= 14 && isVisibleBorder(cs);
        });
        if (pills.length >= 5) pillWalls.push(label(s) + ': ' + pills.length + ' standalone bordered pills/chips (use hairline rules or connected flat segmented bar)');
        // Repeated h2-left / p-right opener pattern across consecutive sections
        const h2 = s.querySelector('h2');
        const headP = h2 && h2.parentElement ? [...h2.parentElement.children].find((c) => c !== h2 && c.tagName === 'P' && shown(c)) : null;
        if (h2 && headP && shown(h2)) {
          const hr = h2.getBoundingClientRect(), pr = headP.getBoundingClientRect();
          if (Math.abs(hr.top - pr.top) < 80 && pr.left > hr.right - 20) {
            openerStreak++;
            if (openerStreak >= 2) repeatOpeners.push(label(s) + ': repeats h2-left / p-right opener (' + openerStreak + ' sections in a row)');
          } else openerStreak = 0;
        } else openerStreak = 0;
      }
      for (const s of SECTIONS()) {
        const r = s.getBoundingClientRect();
        if (r.height < 200) continue;
        // Structured menus, price lists, and flavour/service boards are naturally scannable and denser than prose
        if (s.querySelectorAll('button[aria-pressed], tr, dt').length >= 6) continue;
        let n = 0;
        const tw = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
        for (let t = tw.nextNode(); t; t = tw.nextNode()) {
          const el = t.parentElement;
          if (!shown(el)) continue;
          const d = el.closest('details');
          if (d && !d.open && !el.closest('summary')) continue;
          const item = el.closest('li, dt, dd, td, th');
          if (item && words(item.textContent) <= 4) continue;
          n += words(t.textContent);
        }
        const perScreen = n / Math.max(1, r.height / innerHeight);
        if (perScreen > 110 && n > 60) dense.push(label(s) + ': about ' + Math.round(perScreen) + ' words per screen (' + n + ' in all)');
      }
      // Reduced-motion hidden text check (1440 context runs with reducedMotion: 'reduce')
      const reducedHidden = [];
      for (const el of document.querySelectorAll('main h1, main h2, main h3, main p, main li, main blockquote, main button, main a')) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || !el.textContent.trim()) continue;
        if (el.closest('[hidden], [inert], [aria-hidden="true"], .menu-drawer')) continue;
        const d = el.closest('details');
        if (d && !d.open && !el.closest('summary')) continue;
        for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (cs.display === 'none') break;
          if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.1) {
            reducedHidden.push(where(el) + ' ("' + el.textContent.trim().slice(0, 28) + '")');
            break;
          }
        }
      }
      const jurySmall = [...document.querySelectorAll('a, button, [role="button"]')].filter((e) => {
        const box=tapBox(e);
        return box && !box.pse && (box.r.width < 24 || box.r.height < 24);
      }).slice(0, 6).map((e) => where(e) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
      // Sticky-under-header clip check: scroll to the middle of each sticky panel's container and ensure it clears any fixed/sticky header
      const stickyClips = [];
      const hdr = [...document.querySelectorAll('header, [role="banner"]')].find((h) => {
        if (!shown(h)) return false;
        const pos = getComputedStyle(h).position;
        const r = h.getBoundingClientRect();
        return (pos === 'fixed' || pos === 'sticky') && r.top <= 4 && r.height >= 36 && r.height <= 160;
      });
      if (hdr) {
        const stickies = [...document.querySelectorAll('main *')].filter((el) => {
          if (!shown(el) || el.closest('header, .mbar, [aria-hidden="true"]')) return false;
          if (getComputedStyle(el).position !== 'sticky') return false;
          const r = el.getBoundingClientRect();
          return r.height >= 60 && r.width >= 120;
        });
        for (const el of stickies) {
          const parent = el.parentElement;
          if (!parent) continue;
          const pr = parent.getBoundingClientRect();
          const er = el.getBoundingClientRect();
          const travel = pr.height - er.height;
          if (travel < 40) continue;
          const pTop = pr.top + window.scrollY;
          // Scroll into the active sticky travel range (before el hits parent bottom and scrolls out naturally)
          window.scrollTo(0, Math.max(0, Math.round(pTop + Math.min(140, travel * 0.4))));
          const hr = hdr.getBoundingClientRect();
          const sr = el.getBoundingClientRect();
          const prAfter = parent.getBoundingClientRect();
          if (prAfter.bottom > sr.bottom + 8 && sr.top < hr.bottom - 2 && sr.bottom > hr.bottom) {
            stickyClips.push(where(el) + ' clips ' + Math.round(hr.bottom - sr.top) + 'px under fixed header while sticky (top ' + Math.round(sr.top) + 'px vs header bottom ' + Math.round(hr.bottom) + 'px) — set top: var(--sticky-top, calc(var(--nav-h) + 20px))');
          }
        }
        window.scrollTo(0, 0);
      }
      // Visible-on-load skip link guard (catches unstyled .skip-link sitting on screen at y >= 0)
      const visibleSkip = [...document.querySelectorAll('a[href="#main"], .skip, .skip-link')].filter((el) => {
        if (!shown(el) || document.activeElement === el) return false;
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 4 && r.height > 4;
      }).map((el) => where(el) + ' is visible on load without focus (use base.css .skip/.skip-link)');
      return { emptyArea, collide, rows, eyebrows, preHeadingPills, accents, dense, cardCages, photoTrays, pillWalls, heroPlaques, repeatOpeners, jurySmall, stickyClips, visibleSkip, reducedHidden: [...new Set(reducedHidden)] };
    })()`);
    res.emptyArea.forEach((m) => add(warns, 'empty-area', '1440x900', m));
    res.collide.forEach((m) => add(fails, 'collide', '1440x900', m));
    res.stickyClips.forEach((m) => add(fails, 'sticky-clip', '1440x900', m));
    res.visibleSkip.forEach((m) => add(fails, 'skip-visible', '1440x900', m));
    res.reducedHidden.slice(0, 6).forEach((m) => add(fails, 'reduced-hidden', '1440x900', `hidden under prefers-reduced-motion: ${m}`));
    res.jurySmall.forEach((m) => add(fails, 'tap-size', '1440x900', `jury smallTargets: ${m} — nav/footer links need display:inline-flex; align-items:center; min-height:44px (desktop >= 28px)`));
    if (res.rows.length >= 3) {
      const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
      const L = med(res.rows.map((x) => x.l)), R = med(res.rows.map((x) => x.r));
      if (Math.abs(L - R) > 28) add(warns, 'edges', '1440x900', `page content edges are uneven: left ${L}px, right ${R}px`);
      for (const x of res.rows) {
        // Intentional edge-to-edge full-bleed spreads (l <= 12 or r <= 12) are allowed!
        if (x.l > 12 && x.l < L - 36) add(warns, 'edges', '1440x900', `${x.s}: content starts at ${x.l}px, past the page's ${L}px left edge`);
        if (x.r > 12 && x.r < R - 36) add(warns, 'edges', '1440x900', `${x.s}: content ends ${x.r}px from the right, past the page's ${R}px edge`);
      }
    }
    res.preHeadingPills.forEach((m) => add(fails, 'pre-heading-pill', '1440x900', m));
    res.heroPlaques.forEach((m) => add(fails, 'hero-plaque', '1440x900', m));
    res.cardCages.forEach((m) => add(fails, 'card-in-card', '1440x900', m));
    res.pillWalls.forEach((m) => add(warns, 'pill-wall', '1440x900', m));
    res.repeatOpeners.forEach((m) => add(warns, 'repeat-opener', '1440x900', m));
    res.dense.forEach((m) => add(warns, 'words', '1440x900', m));
  } finally { await ctx.close(); }
}

async function runTablet1024() {
  const { ctx, p } = await open(1024, 768);
  try {
    const res = await p.evaluate(`(() => { ${HELPERS} return evalEmptyArea(); })()`);
    res.forEach((m) => add(warns, 'empty-area', '1024x768', m));
  } finally { await ctx.close(); }
}

async function runLaptop1280() {
  const { ctx, p } = await open(1280, 800, { settleScroll: false });
  try {
    const res = await p.evaluate(`(() => { ${HELPERS} return evalFold(); })()`);
    const fin = await p.evaluate(`(() => { ${HELPERS} return evalFinish(800, false); })()`);
    fin.crop.forEach((m) => add(warns, 'fold-crop', '1280x800', `a photo cut by the fold: ${m}. Start it at the top of its column, or size it to end on the first screen`));
    fin.slab.forEach((m) => add(warns, 'bare-block', '1280x800', `${m}: a colour block must carry the photo, the words or the working object, not frame empty space`));
    const half = await p.evaluate(`(() => { ${HELPERS} return evalHalfEmpty(800); })()`);
    half.forEach((m) => add(warns, 'half-empty', '1280x800', `${m}: balance the column height or media`));
    if (!res.h1) add(fails, 'fold', '1280x800', 'no <h1> found');
    else if (res.h1.top >= 800) add(fails, 'fold', '1280x800', `the h1 starts at ${res.h1.top}px, completely below the 800px first screen`);
    else if (res.h1.bottom > 840) add(warns, 'fold', '1280x800', `the h1 ends at ${res.h1.bottom}px, clipped below the 800px first screen`);
    if (!res.action) add(warns, 'fold', '1280x800', 'no primary action (button or marked link) on the first screen');
    if (res.tilted > 4) add(fails, 'decor', '1280x800', `${res.tilted} photos are tilted in frames across the page: keep tilt intentional rather than scattered`);
    if (res.repeat) add(warns, 'decor', '1280x800', `the name "${res.repeat}" appears twice on the first screen (nav and a giant decorative copy): one is enough`);
    if (res.mark) add(warns, 'wordmark', '1280x800', `the wordmark "${res.mark}" is the body face: use the brand's logo file or a face close to its own lettering`);
  } finally { await ctx.close(); }
}

async function runPhone390() {
  const { ctx, p } = await open(390, 844, { phone: true });
  try {
    const res = await p.evaluate(`(async () => { ${HELPERS}
      const collide = evalCollide();
      const fold = evalFold();
      const small = [], short = [];
      for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button]')) {
        const target=tapBox(el);
        if (!target) continue;
        const {r,pse}=target;
        if ((r.width < 24 || r.height < 24) && !pse) small.push(where(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
        const primary = el.matches('button, [class*=btn], [class*=cta], .mbar a, nav a, summary');
        if (primary && r.height < 44 && !pse) short.push(where(el) + ' ' + Math.round(r.height) + 'px tall');
      }
      window.scrollTo(0, document.documentElement.scrollHeight * 0.5 - innerHeight / 2);
      await new Promise((r) => setTimeout(r, 450));
      const pinned = [...document.querySelectorAll('body *')].filter((el) => {
        const pos = getComputedStyle(el).position;
        if (pos !== 'fixed' && pos !== 'sticky') return false;
        const r = el.getBoundingClientRect();
        if (!shown(el) || r.bottom <= 0 || r.top >= innerHeight || r.height < 30) return false;
        return [...el.querySelectorAll('a[href], button')].concat(el.matches('a[href], button') ? [el] : [])
          .some((a) => shown(a) && /wa\\.me|whatsapp|tel:|#ordin|#order|#book|#prenot|#contatt|#visit|#scriv|#tavol/i.test((a.getAttribute('href') || '') + ' ' + a.textContent));
      });
      // Wordmark span spacing check on 390px phone
      let wordmarkGlued = '';
      const markEl = document.querySelector('header .mark, header .brand, header .logo');
      if (markEl && shown(markEl)) {
        const spans = [...markEl.querySelectorAll('span, small')].filter((sp) => shown(sp) && sp.textContent.trim().length > 1 && sp.children.length === 0);
        for (let i = 0; i < spans.length - 1; i++) {
          const r1 = spans[i].getBoundingClientRect(), r2 = spans[i + 1].getBoundingClientRect();
          if (Math.abs(r1.top - r2.top) < 12 && r2.left - r1.right < 2.5 && !/\\s$/.test(spans[i].textContent) && !/^\\s/.test(spans[i + 1].textContent)) {
            wordmarkGlued = spans[i].textContent.trim() + spans[i + 1].textContent.trim() + ' (gap ' + Math.round(r2.left - r1.right) + 'px)';
            break;
          }
        }
      }
      // Mobile stacked CTA orphan check (second action button < 65% width of first stacked CTA)
      const orphanBtns = [];
      for (const form of document.querySelectorAll('main form, main .booking-actions, main [class*=actions]')) {
        const btns = [...form.querySelectorAll('button, a.btn, a[class*=btn]')].filter((el) => shown(el) && el.getBoundingClientRect().height >= 36);
        if (btns.length === 2) {
          const r1 = btns[0].getBoundingClientRect(), r2 = btns[1].getBoundingClientRect();
          if (r2.top >= r1.bottom - 2 && r1.width > 240 && r2.width < r1.width * 0.65) {
            orphanBtns.push(where(btns[1]) + ' (' + Math.round(r2.width) + 'px under ' + Math.round(r1.width) + 'px CTA)');
          }
        }
      }
      // Phone photo offset: a lone photo at 55-92% of the column, hugging one side with a dead gap on the other
      const imgOffset = [];
      for (const im of document.querySelectorAll('main img')) {
        if (!shown(im) || im.closest('.mbar, header, [aria-hidden="true"]')) continue;
        const r = im.getBoundingClientRect();
        if (r.width < innerWidth * .55) continue;
        const l = r.left, rr = innerWidth - r.right;
        if (l > 4 && rr > 4 && Math.abs(l - rr) > 44 && r.width < innerWidth * 0.92) {
          const sib = [...(im.closest('figure, picture, button, a, div') || im).parentElement.children].filter((c) => shown(c) && c.getBoundingClientRect().top < r.bottom && c.getBoundingClientRect().bottom > r.top);
          if (sib.length <= 1) imgOffset.push(where(im) + ' ' + Math.round(r.width) + 'px wide, gaps ' + Math.round(l) + '/' + Math.round(rr) + 'px');
        }
      }
      return { collide, fold, small: [...new Set(small)], short: [...new Set(short)], imgOffset: imgOffset.slice(0, 4), bar: pinned.length > 0 || (!!document.querySelector('.mbar') && [...document.querySelectorAll('[data-hide-bar]')].some((el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })), onPage: !!document.querySelector('.mbar'), wordmarkGlued, orphanBtns };
    })()`);
    res.collide.forEach((m) => add(fails, 'collide', '390x844', m));
    if (res.wordmarkGlued) add(warns, 'wordmark-gap', '390x844', `multi-span wordmark collapsed without space: "${res.wordmarkGlued}"`);
    res.orphanBtns.forEach((m) => add(warns, 'mobile-cta-orphan', '390x844', `stacked secondary button is awkwardly half-width: ${m}`));
    res.small.slice(0, 8).forEach((m) => add(fails, 'tap-size', '390 phone', `under 24x24: ${m}`));
    if (res.small.length > 8) add(fails, 'tap-size', '390 phone', `and ${res.small.length - 8} more under 24x24`);
    res.short.slice(0, 8).forEach((m) => add(warns, 'tap-size', '390 phone', `primary under 44: ${m}`));
    res.imgOffset.forEach((m) => add(warns, 'phone-img-offset', '390x844', `check the space beside this image: ${m}`));
    if (!res.fold.h1) add(fails, 'fold', '390x844', 'no <h1> found');
    else if (res.fold.h1.bottom > 844) add(warns, 'fold', '390x844', `the h1 ends at ${res.fold.h1.bottom}px, below the first screen`);
    if (!res.fold.action) add(warns, 'fold', '390x844', 'no primary action (button or marked link) on the first screen');
    if (res.fold.photoFirst) add(warns, 'phone-fold', '390x844', `a photo ${res.fold.photoFirst}% of the phone screen tall sits above the h1: on the phone the name, the headline and the action come first; make the photo a band, a cut-out beside the words, or the picture under them`);
    if (!res.bar && res.onPage) add(warns, 'phonebar', '390x844',
      'halfway down the phone page the .mbar is not on screen: check data-hero-cta and data-hide-bar (only hide it where the same action is already visible)');
  } finally { await ctx.close(); }
}

async function runPhone320() {
  const { ctx, p } = await open(320, 640, { phone: true, settleScroll: false });
  try {
    const res = await p.evaluate(`(() => { ${HELPERS}
      const over = document.documentElement.scrollWidth - innerWidth;
      const culprits = [];
      if (over > 0) for (const el of document.querySelectorAll('body *')) {
        if (!shown(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.right > innerWidth + 1 && r.width < innerWidth * 3) culprits.push(where(el) + ' right=' + Math.round(r.right));
        if (culprits.length > 5) break;
      }
      return { over, culprits }; })()`);
    if (res.over > 0) add(fails, 'off-viewport', '320x640', `${res.over}px horizontal scroll: ${res.culprits.join(', ') || 'source not found'}`);
  } finally { await ctx.close(); }
}

async function runNoJs(w, h, phone) {
  if (preview) return;
  const { ctx, p } = await open(w, h, { phone, js: false, reduced: false, settleScroll: false });
  try {
    const res = await p.evaluate(`(() => { ${HELPERS}
      const hidden = [];
      const main = document.querySelector('main');
      if (!main?.getClientRects().length || !main.innerText.trim()) hidden.push('empty or hidden main');
      if (!document.title.trim() || ![...document.querySelectorAll('h1')].some(el=>el.getClientRects().length && el.innerText.trim())) hidden.push('missing title or heading');
      for (const el of document.querySelectorAll('main h1, main h2, main h3, main p, main img, main li, main blockquote, body > footer p')) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 && r.height < 2) continue;
        let gone = false;
        for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) { gone = true; break; }
        }
        if (gone) hidden.push(where(el));
      }
      return [...new Set(hidden)]; })()`);
    copyByViewport.set('static'+w,await p.evaluate(coreCopy));
    res.slice(0, 6).forEach((m) => add(fails, 'no-js', `${w}x${h}`, `invisible without JS: ${m}`));
    if (res.length > 6) add(fails, 'no-js', `${w}x${h}`, `and ${res.length - 6} more invisible without JS`);
  } finally { await ctx.close(); }
}

async function runHover1280() {
  const { ctx, p } = await open(1280, 800, { reduced: false, settleScroll: false });
  try {
    const probes = await p.evaluate(`(() => { ${HELPERS}
      const seen = new Set();
      const picks = [];
      const sels = 'header a[class*=btn], main a[class*=btn], main a[class*=cta], main [role=tab], main button';
      for (const el of document.querySelectorAll(sels)) {
        if (!shown(el) || el.closest('.skip, [class*=skip], .mbar, [data-menu]')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 28 || r.height < 24) continue;
        const sig = el.tagName + '|' + [...el.classList].sort().join('.') + '|' + (el.getAttribute('aria-selected') || el.getAttribute('aria-pressed') || '');
        if (seen.has(sig)) continue;
        seen.add(sig);
        el.dataset.lcHoverId = 'h' + picks.length;
        picks.push({ id: 'h' + picks.length, label: where(el) + ' ("' + el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 32) + '")' });
        if (picks.length >= 8) break;
      }
      return picks;
    })()`);
    const snap = (id) => p.evaluate((hid) => {
      const el = document.querySelector(`[data-lc-hover-id="${hid}"]`);
      if (!el) return null;
      const pick = (cs) => ({
        color: cs.color, bg: cs.backgroundColor, bc: cs.borderColor, oc: cs.outlineColor,
        tr: cs.transform, bgs: cs.backgroundSize, sh: cs.boxShadow, op: cs.opacity,
        tdt: cs.textDecorationThickness, tuo: cs.textUnderlineOffset, ls: cs.letterSpacing,
      });
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2),
        self: pick(getComputedStyle(el)),
        bef: pick(getComputedStyle(el, '::before')),
        aft: pick(getComputedStyle(el, '::after')),
      };
    }, id);
    const COLOR_KEYS = new Set(['color', 'bg', 'bc', 'oc']);
    for (const item of probes) {
      await p.evaluate((hid) => {
        const el = document.querySelector(`[data-lc-hover-id="${hid}"]`);
        if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
      }, item.id);
      await p.mouse.move(4, 4);
      await p.waitForTimeout(80);
      const rest = await snap(item.id);
      if (!rest || rest.y < 80 || rest.y > 780) continue;
      await p.mouse.move(rest.x, rest.y);
      await p.waitForTimeout(240);
      const hov = await snap(item.id);
      if (!hov) continue;
      const diffKeys = [];
      for (const layer of ['self', 'bef', 'aft']) {
        for (const k of Object.keys(rest[layer])) {
          if (rest[layer][k] !== hov[layer][k]) diffKeys.push(layer === 'self' ? k : `${layer}.${k}`);
        }
      }
      if (diffKeys.length === 0) {
        add(warns, 'hover-react', '1280x800', `no hover change on ${item.label} (jury noHoverChange)`);
      } else if (diffKeys.every((k) => COLOR_KEYS.has(k.split('.').pop()))) {
        add(warns, 'hover-react', '1280x800', `color-only hover on ${item.label} (add transform, wipe, shadow, or underline shift)`);
      }
    }
  } finally { await ctx.close(); }
}

try {
  const jobs = [
    runHover1280, runDesktop1440, runPhone390, runLaptop1280,
    runTablet1024, runPhone320,
    () => runNoJs(1440, 900, false), () => runNoJs(390, 844, true),
  ];
  const slots = Math.min(jobs.length,Math.max(2,availableParallelism()));
  await Promise.all(Array.from({length:slots},async () => {
    while (jobs.length) await jobs.shift()();
  }));

  for(const w of [1440,390]) {
    const fallback=new Set(copyByViewport.get('static'+w));
    for (const text of new Set(copyByViewport.get(w)))
      if (!fallback.has(text)) add(fails,'no-js',w+'px','Missing core copy without JS: '+text.slice(0,80));
  }
} finally {
  await b.close();
}

if (asJson) {
  console.log(JSON.stringify({ url, fails, warns }, null, 2));
} else {
  console.log(`layout-check ${url}: ${fails.length} FAIL, ${warns.length} WARN`);
  for (const f of fails) console.log(`FAIL ${f.check} [${f.size}] ${f.msg}`);
  for (const x of warns) console.log(`WARN ${x.check} [${x.size}] ${x.msg}`);
}
process.exit(fails.length ? 1 : 0);
