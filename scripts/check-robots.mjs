const [origin, mode, route='/robots.txt'] = process.argv.slice(2);
if (!['draft','production'].includes(mode)) throw Error('Usage: check-robots.mjs ORIGIN draft|production [second-route]');
const seen = new Set();
for (const path of ['/',route]) {
  const response = await fetch(new URL(path,origin),{redirect:'follow',signal:AbortSignal.timeout(12000)});
  const header = response.headers.get('x-robots-tag') || '';
  const blocked = /\b(noindex|none)\b/i.test(header);
  console.log(response.status,response.url,'X-Robots-Tag',header || '(absent)');
  if (!response.ok || seen.has(response.url) || (mode==='draft' ? !/(^|,)\s*noindex\b/i.test(header) : blocked))
    throw Error('Unexpected final status, route or robots directive');
  seen.add(response.url);
}
