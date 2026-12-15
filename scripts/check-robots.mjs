import {elements} from './lib/source.mjs';
import {parseRobotsHeader, parseRobotsMeta, hasUnscopedNoindex, blocksProduction} from './lib/robots.mjs';
const [origin, mode, route='/robots.txt'] = process.argv.slice(2);
if (!['draft','production'].includes(mode)) throw Error('Usage: check-robots.mjs ORIGIN draft|production [second-route]');
const seen = new Set();
for (const path of ['/',route]) {
  const response = await fetch(new URL(path,origin),{redirect:'follow',signal:AbortSignal.timeout(12000)});
  const header = response.headers.get('x-robots-tag') || '';
  const metaTags = elements(await response.text()).filter(n=>n.tagName==='meta')
    .map(n=>Object.fromEntries(n.attrs.map(a=>[a.name,a.value])))
    .filter(a=>/^(robots|googlebot|bingbot)$/i.test(a.name || ''));
  const meta = metaTags.map(a=>a.content || '').join(',');
  console.log('Final origin',new URL(response.url).origin,'meta',meta||'(absent)');
  const headerEntries = parseRobotsHeader(header);
  const metaEntries = metaTags.flatMap(a=>parseRobotsMeta(a.name, a.content || ''));
  const draftBlocked = hasUnscopedNoindex(headerEntries);
  const prodBlocked = blocksProduction(headerEntries) || blocksProduction(metaEntries);
  console.log(response.status,response.url,'X-Robots-Tag',header || '(absent)');
  if (!response.ok || seen.has(response.url) || (mode==='draft' ? !draftBlocked : prodBlocked))
    throw Error('Unexpected final status, route or robots directive');
  seen.add(response.url);
}
