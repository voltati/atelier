// Walk home-page links without activating outbound links, forms or contact controls.
import {visit} from './lib/safe-action.mjs';
import { launch } from './lib/pw.mjs';
import { localPreview } from './lib/preview.mjs';
import { validateOptions } from './lib/options.mjs';

const parsed = validateOptions(process.argv.slice(2), [], ['--preview']);
const home = localPreview(parsed.positionals[0]);
const preview = parsed.flags.has('--preview');
const browser = await launch();
const errors = new Set();
try {
  const page = await browser.newPage({serviceWorkers:'block'});
  const recordExternal = req => {
    let target;
    try { target = new URL(req.url()); } catch { return false; }
    if (!/^https?:$/.test(target.protocol) || target.origin === home.origin) return false;
    if (preview && !req.isNavigationRequest()) {
      console.warn('Preview runtime dependency: ' + target.hostname);
      return false;
    }
    errors.add('External runtime dependency: ' + target.hostname);
    return true;
  };
  await page.context().route('**/*', route => {
    const req = route.request();
    let target;
    try { target = new URL(req.url()); } catch { return route.fallback(); }
    if (!/^https?:$/.test(target.protocol) || target.origin === home.origin) return route.fallback();
    if (!recordExternal(req)) return route.fallback();
    return route.abort();
  });
  await visit(page, home.href, {
    waitUntil:'networkidle',
    timeout:15000,
    onBlocked: req => { recordExternal(req); },
  });
  const result = await page.evaluate(() => {
    const issues = [], paths = new Set(), ids = new Set();
    for (const {id} of document.querySelectorAll('[id]')) {
      if (ids.has(id)) issues.push('Duplicate ID: '+id);
      ids.add(id);
    }
    for (const el of document.querySelectorAll('a[href]')) {
      const href = el.getAttribute('href').trim();
      if (!href || href === '#' || /^javascript:/i.test(href)) {
        issues.push('Placeholder link: '+el.textContent.trim().slice(0,40));
        continue;
      }
      let url;
      try {
        url = new URL(href, document.baseURI);
      } catch {
        issues.push('Malformed link: ' + href.slice(0, 80));
        continue;
      }
      if (url.origin !== location.origin) continue;
      if (url.pathname !== location.pathname || url.search !== location.search) paths.add(url.href);
      else if (url.hash && !/^#top$/i.test(url.hash) && !ids.has(window.__qaFragment(url.hash))) {
        issues.push('Missing target: '+url.hash);
      }
    }
    for (const el of document.querySelectorAll('[aria-controls],[aria-labelledby],[aria-describedby]')) {
      for (const name of ['aria-controls','aria-labelledby','aria-describedby']) {
        for (const id of el.getAttribute(name)?.trim().split(/\s+/) ?? []) {
          if (!ids.has(id)) issues.push('Missing '+name+' target: '+id);
        }
      }
    }
    return {issues, paths:[...paths]};
  });
  for (const issue of result.issues) errors.add(issue);
  const destinations = new Map();
  for (const href of result.paths) {
    const url = new URL(href), hash = url.hash;
    url.hash = '';
    if (!destinations.has(url.href)) destinations.set(url.href,new Set());
    if (hash) destinations.get(url.href).add(hash);
  }
  const pending = [...destinations.keys()].sort();
  const deadline = Date.now()+30000;
  async function check() {
    while (pending.length) {
      const initial = pending.shift();
      let target = new URL(initial);
      try {
        let fragments = [...destinations.get(initial)];
        for (let hop=0;;hop++) {
          if (hop>5 || target.origin!==home.origin || target.username || target.password || Date.now()>=deadline)
            throw Error('Unexpected redirect or timeout '+target.href);
          const reqOpts = {maxRedirects:0, timeout:Math.min(5000,Math.max(1,deadline-Date.now()))};
          let response = fragments.length
            ? await page.request.get(target.href, reqOpts)
            : await page.request.head(target.href, reqOpts);
          if (!fragments.length && [405,501].includes(response.status())) {
            await response.dispose();
            response = await page.request.get(target.href, reqOpts);
          }
          try {
            const status=response.status(), location=response.headers().location;
            if ([301,302,303,307,308].includes(status) && location) {
              const next=new URL(location,target);
              if (location.includes('#')) fragments=[next.hash];
              next.hash='';
              target=next;
              continue;
            }
            if (!response.ok() || [204,205].includes(status)) throw Error('HTTP '+status+' '+target.href);
            if (fragments.length) {
              const ct = (response.headers()['content-type'] || '').toLowerCase();
              if (/\b(?:text\/html|application\/xhtml\+xml)\b/.test(ct)) {
                const missing=await page.evaluate(([html,hashes])=>{
                  const doc=new DOMParser().parseFromString(html,'text/html');
                  return hashes.filter(hash=>hash && !/^#top$/i.test(hash) && !doc.getElementById(window.__qaFragment(hash)));
                },[await response.text(),fragments]);
                for (const hash of missing) errors.add('Missing target '+target.href+hash);
              }
            }
            break;
          } finally { await response.dispose(); }
        }
      } catch (error) { errors.add(initial+' '+error.message); }
    }
  }
  await Promise.all(Array.from({length:4},check));
  for (const error of [...errors].sort()) console.error(error);
  if (errors.size) process.exitCode = 1;
  else console.log('PASS: local resource, link and ID checks');
} finally { await browser.close(); }
