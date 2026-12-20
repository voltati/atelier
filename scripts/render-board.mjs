#!/usr/bin/env node
// Renders Figma-style HTML artboards ([data-artboard="<name>"]) into crisp PNGs + redlines.json
// Usage: node scripts/render-board.mjs SITE/_work/sketchboard.html [--out SITE/_work/boards] [--root <dir>]

import { createHash } from 'node:crypto';
import { readFileSync, mkdtempSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { interfaceDetails, editPrompts } from './lib/interface-details.mjs';
import { compareStudies } from './lib/continuity.mjs';
import { sharedChoices } from './lib/interface-proof.mjs';
import { sheet } from './lib/sequence.mjs';
import { critique } from './lib/critique.mjs';
import { glanceSheet, makePairs, sharedFrame } from './lib/hero-pairs.mjs';
import { renderStudies } from './lib/studies.mjs';
import { firstScreen } from './lib/first-screen.mjs';
import { workflow, skillVersion } from './lib/version.mjs';
import { assertViewport } from './lib/evidence.mjs';
import { launch } from './lib/pw.mjs';

const selfPath = realpathSync(fileURLToPath(import.meta.url));
const scriptsDir = dirname(selfPath);

const args = process.argv.slice(2);
let htmlArg = '';
let outArg = '';
let rootArg = '';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) outArg = args[++i];
  else if (args[i] === '--root' && args[i + 1]) rootArg = args[++i];
  else if (!args[i].startsWith('-') && !htmlArg) htmlArg = args[i];
}

if (!htmlArg) {
  console.error('Usage: node scripts/render-board.mjs <path/to/board.html> [--out <dir>] [--root <dir>]');
  process.exit(2);
}

const htmlPath = resolve(htmlArg);
if (!existsSync(htmlPath)) {
  console.error(`Missing HTML file: ${htmlPath}`);
  process.exit(2);
}

// Independent documents get separate CSS, scripts and IDs. Keep legacy
// article boards working without requiring a wrapper in the new format.
const separate=statSync(htmlPath).isDirectory();
const candidates=['a','b','c'];
if(separate && (basename(htmlPath)!=='directions' || candidates.some(id=>!existsSync(join(htmlPath,id+'.html')))))
  throw Error('A directions/ folder needs a.html, b.html and c.html.');
let serveRoot;
if (rootArg) {
  serveRoot = resolve(rootArg);
} else {
  const parent = dirname(htmlPath);
  serveRoot = basename(parent) === '_work' ? dirname(parent) : parent;
}

const relUrlPath = relative(serveRoot, htmlPath).split('\\').join('/');
if (relUrlPath.startsWith('..')) {
  console.error(`HTML file (${htmlPath}) must be inside serve root (${serveRoot}). Pass --root to override.`);
  process.exit(2);
}

const boards = outArg ? resolve(outArg) : join(dirname(htmlPath), 'boards');
mkdirSync(boards, { recursive: true });
const pass = basename(htmlPath,'.html');
const spec = pass === 'spec-board';
const directions = pass === 'directions';
const heroes = pass === 'heroes';
const roughs = pass === 'roughs';
const study = directions || heroes || pass === 'sequence';
const expected = spec ? ['spec-hero','spec-artifact','spec-mobile','spec-mobile-flow'] :
  ['a','b','c'].flatMap(c=>['concept-'+c,'concept-'+c+'-mobile']);
const outDir = mkdtempSync(join(boards,pass+'-'));
const sources=separate ? candidates.map(id=>join(htmlPath,id+'.html')) : [htmlPath];
const snapshots=new Map(sources.map(path=>[path,readFileSync(path)]));
function sourceDigest() {
  const sha=createHash('sha256');
  for(const [path,bytes] of [...snapshots].sort(([a],[b])=>a.localeCompare(b))) {
    if(!readFileSync(path).equals(bytes)) throw Error('Source changed during capture: '+path);
    sha.update(JSON.stringify([relative(serveRoot,path),bytes.length])).update(bytes);
  }
  return sha.digest('hex');
}

function startServer(targetDir) {
  return new Promise((res, rej) => {
    const srv = spawn('python3', [join(scriptsDir, 'serve.py'), targetDir, '0', '--study-utf8'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; srv.kill('SIGTERM'); rej(new Error(`serve.py timeout: ${err || out}`)); }
    }, 8000);
    srv.stdout.on('data', (d) => {
      out += d.toString();
      const m = out.match(/READY\s+(\d+)/);
      if (m && !settled) { settled = true; clearTimeout(timer); res({ srv, port: Number(m[1]) }); }
    });
    srv.stderr.on('data', (d) => { err += d.toString(); });
    srv.on('exit', (code) => {
      if (!settled) { settled = true; clearTimeout(timer); rej(new Error(`serve.py exited ${code}: ${err}`)); }
    });
  });
}

const { srv, port } = await startServer(serveRoot);
const targetUrl = `http://127.0.0.1:${port}/${relUrlPath.split('/').map(encodeURIComponent).join('/')}`;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};
const mimeFor = file => MIME_TYPES[extname(file).toLowerCase()] || 'application/octet-stream';

const errors = [];
const waitAssets = async (page) => {
  await page.evaluate(() => Promise.race([
    new Promise((_,reject)=>setTimeout(()=>reject(Error('Asset readiness timed out')),15000)),
    (async()=>{
    await Promise.all([...document.fonts].map(font=>font.load()));
    await document.fonts.ready;
    await Promise.all([...document.images].map(img=>{ img.loading='eager'; return img.decode(); }));
    let last='', stable=0;
    while(stable<3) {
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const key=[document.documentElement.scrollHeight,document.documentElement.scrollWidth].join();
      stable=key===last ? stable+1 : 0;
      last=key;
    }
    })()
  ])).catch(error=>{
    if (errors.length) throw Error(errors.join('\n'),{cause:error});
    throw error;
  });
};

const extractRootTokens = (page) => page.evaluate(() => {
  const tokens = {};
  for (const sheet of [...document.styleSheets]) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of [...rules]) {
      if (rule.type === CSSRule.STYLE_RULE && /:root\b/.test(rule.selectorText || '')) {
        for (const prop of [...rule.style]) {
          if (prop.startsWith('--')) tokens[prop] = rule.style.getPropertyValue(prop).trim();
        }
      }
    }
  }
  return tokens;
});

const extractBoardMetrics = (loc) => loc.evaluate((el) => {
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);

  // Scoped authored CSS custom properties on this artboard (preserves oklch(), clamp(), etc.)
  const scopedTokens = {};
  for (const prop of [...el.style]) {
    if (prop.startsWith('--')) scopedTokens[prop] = el.style.getPropertyValue(prop).trim();
  }
  for (const sheet of [...document.styleSheets]) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of [...rules]) {
      if (rule.type !== CSSRule.STYLE_RULE || !rule.selectorText) continue;
      let matches = false;
      try { matches = el.matches(rule.selectorText); } catch { continue; }
      if (!matches) continue;
      for (const prop of [...rule.style]) {
        if (prop.startsWith('--')) scopedTokens[prop] = rule.style.getPropertyValue(prop).trim();
      }
    }
  }

  // Deduplicated typography specs (no arbitrary 24-node truncation)
  const typography = [];
  const seenType = new Set();
  for (const node of el.querySelectorAll('h1, h2, h3, h4, p, a, button, li, figcaption, [data-redline]')) {
    const ns = getComputedStyle(node);
    if (ns.display === 'none' || ns.visibility === 'hidden') continue;
    const text = (node.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!text) continue;
    const sig = `${node.tagName}|${node.className || ''}|${ns.fontFamily}|${ns.fontSize}|${ns.fontWeight}|${ns.color}`;
    if (seenType.has(sig)) continue;
    seenType.add(sig);
    typography.push({
      tag: node.tagName.toLowerCase(),
      className: node.className || '',
      fontFamily: ns.fontFamily,
      fontSize: ns.fontSize,
      lineHeight: ns.lineHeight,
      fontWeight: ns.fontWeight,
      letterSpacing: ns.letterSpacing,
      color: ns.color,
      text,
    });
  }

  // Deduplicated grid/flex layout tracks (no arbitrary 16-node truncation)
  const layout = [];
  const seenLayout = new Set();
  for (const node of [el, ...el.querySelectorAll('*')]) {
    const ns = getComputedStyle(node);
    if (ns.display === 'grid' || ns.display === 'inline-grid' || ns.display === 'flex') {
      const sig = `${node.tagName}|${node.className || ''}|${ns.display}|${ns.gridTemplateColumns}|${ns.gap}|${ns.padding}`;
      if (seenLayout.has(sig)) continue;
      seenLayout.add(sig);
      layout.push({
        tag: node.tagName.toLowerCase(),
        className: node.className || '',
        display: ns.display,
        gridTemplateColumns: ns.gridTemplateColumns,
        gap: ns.gap,
        padding: ns.padding,
      });
    }
  }

  const bgSet = new Set();
  const fgSet = new Set();
  for (const node of [el, ...el.querySelectorAll('*')]) {
    const ns = getComputedStyle(node);
    if (ns.backgroundColor && ns.backgroundColor !== 'rgba(0, 0, 0, 0)' && ns.backgroundColor !== 'transparent') {
      bgSet.add(ns.backgroundColor);
    }
    if (ns.color) fgSet.add(ns.color);
  }

  return {
    width: Math.round(r.width),
    height: Math.round(r.height),
    viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
    backgroundColor: s.backgroundColor,
    color: s.color,
    fontFamily: s.fontFamily,
    fontSize: s.fontSize,
    lineHeight: s.lineHeight,
    tokens: scopedTokens,
    palette: { backgrounds: [...bgSet], colors: [...fgSet] },
    typography,
    layout,
  };
});

// Review A/B/C together at equal scale. The originals stay available for type and crop inspection.
async function comparison(browser, artboards) {
  const names = ['a','b','c'].filter(c=>artboards['concept-'+c]);
  const page = await browser.newPage({viewport:{width:1016, height:20+names.length*470}});
  try {
    const img = name => '<img height="450" alt="' + name + '" src="data:image/png;base64,' +
      readFileSync(artboards[name].png).toString('base64') + '">';
    const rows = names.map(c => '<div>' + c.toUpperCase() + img('concept-'+c) +
      img('concept-'+c+'-mobile') + '</div>');
    await page.setContent('<style>body{background:#e5e5e5;color:#333;margin:20px;font:bold 22px system-ui}' +
      'div{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}</style>' + rows.join(''));
    await page.screenshot({path:join(outDir,'comparison.png')});
  } finally { await page.close(); }
}

let browser;
try {
  browser = await launch({ headless:true });
  const open = async (mobile, name, motion=false) => {
    const viewport = mobile ? {width:390,height:844} : {width:1440,height:900};
    const p = await browser.newPage({serviceWorkers:"block",viewport, isMobile:mobile, hasTouch:mobile, deviceScaleFactor:mobile && !study ? 2 : 1,
      reducedMotion:!motion && (study || roughs) ? 'reduce' : 'no-preference'});
    await p.context().routeWebSocket('**/*',socket=>{
      errors.push(name+': unexpected WebSocket '+socket.url());
      socket.close();
    });
    await p.context().route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url());
      if (url.origin!==new URL(targetUrl).origin || req.method()!=='GET') {
        errors.push(name+': external or non-read request '+url.href);
        return route.abort();
      }
      if(url.pathname==='/favicon.ico') return route.fulfill({status:204});
      let decoded;
      try {
        decoded=decodeURIComponent(url.pathname);
      } catch {
        errors.push(name+': malformed URL path '+url.pathname);
        return route.abort();
      }
      const file=resolve(serveRoot,'.'+decoded);
      if(!existsSync(file) || relative(realpathSync(serveRoot),realpathSync(file)).startsWith('..') || !statSync(file).isFile()){
        errors.push(name+': missing or outside root '+url.pathname);
        return route.abort();
      }
      if(!snapshots.has(file)) snapshots.set(file,readFileSync(file));
      return route.fulfill({body:snapshots.get(file),contentType:mimeFor(file)});
    });
    p.on('pageerror', e => errors.push(name+': '+e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push(name+': '+m.text()); });
    const url=separate ? targetUrl+'/'+(name==='directions'?'a':name[0])+'.html' : targetUrl;
    await p.goto(url, {waitUntil:'load',timeout:20000});
    return p;
  };
  const page = await open(false, pass);
  const names = separate ? candidates : study
    ? await page.locator('[data-sequence]').evaluateAll(els=>els.map(e=>e.dataset.sequence))
    : await page.locator('[data-artboard]').evaluateAll(els=>els.map(e=>e.dataset.artboard));
  if (!study && !roughs && (names.length !== expected.length || !expected.every(name=>names.includes(name))))
    throw Error('Expected exactly once: '+expected.join(', ')+'. Found: '+names.join(', '));
  const redlines = {
    pass, skill:workflow, skillVersion, sourceHash:sourceDigest(),
    direction: await page.locator('html').getAttribute('data-direction') || 'unknown',
    revision: await page.locator('html').getAttribute('data-revision') || 'unknown',
    source: htmlPath, serveRoot, timestamp:new Date().toISOString(),
    rootTokens:await extractRootTokens(page), loadedFonts:[], artboards:{}, errors,
  };
  if (study && !separate) {
    const choices=await page.locator('[data-sequence][data-challenge]').evaluateAll(items=>
      items.map(el=>[el.dataset.sequence,el.dataset.challenge]));
    if (choices.length) {
      const [[id,view]]=choices;
      if (!heroes || choices.length!==1 || id!=='c' || !['desktop','phone'].includes(view))
        throw Error('Use data-challenge="desktop" or "phone" only on c in heroes.html');
      redlines.challenge={view,base:'a',variant:id};
    }
  }
  // A contact sheet for experiments before the work has a layout. Deliberately
  // free of the markers, viewport pairs and geometry rules for a real opening.
  if (roughs) {
    await waitAssets(page);
    const png=join(outDir,'roughs.png');
    const bytes=await page.screenshot({path:png,fullPage:true});
    redlines.roughs={png, width:bytes.readUInt32BE(16), height:bytes.readUInt32BE(20),
      sha256:createHash('sha256').update(bytes).digest('hex')};
    redlines.loadedFonts=await page.evaluate(()=>[...document.fonts].filter(f=>f.status==='loaded')
      .map(f=>f.family+' ('+f.weight+')'));
    console.log('Exploration only -> '+png);
  }
  if (!study) await page.close();

  if (study) await renderStudies({browser,open:(mobile,key,motion)=>
    key===names[0]+'-d' && !motion ? page : open(mobile,key,motion),waitAssets,separate,names,outDir,redlines,directions,heroes,extractBoardMetrics});
  else if (!roughs) await renderFixedBoards();

  async function renderFixedBoards() {
    const seen = new Map(), fonts = new Set();
    for (const name of expected) {
      const mobile = name.includes('mobile');
      const requested = mobile ? [390,844] : [1440,900];
      // Isolate both sizes. A fixed header or negative bleed on a neighbouring
      // desktop concept must never paint over the current one.
      const p = await open(mobile, name);
      try {
        const loc = p.locator('[data-artboard="'+name+'"]');
        const vp = await loc.getAttribute('data-viewport');
        if ((mobile || vp !== null) && vp !== requested.join('x'))
          throw Error(name+': expected data-viewport="'+requested.join('x')+'"');
        await loc.evaluate(el => {
          for (const container of [document.documentElement, document.body]) {
            container.style.margin = container.style.padding = '0';
          }
          document.body.style.display = 'block';
          for (const other of document.querySelectorAll('[data-artboard]')) {
            if (other !== el) other.style.setProperty('display','none','important');
          }
          el.style.margin = '0';
          scrollTo(0,0);
        });
        await waitAssets(p);
        await assertViewport(p,requested,name);
        for (const font of await p.evaluate(()=>[...document.fonts].filter(f=>f.status==='loaded')
          .map(f=>f.family+' ('+f.weight+')'))) fonts.add(font);
        const metrics = await extractBoardMetrics(loc);
        metrics.details=await p.evaluate(interfaceDetails).catch(()=>null);
        const bounds = await loc.boundingBox();
        if (!bounds || Math.abs(bounds.x) > .5 || Math.abs(bounds.y) > .5 ||
            metrics.width !== requested[0] || metrics.height !== requested[1])
          errors.push(name+': expected a '+requested.join('x')+' board at 0,0, got '+JSON.stringify(bounds));
        if (!spec || name === 'spec-hero' || name === 'spec-mobile') {
          metrics.firstScreen = await loc.evaluate(firstScreen,{board:true});
          for (const issue of metrics.firstScreen.issues) errors.push(name+': '+issue);
          for (const warning of metrics.firstScreen.warnings) console.warn(name+': '+warning);
        }
        const png = join(outDir, name+'.png');
        const bytes = await p.screenshot({path:png});
        const sha256 = createHash('sha256').update(bytes).digest('hex');
        if (seen.has(sha256)) errors.push(name+': identical rendering to '+seen.get(sha256));
        seen.set(sha256,name);
        redlines.artboards[name] = {png,sha256,...metrics};
        console.log('Rendered '+name+' '+metrics.width+'x'+metrics.height+' -> '+png);
      } finally { await p.close(); }
    }
    redlines.loadedFonts = [...fonts];
  }
  // Failed candidates remain as diagnostic frames only. Never present an invalid set.
  redlines.sourceHash=sourceDigest();
  const ids = ['a','b','c'].filter(c=>redlines.artboards['concept-'+c]);
  const conceptPass=!spec && !roughs && (!study || directions || heroes);
  const journeyViews=c=>{
    const views={};
    for (const [view,code] of [['phone','m'],['desktop','d']]) {
      const prefix=c+'-'+code, study=redlines.studies[prefix];
      views[view+'-page']=prefix+'.png';
      if(study.reducedOpening) views[view+'-reduced']=study.reducedOpening;
      if(code==='m' && study.short) views.short=study.short;
      for(const phase of ['focus','end']) views[view+'-'+phase]=prefix+'-'+phase+'.png';
      for(const set of [study.scenes,study.reducedScenes]) for(const track of set?.tracks || []) {
        const name=view+track.key.slice(prefix.length);
        views[name]=track.contact;
        if(track.preview) views[name+'-play']=track.preview;
        if(track.active?.file) views[name+'-active']=track.active.file;
        for(const frame of track.frames) views[name+'-'+frame.label]=frame.file;
      }
    }
    return views;
  };
  const blindKey=()=>critique(outDir,ids,c=>({
    phone:'concept-'+c+'-mobile.png', desktop:'concept-'+c+'.png',
    ...(directions ? journeyViews(c) : {}),
    ...(heroes ? {short:c+'-m-short.png',laptop:c+'-d-short.png'} : {})
  }));
  if (errors.length) {
    // A clipped word in an ambitious sketch should not end the discussion.
    // Keep diagnostic comparisons separate. Never certify a failed board.
    const faultCount=Object.values(redlines.artboards).reduce((n,b)=>n+(b.firstScreen?.issues.length||0),0);
    if ((pass==='sketchboard' || heroes) && ids.length>=2 && faultCount===errors.length) {
      const key=blindKey();
      await makePairs(browser,outDir,redlines.artboards,key,'repair-pairs',redlines.challenge);
      writeFileSync(join(outDir,'repair.json'),JSON.stringify({skillVersion,passed:false,critiqueKey:key,challenge:redlines.challenge,errors},null,2));
      console.warn('For repair only, rerender before selection -> '+join(outDir,'repair-pairs'));
    }
    throw Error(errors.join('\n'));
  }
  const openings=Object.entries(redlines.artboards).filter(([,f])=>f.firstScreen);
  if (openings.length) {
    redlines.interfaceNotes=editPrompts(Object.fromEntries(openings.filter(([,f])=>f.details && !f.inheritedFrom).map(([k,f])=>[k,f.details])));
    if (openings.some(([,f])=>!f.details)) redlines.interfaceNotes.push('Some style samples were unavailable. Inspect the opening PNGs.');
    for (const note of redlines.interfaceNotes) console.warn('Inspect: '+note);
  }
  if (conceptPass) {
    redlines.critiqueKey=blindKey();
    redlines.pairs=await makePairs(browser,outDir,redlines.artboards,redlines.critiqueKey,'pairs',redlines.challenge);
    if ((directions || heroes) && !redlines.challenge) {
      await glanceSheet(browser,outDir,Object.keys(redlines.critiqueKey),'critique');
      redlines.glance=join(outDir,'glance.png');
      console.log('Judge the openings first. Inspect glance.png, then pairs/ and the full-size numbered openings in '+outDir);
    }
    if (directions) {
      redlines.format=separate?'documents':'articles';
      redlines.openingMode='no-preference';
      redlines.history=compareStudies(outDir,redlines);
      for(const note of redlines.history?.notes || []){
        redlines.reviewNotes.push(note);
        console.warn('Inspect: '+note);
      }
      // A private, recoverable record of the study markup. Runtime assets
      // belong to the project. Never put source or provenance in critique/.
      for(const path of sources)writeFileSync(join(outDir,basename(path)+'.txt'),snapshots.get(path));
      redlines.laterPairs=[];
      redlines.interfaceProofs=[];
      redlines.journeys=[];
      // Use the anonymous copies so all three rows share the same order as
      // the full-size images. No extra navigation or page captures needed.
      for(const [view,code] of [['phone','m'],['desktop','d']]){
        const journey=view+'-journeys.png';
        const frames=['','-focus','-end'].flatMap(phase=>Object.keys(redlines.critiqueKey).map(label=>({
          file:join('critique',label,view+phase+'.png'),
          label:label+' · '+(phase.slice(1)||'opening'),width:view==='phone'?390:1440
        })));
        await sheet(browser,outDir,journey,frames,3,view==='phone'?.65:.35);
        redlines.journeys.push(journey);
        const rows=Object.entries(redlines.critiqueKey).map(([label,id])=>({
          label,proof:redlines.studies[id+'-'+code].interface
        }));
        if(rows.some(row=>!row.proof)) continue;
        for(const msg of sharedChoices(rows.map(row=>row.proof))){
          redlines.interfaceNotes.push(view+' · '+msg);
          console.warn('Inspect: '+view+' · '+msg);
        }
        for(const field of ['plain','details']){
          const file=view+'-'+(field==='plain'?'interface':'details')+'.png';
          const width=view==='phone'?390:1440;
          await sheet(browser,outDir,file,rows.map(({label,proof})=>({
            label,file:proof[field],width:field==='plain'?width:proof.cropWidth
          })),3,field==='plain'&&view==='desktop'?.36:1);
          redlines.interfaceProofs.push(file);
        }
      }
      for (const phase of ['-focus','-end']) redlines.laterPairs.push(...await makePairs(browser,
        outDir,redlines.artboards,redlines.critiqueKey,'later-pairs',null,phase));
    }
    if(directions) {
      console.log('After the opening verdict, compare phone-journeys.png and desktop-journeys.png.');
      console.log('Keep the original critique/NN for --against. Preserve the strongest picture while refining the visit.');
      for(const [number,id] of Object.entries(redlines.critiqueKey)) {
        const ready=['m','d'].every(code=>{
          const scenes=redlines.studies[id+'-'+code].scenes;
          return scenes?.tracks.some(t=>t.visibleForward && t.visibleReverse) && !scenes.issues.length;
        });
        if(!ready) console.warn('Motion unproven for '+number+' · If selected for a motion brief, try a working transformation on phone and desktop before finishing artwork.');
      }
    } else console.log('Judge the pictures in pairs -> '+join(outDir,'pairs'));
    console.log('Check full-size numbered views -> '+join(outDir,'critique'));
    if (pass==='sketchboard' || directions) {
      redlines.reviewNotes??=[];
      for (const view of ['phone','desktop']) if (sharedFrame(redlines.artboards,view)) {
        const note=view+' · All three titles and actions sit in similar places. Does the same arrangement actually serve three different ideas? Check the pictures before changing anything.';
        redlines.reviewNotes.push(note);
        console.warn('Inspect: '+note);
      }
    }
    for (const [view,suffix,width] of [['phone','-mobile',390],['desktop','',1440]]) {
      const file=view+'-lineup.png';
      const rows=ids.map(c=>({file:'concept-'+c+suffix+'.png',label:c.toUpperCase(),width}));
      await sheet(browser,outDir,file,rows,ids.length,Math.min(1,1590/(width*ids.length)));
      redlines[view+'Lineup']=join(outDir,file);
    }
    await comparison(browser,redlines.artboards);
    redlines.comparison = join(outDir,'comparison.png');
    console.log('Compare desktop and phone -> '+redlines.comparison);
  }
  const redlinePath = join(outDir,'redlines.json');
  writeFileSync(redlinePath, JSON.stringify(redlines,null,2));
  console.log('Redlines written -> '+redlinePath);
} finally {
  srv.kill('SIGTERM');
  await browser?.close();
}
