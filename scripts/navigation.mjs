// Walk home-page links without activating outbound links, forms or contact controls.
import { launch } from './lib/pw.mjs';

import { localPreview } from './lib/preview.mjs';
const home=localPreview(process.argv[2]);
const preview=process.argv.includes('--preview');
const browser = await launch();
const errors = new Set();
try {
  const page = await browser.newPage({serviceWorkers:'block'});
  await page.route('**/*', route => {
    const target = new URL(route.request().url());
    if (target.origin === home.origin) return route.continue();
    if (preview && !route.request().isNavigationRequest()) {
      console.warn('Preview runtime dependency: '+target.hostname);
      return route.continue();
    }
    errors.add('External runtime dependency: ' + target.hostname);
    return route.abort();
  });
  await page.goto(home.href, {waitUntil:'networkidle',timeout:15000});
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
      if (url.pathname !== location.pathname) paths.add(url.pathname);
      else if (url.hash && !ids.has(decodeURIComponent(url.hash.slice(1)))) {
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
  for (const path of result.paths) {
    const target = new URL(home);
    target.pathname = path;
    const response = await page.request.head(target.href,{maxRedirects:0, timeout:5000});
    if (preview && response.status()===405) console.warn('HEAD unsupported, verify route manually: '+path);
    else if (response.status() >= 400) errors.add(response.status()+' '+path);
  }
  for (const error of errors) console.error(error);
  if (errors.size) process.exitCode = 1;
  else console.log('PASS: local resource, link and ID checks');
} finally { await browser.close(); }
