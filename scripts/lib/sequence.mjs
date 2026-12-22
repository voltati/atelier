// Separate the reading experience from the flat, reduced-motion layout.
// All measurements describe frames to inspect. None is a score for design.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { interfaceDetails, editPrompts } from './interface-details.mjs';

export function stops(height, screen, limit = 24) {
  const end = Math.max(0, height - screen);
  if (!end) return [0];
  const count = Math.max(1, Math.min(limit - 1, Math.ceil(end / (.8 * screen))));
  return Array.from({length: count + 1}, (_, i) => Math.round(i * end / count));
}

async function go(page, y, delay) {
  await page.evaluate(top => scrollTo({left:0, top, behavior:'instant'}), y);
  if (delay<500 || process.env.ATELIER_CONSERVATIVE_SCROLL==='1') await page.waitForTimeout(delay);
  else await page.evaluate(async limit=>{
    const start=performance.now();
    let stable=0,last='';
    while(performance.now()-start<limit){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const key=[scrollY,document.documentElement.scrollHeight,document.fonts.status].join();
      const moving=document.getAnimations().some(a=>
        (!a.timeline || a.timeline===document.timeline) &&
        a.playState==='running' && a.effect?.getTiming().iterations!==Infinity);
      stable=!moving && last===key ? stable+1 : 0;
      if(stable>=4 && performance.now()-start>=360) break;
      last=key;
    }
  },delay);
  // Wait for the browser to paint, including scroll handlers scheduled with rAF.
  await page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

// Call on a fresh page with prefers-reduced-motion: reduce. No injected CSS,
// no action focus and no reusing the scroll position of a previous test.
export async function overview(page, path) {
  const size = await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight]);
  for (const y of stops(...size, 60)) await go(page, y, 80);
  await go(page, 0, 250);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.race([
      Promise.allSettled([...document.images].filter(el => el.getClientRects().length).map(el => el.decode())),
      new Promise(resolve => setTimeout(resolve, 2000))
    ]);
  });
  const result = await page.evaluate(() => ({
    width:innerWidth, viewportHeight:innerHeight, height:document.documentElement.scrollHeight, top:scrollY, left:scrollX,
    reduced:matchMedia('(prefers-reduced-motion: reduce)').matches
  }));
  if (result.top || result.left) throw Error('Could not return to the origin for the overview');
  await page.screenshot({path, fullPage:true});
  return result;
}

// Render only captured pixels and plain labels on a separate, local blank page.
// Only idle proof pages are shared. Concurrent sheets use separate contexts.
const idleProof = new WeakMap();

// Same CSS scale for the paired page strips so lengths and proportions survive.
export async function sheet(browser, dir, file, rows, columns, scale, continuations = false, inspect) {
  const items = rows.map((row,index) => {
    const mime = row.file.endsWith('.jpg') ? 'jpeg' : 'png';
    return { label:row.label, mono:!!row.mono, soft:!!row.soft, fold:row.viewportHeight, width:Math.max(1,Math.round(row.width * scale)),
      src:'https://evidence.invalid/'+encodeURIComponent(join(dir,row.file))+'?v='+statSync(join(dir,row.file),{bigint:true}).mtimeNs+'.'+mime };
  });
  const cached=idleProof.get(browser);
  idleProof.delete(browser);
  const idle=cached && !cached.isClosed() ? cached : null;
  const page = idle || await browser.newPage({viewport:{width:1600,height:1000}});
  let ready=Boolean(idle);
  try {
    await page.route('**/*',route=>{
      if(route.request().url()==='https://evidence.invalid/') return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
      const i=items.findIndex(row=>row.src===route.request().url());
      return i<0 ? route.abort() : route.fulfill({path:join(dir,rows[i].file)});
    });
    if (!idle) {
      await page.goto('https://evidence.invalid/');
      ready=true;
    }
    await page.setContent(`<!doctype html><style>
      html,body{margin:0}main{display:inline-grid;padding:16px;gap:12px;background:#ececeb;color:#353535}
      figure{margin:0;align-self:start;overflow:hidden}figcaption{position:relative;z-index:1;font:500 13px/1.3 system-ui;font-variant-numeric:tabular-nums;margin:0 0 7px}
      img{display:block}
    </style><main></main>`);
    await page.evaluate(async ({items,columns}) => {
      const root=document.querySelector('main');
      root.style.gridTemplateColumns='repeat('+columns+',max-content)';
      await Promise.all(items.map(async item => {
        const cache=window.proofImages ??= new Map();
        const image=cache.get(item.src)?.cloneNode() || new Image(), box=document.createElement('figure'), title=document.createElement('figcaption');
        title.textContent=item.label;
        image.src=item.src;
        image.width=item.width;
        image.style.filter=item.soft?'grayscale(1) blur(1.8px)':item.mono?'grayscale(1)':'';
        const crop=document.createElement('div');
        crop.style.overflow='hidden';
        crop.append(image);
        box.append(title,crop);
        root.append(box);
        await image.decode();
        if (image.naturalWidth*image.naturalHeight<=4000000) {
          cache.set(item.src,image.cloneNode());
          if(cache.size>8) cache.delete(cache.keys().next().value);
        }
      }));
    }, {items,columns});
    const main=page.locator('main');
    await main.screenshot({path:join(dir,file)});
    if (continuations) {
      // Remove exactly one viewport at this drawing's scale. An empty column
      // indicates that the entire design fitted in the first viewport.
      await page.evaluate(folds=>{
        [...document.images].forEach((img,i)=>{
          const cut=folds[i]*img.width/img.naturalWidth;
          img.style.marginTop=-cut+'px';
          if (img.height<=cut+.5) img.closest('figure').querySelector('figcaption').textContent+=' · end';
        });
      },items.map(row=>row.fold));
      await main.screenshot({path:join(dir,'continuations.png')});
    }
    if (inspect) return await page.evaluate(inspect);
  } finally {
    let reusable=false;
    try {
      if (!page.isClosed()) {
        await page.unrouteAll({behavior:'wait'});
        if (ready && !idleProof.has(browser)) {
          await page.evaluate(()=>document.body.replaceChildren());
          idleProof.set(browser,page);
          reusable=true;
        }
      }
    } catch { /* Discard unhealthy proof page without masking the original error. */ }
    if (!reusable) {
      try { if (!page.isClosed()) await page.close(); } catch {}
    }
  }
}

export async function pairedSheet(browser, dir, rows) {
  const scale = Math.min(.60, 1570 / rows.reduce((w,r)=>w+r.width,0), 3100 / Math.max(...rows.map(r=>r.height)));
  const more=rows.every(r=>r.viewportHeight>0) && rows.some(r=>r.height>r.viewportHeight);
  await sheet(browser, dir, 'page-pair.png', rows, rows.length, scale, more);
  return more ? 'continuations.png' : null;
}

// In-page measurement. Never report a scrolled-off photo as a tight crop.
// Estimate object-fit loss before masks, ancestor clipping and extra zoom.
// A cropped texture may be exactly right. The viewer decides from the frame.
function inspectFrame() {
  const visible = el => {
    if (!el.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
    const r=el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const crops=[];
  for (const [image,el] of [...document.images].entries()) {
    if (!visible(el) || !el.naturalWidth || !el.naturalHeight || getComputedStyle(el).objectFit !== 'cover') continue;
    const width=el.clientWidth, height=el.clientHeight;
    if (width * height < 6000) continue;
    const ratio=(width / height) / (el.naturalWidth / el.naturalHeight);
    const retained=Math.round(100 * Math.min(ratio, 1/ratio));
    if (retained < 30) crops.push({image,width,height,retained});
  }
  return {
    y:Math.round(scrollY), height:document.documentElement.scrollHeight,
    headings:[...document.querySelectorAll('h1,h2,h3')].filter(visible)
      .map(h=>(h.getAttribute('aria-label') || h.innerText || '').trim().replace(/\s+/g,' ').slice(0,60)).filter(Boolean),
    crops
  };
}

function inspectRoute() {
  const cta = [...document.querySelectorAll('[data-hero-cta]')].find(el=>el.getClientRects().length);
  const flow = document.querySelector('[data-artifact],[data-qa-flow]');
  const target = cta?.getAttribute('data-open-dialog') || cta?.getAttribute('href');
  const destination = target?.startsWith('#') && document.getElementById(window.__qaFragment?.(target) ?? target.slice(1));
  const distinct = Boolean(flow && destination && !flow.contains(cta) &&
    !flow.contains(destination) && !destination.contains(flow));
  const sections=[...document.querySelectorAll('main > section, main > article, body > footer')].map(el=>{
    const rect=el.getBoundingClientRect();
    return {heading:el.querySelector('h1,h2,h3')?.innerText?.trim().replace(/\s+/g,' ').slice(0,48),
      y:Math.round(rect.top+scrollY), screens:+(rect.height/innerHeight).toFixed(2)};
  }).filter(s=>s.screens);
  return {distinct,sections};
}

export async function sequence(page, dir, prefix) {
  const {width,height}=page.viewportSize();
  const total=await page.evaluate(()=>document.documentElement.scrollHeight);
  const plan=stops(total,height);
  const {distinct,sections}=await page.evaluate(inspectRoute);
  const frames=[], notes=[];
  const observed=new Set();
  for (const [i,y] of plan.entries()) {
    await go(page,y,i ? 680 : 100);
    const [frame,details]=await page.evaluate('(()=>{const frame=('+inspectFrame.toString()+')();try{return [frame,('+interfaceDetails.toString()+')()]}catch{return [frame,null]}})()');
    const number=String(i+1).padStart(2,'0');
    const file=prefix+'-view-'+number+'.jpg';
    await page.screenshot({path:join(dir,file),quality:92,scale:'css'});
    frames.push({file,...frame,details});
    for (const crop of frame.crops) {
      if (observed.has(crop.image)) continue;
      observed.add(crop.image);
      notes.push(file+' · '+crop.width+'×'+crop.height+' crop retains about '+crop.retained+'% before extra masks or zoom. Can the viewer recognise the subject?');
    }
  }
  const inspected=frames.filter(f=>f.details);
  const fields=Object.fromEntries(inspected.map(f=>[f.file,f.details]));
  notes.push(...editPrompts(fields));
  if (inspected.length!==frames.length) notes.push(prefix+' · Interface samples incomplete. Inspect the captured frames.');
  const last=frames.at(-1);
  const gaps=frames.some((f,i)=>i && f.y > frames[i-1].y + height);
  if (gaps || last.y + height < last.height - 1)
    notes.push(prefix+' · Some scroll positions were skipped. Inspect the missing stretches separately.');
  if (distinct) notes.push(prefix+' · The opening action leads outside the tested flow. Inspect its actual destination and return.');
  for (const s of sections) if (s.screens >= 3)
    notes.push(prefix+' · '+(s.heading || 'Section at '+s.y)+' spans '+s.screens+' screens. Check the reading rhythm and wayfinding.');
  const contact=prefix+'-sequence.png', mobile=width < 700;
  const rows=frames.map(({file,y},i)=>({file,width,label:String(i+1).padStart(2,'0')+'   /   '+y+' px'}));
  await sheet(page.context().browser(),dir,contact,rows,Math.min(rows.length,mobile?5:3),mobile?215/width:430/width);
  await go(page,0,200);
  return {contact,frames,sections,notes};
}
