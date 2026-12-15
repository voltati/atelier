// Throttled phone LCP, like the jury's phone: 390x844 at 2x, 4x CPU, ~1.6 Mbps, 150 ms latency.
// node lcp.mjs <url> [--runs 3] [--resources]
// Prints FCP, LCP (median of runs) and the LCP element; --resources lists what loaded when.
import { launch, PHONE } from './lib/pw.mjs';
import { visit } from './lib/safe-action.mjs';
import { validateOptions } from './lib/options.mjs';
import { localPreview } from './lib/preview.mjs';

const parsed = validateOptions(process.argv.slice(2), ['--runs'], ['--resources']);
const rawUrl = parsed.positionals[0];
if (!rawUrl) { console.error('usage: lcp.mjs <url> [--runs 3] [--resources]'); process.exit(1); }
const url = localPreview(rawUrl).href;
const runs = parsed.values['--runs'] !== undefined ? Number(parsed.values['--runs']) : 1;
if (!Number.isSafeInteger(runs) || runs < 1 || runs > 20) throw Error('Expected 1–20 runs');
const showRes = parsed.flags.has('--resources');

const b = await launch();
const results = [];
try {
  for (let i = 0; i < runs + 1 && results.filter(r => r.lcp?.t > 0).length < runs; i++) {
    const ctx = await b.newContext({ ...PHONE, serviceWorkers: 'block' });
    try {
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Network.enable');
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
      await p.addInitScript(() => {
        window.__lcp = [];
        new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lcp.push({
          t: Math.round(e.startTime), el: e.element ? `${e.element.tagName.toLowerCase()}${e.element.className ? `.${String(e.element.className).trim().replace(/\s+/g, '.')}` : ''}` : '?', url: (e.url || '').split('/').pop(),
        }))).observe({ type: 'largest-contentful-paint', buffered: true });
      });
      const response = await visit(p, url, { waitUntil: 'load' });
      console.log('Navigation', response.status(), p.url());
      await p.waitForTimeout(4000);
      const r = await p.evaluate(() => ({
        lcp: window.__lcp.at(-1),
        fcp: Math.round((performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0),
        res: performance.getEntriesByType('resource').map((x) => [x.name.split('/').pop().split('?')[0], Math.round(x.startTime), Math.round(x.responseEnd), x.transferSize]),
      }));
      results.push(r);
    } finally {
      await ctx.close();
    }
  }
} finally {
  await b.close();
}
const valid = results.filter(r => r.lcp?.t > 0);
if (runs < 3) console.log('Provisional measurement (fewer than three runs)');
console.log('Valid LCP samples ' + valid.length + '/' + runs + ' in ' + results.length + ' attempts for ' + url);
if (valid.length < runs) process.exitCode = 1;
if (!valid.length) throw Error('No valid LCP samples');
valid.sort((a, b2) => (a.lcp?.t || 0) - (b2.lcp?.t || 0));
const midSample = valid[Math.floor(valid.length / 2)];
const mid = valid.length % 2 === 0
  ? { ...midSample, lcp: { ...midSample.lcp, t: Math.round((midSample.lcp.t + valid[valid.length / 2 - 1].lcp.t) / 2) } }
  : midSample;
const verdict = !mid.lcp ? 'no LCP' : mid.lcp.t < 2500 ? 'good' : mid.lcp.t < 4000 ? 'needs work' : 'poor';
console.log(`FCP ${mid.fcp} ms | LCP ${mid.lcp?.t ?? '?'} ms (${verdict}) on ${mid.lcp?.el}${mid.lcp?.url ? ` ${mid.lcp.url}` : ''}${runs > 1 ? ` | runs: ${results.map((r) => r.lcp?.t).join(', ')}` : ''}`);
if (showRes) for (const [n, s, e, sz] of mid.res.sort((a, b2) => a[2] - b2[2])) console.log(`  ${String(s).padStart(5)} → ${String(e).padStart(5)} ms  ${String(Math.round(sz / 1024)).padStart(4)} KB  ${n}`);
