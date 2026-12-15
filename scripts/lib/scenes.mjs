import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sheet } from './sequence.mjs';

const phases = ['entry', 'turn', 'reveal', 'exit'];

// Use the document track, never the sticky panel's instantaneous box.
function geometry(el) {
  const box = el.getBoundingClientRect();
  const top = scrollY + box.top, end = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const clamp = y => Math.round(Math.max(0, Math.min(end, y)));
  const pinned = box.height > innerHeight && [...el.querySelectorAll('*')].some(child =>
    getComputedStyle(child).position === 'sticky' && child.getClientRects().length);
  return {
    from:clamp(top - (pinned ? 0 : innerHeight * .85)),
    to:clamp(top + box.height - innerHeight * (pinned ? 1 : .15)),
    pinned, height:Math.round(box.height), canvas:[...el.querySelectorAll('canvas[data-qa-renderer],video[data-qa-renderer]')].some(n=>n.checkVisibility({opacityProperty:true,visibilityProperty:true})),
    pan:el.hasAttribute('data-sc-pan') && !matchMedia('(hover:hover) and (pointer:fine)').matches
  };
}

// A scroll offset, a moving header elsewhere and an unused progress variable
// must not count. Keep checking while the browser is moving, including reverse.
async function probe(root, {y,duration=0,reset=false,diagnostic=false}={}) {
  const cache=window.__atelierSceneSamples ??= new WeakMap();
  if (reset) cache.delete(root);
  const relevant=[root,...root.querySelectorAll('*')].filter(el=>!el.closest('[data-fixed-chrome]'));
  if (relevant.length>2500) throw Error('Scene exceeds 2500 elements. Narrow the marked track.');
  function signature() {
    // Hash only rendered properties. Document position and an unused --p
    // change on every scroll even on completely static pages.
    let hash, total=2166136261;
    const nodes=[];
    function add(s) {
      const round=(n,p=10)=>{
        const v=Math.round(Number(n)*p)/p;
        return String(Object.is(v,-0)?0:v);
      };
      const quantize=(str,p=10)=>String(str).replace(/(?<![a-z0-9_#-])-?(?:\d+\.\d+|\.\d+|\d+e[+-]?\d+)(?:e[+-]?\d+)?/gi,m=>round(m,p));
      const normTransform=t=>{
        if(!t || t==='none') return 'none';
        const m2=t.match(/^matrix\(([^)]+)\)$/);
        if(m2){
          const parts=m2[1].split(',').map((v,i)=>round(v,i<4?100:10));
          const out='matrix('+parts.join(', ')+')';
          return out==='matrix(1, 0, 0, 1, 0, 0)'?'none':out;
        }
        const m3=t.match(/^matrix3d\(([^)]+)\)$/);
        if(m3){
          const parts=m3[1].split(',').map((v,i)=>round(v,i>=12&&i<=14?10:100));
          const out='matrix3d('+parts.join(', ')+')';
          return out==='matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)'?'none':out;
        }
        return quantize(t,100);
      };
      const row=[normTransform(s.transform),quantize(s.translate,10),quantize(s.scale,100),quantize(s.rotate,10),
        round(s.opacity,100),quantize(s.clipPath,10),quantize(s.backgroundColor,100),
        quantize(s.backgroundPosition,10),quantize(s.backgroundSize,10),quantize(s.color,100),quantize(s.filter,100),
        s.maskImage,quantize(s.objectPosition,10),s.visibility,s.display,
        quantize(s.strokeDashoffset,10),s.fill,s.d,quantize(s.offsetDistance,10),s.fontVariationSettings,
        quantize(s.width,10),quantize(s.height,10),quantize(s.left,10),quantize(s.top,10),s.content].join('|');
      for (let i=0;i<row.length;i++) hash=Math.imul(hash^row.charCodeAt(i),16777619);
    }
    const rootCss=getComputedStyle(document.documentElement);
    const bodyIsViewport=document.scrollingElement===document.body ||
      (rootCss.overflowX==='visible' && rootCss.overflowY==='visible');
    for(const el of relevant) {
      hash=2166136261;
      const rect=el.getBoundingClientRect();
      if(!rect.width || !rect.height) { nodes.push(null); continue; }
      const style=getComputedStyle(el);
      if(style.position==='fixed' || style.visibility==='hidden') { nodes.push(null); continue; }
      add(style);
      for(const which of ['::before','::after']){
        const pseudo=getComputedStyle(el,which);
        if(!['none','normal'].includes(pseudo.content)) add(pseudo);
      }
      const text=el.currentSrc || (el.childElementCount?'':el.textContent?.slice(0,120));
      if(text) for(let i=0;i<text.length;i++) hash=Math.imul(hash^text.charCodeAt(i),16777619);
      total=Math.imul(total^hash,16777619);
      let visible=el.checkVisibility({opacityProperty:true,visibilityProperty:true});
      let left=Math.max(0,rect.left),right=Math.min(innerWidth,rect.right);
      let top=Math.max(0,rect.top),bottom=Math.min(innerHeight,rect.bottom);
      for(let parent=el.parentElement;visible && parent && parent!==document.documentElement;parent=parent.parentElement) {
        if (parent===document.body && bodyIsViewport) continue;
        const css=getComputedStyle(parent);
        if (css.overflowX==='visible' && css.overflowY==='visible') continue;
        const bounds=parent.getBoundingClientRect();
        if(css.overflowX!=='visible'){left=Math.max(left,bounds.left);right=Math.min(right,bounds.right);}
        if(css.overflowY!=='visible'){top=Math.max(top,bounds.top);bottom=Math.min(bottom,bounds.bottom);}
      }
      visible=visible && right>left && bottom>top;
      nodes.push([hash,visible,rect.bottom<=0 && !el.currentSrc && text ? text.trim().slice(0,42) : '']);
    }
    const previous=cache.get(root);
    cache.set(root,nodes);
    const late=[];
    let visible=0;
    if(previous) nodes.forEach((node,j)=>{
      const old=previous[j];
      if(!node || !old || node[0]===old[0]) return;
      if(node[1] || old[1]) visible++;
      if(node[2]) late.push(node[2]);
    });
    return {total,visible,late,y:Math.round(scrollY),...(diagnostic?{nodes}:{})};
  }
  if(y===undefined) return signature();
  const start=scrollY, t=performance.now(), states=[];
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  for(;;){
    const p=Math.min(1,Math.max(0,((await frame())-t)/duration));
    states.push(signature());
    scrollTo({top:Math.round(start+(y-start)*p),behavior:'instant'});
    if(p===1)break;
  }
  await frame();
  await frame();
  states.push(signature());
  return states;
}

// Compare the same node between frames. Scrolling a static object into the
// viewport cannot earn credit. A moving sibling cannot rescue a late caption.
function changes(states) {
  let visible=0;
  const late=new Set(), positions=new Set();
  for(let i=1;i<states.length;i++){
    const sample=states[i];
    visible+=sample.visible;
    if(sample.visible) positions.add(sample.y);
    for(const text of sample.late) late.add(text);
  }
  return {distinct:new Set(states.map(s=>s.total)).size,visible,late:[...late],positions:[...positions]};
}

export async function shortPhoneTiming(page) {
  const issues=[];
  for(const scene of await page.locator('[data-qa-scene]:visible').all()){
    const {from,to}=await scene.evaluate(geometry);
    await travel(page,from);
    const states=await scene.evaluate(probe,{y:to,duration:900,reset:true});
    const {late,distinct,visible}=changes(states);
    if(late.length)issues.push('Short phone · text keeps changing above the viewport: '+late.join(', '));
    else if(distinct>1 && !visible)issues.push('Short phone · all scene changes occur outside the viewport.');
  }
  return issues;
}

// Pausing a gesture must not leave the incoming action painted but unusable.
// No clicks. Record only clear, fully visible targets, never disabled controls.
function blockedActions(scene) {
  const blocked=[];
  for(const el of scene.querySelectorAll('a[href],button,summary,[role=button]')){
    if(el.matches(':disabled,[aria-disabled=true]') || !el.checkVisibility({visibilityProperty:true}))continue;
    const r=el.getBoundingClientRect();
    if(r.width<20 || r.height<20 || r.top<0 || r.left<0 || r.right>innerWidth || r.bottom>innerHeight)continue;
    let alpha=1;
    for(let n=el;n;n=n.parentElement)alpha*=Number(getComputedStyle(n).opacity);
    if(alpha<.92)continue;
    const label=(el.getAttribute('aria-label') || el.innerText || el.localName).trim().replace(/\s+/g,' ').slice(0,55);
    if(el.closest('[inert]'))blocked.push(label+' (inert)');
    else if(!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))blocked.push(label+' (covered)');
  }
  return blocked;
}

// Let finite transitions and rAF damping finish before comparing entry and
// return. Never await loops, scroll timelines or long running animations.
async function settle(target){
  await target.evaluate(async el=>{
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const pending=el.getAnimations({subtree:true}).filter(a=>{
      if(a.timeline!==document.timeline || a.playState!=='running') return false;
      const timing=a.effect?.getComputedTiming();
      return timing && Number.isFinite(timing.endTime) && timing.endTime<=1200;
    });
    if(pending.length){
      const remaining=Math.max(0,...pending.map(a=>{
        const timing=a.effect?.getComputedTiming();
        return Math.max(0,(timing?.endTime??0)-(timing?.localTime??0));
      }));
      await Promise.race([
        Promise.allSettled(pending.map(a=>a.finished)),
        new Promise(resolve=>setTimeout(resolve,Math.min(1200,Math.ceil(remaining)+60)))
      ]);
    }
    await frame();
    await frame();
  });
}

async function travel(page,y) {
  await page.evaluate(async top=>{
    scrollTo({top,behavior:'instant'});
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    await frame();
    await frame();
  },y);
}

// Capture actual painted frames. The offline player needs no codec installation,
// server, external assets or connection to the site under test.
async function record(page, path, play) {
  const client=await page.context().newCDPSession(page);
  const frames=[];
  client.on('Page.screencastFrame',({data,metadata,sessionId})=>{
    client.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
    if (frames.length<180) frames.push({t:Math.round(metadata.timestamp*1000),data});
  });
  try {
    await client.send('Page.startScreencast',{format:'jpeg',quality:76,maxWidth:960,maxHeight:850,everyNthFrame:2});
    await play();
    await client.send('Page.stopScreencast');
  } finally { await client.detach(); }
  if (frames.length<2) return 0;
  const origin=frames[0].t;
  for (const f of frames) f.t-=origin;
  writeFileSync(path,`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Scroll playback</title>
<style>body{background:#121314;color:white;font:16px system-ui;margin:0}img{display:block;width:100%;height:calc(100dvh - 70px);object-fit:contain}
div{display:flex;gap:16px;align-items:center;padding:10px 20px}button{font:inherit;min-height:44px;width:92px}input{flex:1;min-width:0}</style>
<img alt="Recorded forward and reverse scroll"><div><button>Play</button><input type="range" aria-label="Recorded frame" min="0" value="0"></div>
<script>
const frames=${JSON.stringify(frames)}, image=document.querySelector('img'), slider=document.querySelector('input'), button=document.querySelector('button');
slider.max=frames.length-1;
let timer;
function show(i){slider.value=i;image.src='data:image/jpeg;base64,'+frames[i].data}
function pause(){clearTimeout(timer);timer=null;button.textContent='Play'}
function play(i){show(i);if(i===frames.length-1)return pause();button.textContent='Pause';timer=setTimeout(()=>play(i+1),Math.max(1,frames[i+1].t-frames[i].t))}
slider.oninput=()=>{pause();show(+slider.value)};
button.onclick=()=>timer?pause():play(+slider.value===frames.length-1?0:+slider.value);
show(0);
</script></html>`);
  return frames.length;
}

// Read rendered pixels on the offline contact sheet, including masks, shadows
// and text. A tall, quiet band can be intentional. Compare it to both ends.
function quietBands() {
  const canvas=document.createElement('canvas');
  canvas.width=96;
  canvas.height=200;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  return [...document.images].map(image=>{
    ctx.drawImage(image,0,0,96,200);
    const pixels=ctx.getImageData(0,0,96,200).data;
    let run=0, longest=0;
    for(let row=0; row<pixels.length; row+=96*4){
      let quiet=true;
      for(let x=row+4; x<row+96*4; x+=4){
        if(Math.abs(pixels[x]-pixels[row])>16 || Math.abs(pixels[x+1]-pixels[row+1])>16 ||
           Math.abs(pixels[x+2]-pixels[row+2])>16){quiet=false; break}
      }
      run=quiet ? run+1 : 0;
      longest=Math.max(longest,run);
    }
    return Math.round(100*longest/canvas.height);
  });
}

export async function captureScenes(page, dir, prefix, { reduced=false, required=false }={}) {
  const issues=[], notes=[], files=[], tracks=[];
  const root=page.locator('[data-qa-scene]:visible');
  const explicit=await root.count();
  const targets=await page.locator('[data-qa-scene]').count() ? root : page.locator('[data-sc-stage]:visible, [data-sc-pan]:visible');
  const count=await targets.count();
  const multi=await page.locator('html[data-qa-scroll="multi"]').count();
  if(required && !explicit) issues.push('Missing visible [data-qa-scene] for the signature sequence.');
  else if (!count && multi && !reduced) issues.push('Declared multi-stage motion needs a visible scene track.');
  if(!count) return {tracks,files,issues,notes,explicit};
  const {width,height}=page.viewportSize();
  const phone=!reduced && width<=500 && height>width && await page.evaluate(()=>navigator.maxTouchPoints>0);
  const labels=phone ? ['entry','early','turn','middle','reveal','late','exit'] : phases;
  for(let i=0;i<count;i++){
    const target=targets.nth(i);
    const key=prefix+'-scene-'+(i+1)+(reduced?'-reduced':'');
    const range=await target.evaluate(geometry);
    const {from,to}=range;
    const track={key,...range,frames:[]};
    tracks.push(track);
    await travel(page,from);
    await page.waitForTimeout(180);
    if(!reduced)await settle(target);
    const first=await target.evaluate(probe,{reset:true});
    const states=[first];
    if (!reduced) {
      await page.waitForTimeout(120);
      track.stationary=first.total===(await target.evaluate(probe)).total;
    }
    const blocked=new Map();
    const shot=async n=>{
      const file=key+'-'+labels[n]+'.png';
      await page.screenshot({path:join(dir,file),scale:'css'});
      files.push(file);
      const y=await page.evaluate(()=>Math.round(scrollY));
      track.frames.push({file,width,label:labels[n],y});
      for(const label of await target.evaluate(blockedActions))if(!blocked.has(label))blocked.set(label,y);
    };
    if (reduced) {
      for(let n=0;n<4;n++){
        await travel(page,Math.round(from+(to-from)*n/3));
        await shot(n);
      }
    } else {
      const preview=key+'.html';
      track.samples=await record(page,join(dir,preview),async()=>{
        const checkpoints=new Map();
        await shot(0);
        for(let n=1;n<=12;n++){
          states.push(...await target.evaluate(probe,{y:Math.round(from+(to-from)*n/12),duration:100}));
          if(required && (n===4 || n===8)) {
            await settle(target);
            const sample=await target.evaluate(probe);
            states.push(sample);
            checkpoints.set(n,sample);
          }
          if(n===12) {
            await page.waitForTimeout(260);
            states.push(await target.evaluate(probe));
          }
          if(n%(phone ? 2 : 4)===0) await shot(track.frames.length);
        }
        const forward=changes(states);
        track.forward=forward.distinct;
        const ys=forward.positions;
        if(ys.length){
          const midpoint=(ys[0]+ys.at(-1))/2;
          const y=ys.reduce((best,n)=>Math.abs(n-midpoint)<Math.abs(best-midpoint)?n:best);
          track.active={from:ys[0],to:ys.at(-1),y};
        }
        track.visibleForward=forward.visible;
        if(forward.late.length)notes.push(key+' · Text changes above the viewport: '+forward.late.join(', '));
        const back=[states.at(-1)];
        track.mismatches=[];
        for(const n of [8,4,0]){
          const f=n/12;
          back.push(...await target.evaluate(probe,{y:Math.round(from+(to-from)*f),duration:220}));
          if(!f){await page.waitForTimeout(300);await settle(target);}
          else if(required) await settle(target);
          const sample=await target.evaluate(probe);
          back.push(sample);
          const prior=checkpoints.get(n);
          if(prior && prior.total!==sample.total) track.mismatches.push(sample.y);
        }
        const reverse=changes(back);
        track.reverse=reverse.distinct;
        track.visibleReverse=reverse.visible;
        track.restored=first.total===back.at(-1).total;
      });
      if(track.samples) {
        files.push(preview);
        track.preview=preview;
      } else notes.push(key+' · Motion preview unavailable. Inspect the captured frames and live playback.');
      // A section can be much taller than its actual transformation.
      // Capture the active middle separately, outside the timed replay.
      if(track.active){
        await travel(page,track.active.y);
        track.active.file=key+'-active.png';
        await page.screenshot({path:join(dir,track.active.file),scale:'css'});
        files.push(track.active.file);
        for(const label of await target.evaluate(blockedActions))if(!blocked.has(label))blocked.set(label,track.active.y);
        await travel(page,from);
      }
      const unverified=range.canvas || range.pan;
      if (required && track.mismatches.length)
        issues.push(key+' · Forward and reverse states differ at scroll offsets '+track.mismatches.join(', '));
      if (!track.stationary) issues.push(key+' · Motion continues at rest. Scroll coupling unverified.');
      if(to<=from || track.forward<2 || track.reverse<2){
        (unverified ? notes : issues).push(key+' · '+(unverified?'Manual review pending: check declared canvas/media renderer or native touch alternative manually.':
          'No scene-local rendered change in both directions. Check the travel range and reversal.'));
      } else if(!track.visibleForward || !track.visibleReverse){
        (unverified ? notes : issues).push(key+' · '+(unverified?'Manual review pending: DOM changes occurred outside the viewport; check declared canvas/media renderer or native touch alternative manually.':
          'Motion outside the viewport cannot count as a visible scroll sequence.'));
      } else if(!track.restored) (required ? issues : notes).push(key+' · Entry differed after reversal. Check for stale state or unfinished settling.');
    }
    if(blocked.size){
      track.blocked=Object.fromEntries(blocked);
      notes.push(key+' · Check visible controls at paused scroll positions: '+
        [...blocked].slice(0,3).map(([label,y])=>label+' at '+y+'px').join(', ')+'. Verify the incoming result is usable.');
    }
    const contact=key+'.png';
    const bands=await sheet(page.context().browser(),dir,contact,track.frames,labels.length,
      Math.min(.7,(phone ? 210 : 380)/width),false,phone ? quietBands : undefined);
    if(bands) {
      track.quietBandPercent=bands;
      // Surface a sustained new gap, never penalise a sparse composition.
      const edges=Math.max(bands[0],bands.at(-1));
      const peak=Math.max(40,edges+20), shoulder=Math.max(30,edges+10);
      const n=bands.findIndex((gap,i)=>gap>=peak && (bands[i-1]>=shoulder || bands[i+1]>=shoulder));
      if(n!==-1){
        const frame=track.frames[n];
        notes.push(key+' · A quiet band grows to '+bands[n]+'% of the phone height near '+frame.y+
          'px scroll. Open '+contact+'. Check when the next detail arrives and whether a shorter move would help.');
      }
    }
    track.contact=contact;
    files.push(contact);
  }
  await travel(page,0);
  return {tracks,files,issues,notes,explicit};
}

// Identical framing for studies and live reduced-motion comparisons.
export async function captureLater(page, dir, prefix, focus=page.locator('[data-study-focus]:visible').first()) {
  const result={};
  if(await focus.count()){
    await focus.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForTimeout(200);
    result.focus=prefix+'-focus.png';
    result.y=await page.evaluate(()=>Math.round(scrollY));
    await page.screenshot({path:join(dir,result.focus),scale:'css'});
  }
  await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
  await page.waitForTimeout(160);
  result.end=prefix+'-end.png';
  await page.screenshot({path:join(dir,result.end),scale:'css'});
  await travel(page,0);
  return result;
}
