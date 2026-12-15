// Walk home-page links without activating outbound links, forms or contact controls.
import {visit} from './lib/safe-action.mjs';
import { launch } from './lib/pw.mjs';

import { localPreview } from './lib/preview.mjs';
const home=localPreview(process.argv[2]);
const preview=process.argv.includes('--preview');
const browser = await launch();
const errors = new Set();
try {
  const page = await browser.newPage({serviceWorkers:'block'});
  await page.context().route('**/*', route => {
    const target = new URL(route.request().url());
    if (target.origin === home.origin) return route.fallback();
    if (preview && !route.request().isNavigationRequest()) {
      console.warn('Preview runtime dependency: '+target.hostname);
      return route.fallback();
    }
    errors.add('External runtime dependency: ' + target.hostname);
    return route.abort();
  });
  await visit(page,home.href, {waitUntil:'networkidle',timeout:15000});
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
      const url = new URL(href, document.baseURI);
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
          const response = await page.request.get(target.href,{maxRedirects:0, timeout:Math.min(5000,Math.max(1,deadline-Date.now()))});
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
              const missing=await page.evaluate(([html,hashes])=>{
                const doc=new DOMParser().parseFromString(html,'text/html');
                return hashes.filter(hash=>hash && !/^#top$/i.test(hash) && !doc.getElementById(window.__qaFragment(hash)));
              },[await response.text(),fragments]);
              for (const hash of missing) errors.add('Missing target '+target.href+hash);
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
