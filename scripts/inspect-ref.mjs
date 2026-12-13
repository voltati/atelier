#!/usr/bin/env node
// Capture real visual & computed-CSS design material from live top-tier reference websites.
// Usage: node scripts/inspect-ref.mjs --out SITE/_work/refs https://example.org
// Never bypasses CAPTCHAs or anti-bot walls: if a site serves a challenge/403, reports BLOCKED cleanly.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch } from './lib/pw.mjs';

const args = process.argv.slice(2);
let outDir = '';
const urls = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) outDir = args[++i];
  else if (/^https?:\/\//i.test(args[i])) urls.push(args[i]);
}

if (!outDir || !urls.length) {
  console.error('Usage: node scripts/inspect-ref.mjs --out <dir> <url1> [url2 ...]');
  process.exit(2);
}

const absOut = resolve(outDir);
mkdirSync(absOut, { recursive: true });

const slugify = (u) => u.replace(/^https?:\/\//i, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40);

const browser = await launch({ headless: true });
const summary = [];

try {
  for (const url of urls) {
    const slug = slugify(url);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    try {
      const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 22000 });
      const status = resp ? resp.status() : 0;
      await page.waitForTimeout(4500);
      await page.evaluate(() => document.fonts?.ready).catch(() => {});

      const gateText = await page.evaluate(() => (document.title + ' ' + (document.body?.innerText || '').slice(0, 600)).toLowerCase());
      const isBlocked = status === 403 || status === 429 || status === 503 ||
        /just a moment|verify you are human|attention required|enable javascript and cookies|access denied|captcha/i.test(gateText);

      if (isBlocked) {
        console.log(`[SKIP/BLOCKED] ${url} (HTTP ${status}) — pick another open reference URL.`);
        summary.push({ url, status, blocked: true });
        await ctx.close();
        continue;
      }

      // Dismiss standard cookie/newsletter banners cleanly (never touches CAPTCHAs or login walls)
      const dismissSelectors = [
        '#CybotCookiebotDialogBodyButtonDecline',
        '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
        'button:has-text("Decline all")',
        'button:has-text("Only necessary")',
        'button:has-text("Deny")',
        'button:has-text("Reject")',
        'button:has-text("Accept all")',
        'button:has-text("Accept")',
        'button[aria-label="Close"]',
      ];
      for (const sel of dismissSelectors) {
        const btn = page.locator(sel).first();
        if (await btn.isVisible({ timeout: 200 }).catch(() => false)) {
          await btn.click({ timeout: 1000 }).catch(() => {});
          await page.waitForTimeout(400);
          break;
        }
      }

      // If a simple non-CAPTCHA "Enter" intro button or 0-100% preloader is present, wait up to 3s for it to clear
      const enterBtn = page.locator('button:has-text("Enter"), a:has-text("Enter site")').first();
      if (await enterBtn.isVisible({ timeout: 200 }).catch(() => false)) {
        await enterBtn.click({ timeout: 1000 }).catch(() => {});
        await page.waitForTimeout(1200);
      } else {
        const hasLoader = await page.evaluate(() => {
          const txt = (document.body?.innerText || '').trim();
          return txt.length < 30 && /\d{1,3}%?/.test(txt);
        });
        if (hasLoader) await page.waitForTimeout(3000);
      }

      const heroPath = join(absOut, `${slug}-hero.png`);
      await page.screenshot({ path: heroPath, type: 'png' });

      const specs = await page.evaluate(() => {
        const pick = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const s = getComputedStyle(el);
          return {
            tag: el.tagName.toLowerCase(),
            text: (el.innerText || '').trim().slice(0, 90),
            fontFamily: s.fontFamily,
            fontSize: s.fontSize,
            fontWeight: s.fontWeight,
            lineHeight: s.lineHeight,
            letterSpacing: s.letterSpacing,
            color: s.color,
            backgroundColor: s.backgroundColor,
            padding: `${s.paddingTop} ${s.paddingRight} ${s.paddingBottom} ${s.paddingLeft}`,
          };
        };
        const loadedFonts = [...(document.fonts || [])]
          .filter((f) => f.status === 'loaded')
          .map((f) => `${f.family} (${f.weight})`);
        const allNodes = [...document.querySelectorAll('section, main > div, header, footer, article, [data-scroll-section]')];
        const stickyCount = [...document.querySelectorAll('*')].slice(0, 400).filter((el) => getComputedStyle(el).position === 'sticky').length;
        const sections = allNodes.slice(0, 14).map((el) => {
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return {
            tag: el.tagName.toLowerCase(),
            height: Math.round(r.height),
            display: s.display,
            gridCols: s.gridTemplateColumns !== 'none' ? s.gridTemplateColumns : undefined,
            bg: s.backgroundColor,
            color: s.color,
          };
        });
        const paletteMap = new Map();
        for (const sec of sections) {
          if (sec.bg && sec.bg !== 'rgba(0, 0, 0, 0)') {
            const key = `${sec.bg}|${sec.color}`;
            if (!paletteMap.has(key)) paletteMap.set(key, { bg: sec.bg, color: sec.color });
          }
        }
        const docHeight = document.documentElement.scrollHeight;
        return {
          title: document.title,
          url: location.href,
          docHeight,
          scrollScreens: Number((docHeight / 900).toFixed(2)),
          stickyCount,
          hasCanvas: Boolean(document.querySelector('canvas')),
          svgCount: document.querySelectorAll('svg').length,
          paletteSample: [...paletteMap.values()].slice(0, 8),
          loadedFonts: [...new Set(loadedFonts)].slice(0, 12),
          body: pick('body'),
          header: pick('header, nav'),
          h1: pick('h1'),
          h2: pick('h2'),
          sections,
        };
      });

      // Stepped incremental scroll so ScrollTrigger / Lenis / IntersectionObserver animations trigger and settle
      const steppedScrollTo = async (fromY, toY, steps = 5) => {
        for (let i = 1; i <= steps; i++) {
          const y = Math.round(fromY + ((toY - fromY) * i) / steps);
          await page.evaluate((yy) => window.scrollTo(0, yy), y);
          await page.waitForTimeout(260);
        }
        await page.waitForTimeout(700);
      };

      const maxScroll = Math.max(900, (specs.docHeight || 2400) - 900);
      const midY = Math.max(500, Math.round(maxScroll * 0.35));
      const deepY = Math.max(midY + 400, Math.round(maxScroll * 0.70));

      await steppedScrollTo(0, midY, 5);
      const midPath = join(absOut, `${slug}-mid.png`);
      await page.screenshot({ path: midPath, type: 'png' });

      await steppedScrollTo(midY, deepY, 5);
      const deepPath = join(absOut, `${slug}-deep.png`);
      await page.screenshot({ path: deepPath, type: 'png' });

      const specsPath = join(absOut, `${slug}-specs.json`);
      writeFileSync(specsPath, JSON.stringify(specs, null, 2));

      console.log(`[OK] ${url} -> ${slug}-{hero,mid,deep}.png (${specs.scrollScreens}x screens, canvas:${specs.hasCanvas}, sticky:${specs.stickyCount})`);
      console.log(`     H1: ${specs.h1?.fontFamily || 'n/a'} @ ${specs.h1?.fontSize || 'n/a'} | Body: ${specs.body?.fontFamily || 'n/a'} @ ${specs.body?.fontSize || 'n/a'} | BG: ${specs.body?.backgroundColor || 'n/a'}`);
      summary.push({
        url,
        status,
        slug,
        heroPath,
        midPath,
        deepPath,
        specsPath,
        scrollScreens: specs.scrollScreens,
        hasCanvas: specs.hasCanvas,
        stickyCount: specs.stickyCount,
        h1: specs.h1?.fontSize,
        fonts: specs.loadedFonts.slice(0, 4),
      });
    } catch (err) {
      console.log(`[ERR] ${url}: ${err.message.split('\n')[0]}`);
      summary.push({ url, error: err.message.split('\n')[0] });
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}

writeFileSync(join(absOut, 'index.json'), JSON.stringify(summary, null, 2));
const okCount = summary.filter((s) => s.heroPath).length;
console.log(`\nCaptured ${okCount}/${urls.length} references in ${absOut}`);
if (!okCount) process.exit(1);
