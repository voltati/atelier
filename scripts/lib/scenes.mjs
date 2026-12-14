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
    pinned, height:Math.round(box.height), canvas:!!el.querySelector('canvas,video'),
    pan:el.hasAttribute('data-sc-pan') && !matchMedia('(hover:hover) and (pointer:fine)').matches
  };
}

// A scroll offset, a moving header elsewhere and an unused progress variable
// must not count. Keep checking while the browser is moving, including reverse.
async function probe(root, {y,duration=0}={}) {
  const relevant=[root,...root.querySelectorAll('*')].filter(el=>!el.closest('[data-fixed-chrome]'));
  function signature() {
    // Hash only rendered properties. Document position and an unused --p
    // change on every scroll even on completely static pages.
    let hash, total=2166136261;
    const nodes=[];
    function add(s) {
      const row=[s.transform,s.translate,s.scale,s.rotate,s.opacity,s.clipPath,s.backgroundColor,
        s.backgroundPosition,s.backgroundSize,s.color,s.filter,s.maskImage,s.objectPosition,s.visibility,s.display,
        s.strokeDashoffset,s.fill,s.d,s.offsetDistance,s.fontVariationSettings,s.width,s.height,
        s.left,s.top,s.content].join('|');
      for (let i=0;i<row.length;i++) hash=Math.imul(hash^row.charCodeAt(i),16777619);
    }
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
      const visible=rect.bottom>0 && rect.top<innerHeight && rect.right>0 && rect.left<innerWidth;
      nodes.push([hash,visible,rect.bottom<=0 && !el.currentSrc && text ? text.trim().slice(0,42) : '']);
    }
    return {total,nodes,y:Math.round(scrollY)};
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
    const prev=states[i-1].nodes;
    states[i].nodes.forEach((node,j)=>{
      if(!node || !prev[j] || node[0]===prev[j][0])return;
      if(node[1] || prev[j][1]){
        visible++;
        positions.add(states[i].y);
      }
      if(node[2])late.add(node[2]);
    });
  }
  return {distinct:new Set(states.map(s=>s.total)).size,visible,late:[...late],positions:[...positions]};
}

export async function shortPhoneTiming(page) {
  const issues=[];
  for(const scene of await page.locator('[data-qa-scene]:visible').all()){
    const {from,to}=await scene.evaluate(geometry);
    await travel(page,from);
    const states=await scene.evaluate(probe,{y:to,duration:900});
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

// Let short button and layout transitions finish before comparing entry and
// return. Never await loops, scroll timelines or long running animations.
async function settle(target){
  await target.evaluate(async el=>{
    const pending=el.getAnimations({subtree:true}).filter(a=>
      a.timeline===document.timeline && a.playState==='running' &&
      a.effect?.getComputedTiming().endTime<1200);
    if(pending.length)await Promise.race([
      Promise.allSettled(pending.map(a=>a.finished)),
      new Promise(resolve=>setTimeout(resolve,420))
    ]);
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
    const first=await target.evaluate(probe);
    const states=[first];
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
        await shot(0);
        for(let n=1;n<=12;n++){
          states.push(...await target.evaluate(probe,{y:Math.round(from+(to-from)*n/12),duration:100}));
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
        for(const f of [.68,.34,0]){
          back.push(...await target.evaluate(probe,{y:Math.round(from+(to-from)*f),duration:220}));
          if(!f){await page.waitForTimeout(300);await settle(target);}
          back.push(await target.evaluate(probe));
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
      if(to<=from || track.forward<2 || track.reverse<2){
        (unverified ? notes : issues).push(key+' · '+(unverified?'Check canvas, media or native touch alternative manually.':
          'No scene-local rendered change in both directions. Check the travel range and reversal.'));
      } else if(!track.visibleForward || !track.visibleReverse){
        (unverified ? notes : issues).push(key+' · Motion outside the viewport cannot count as a visible scroll sequence.');
      } else if(!track.restored) notes.push(key+' · Entry differed after reversal. Check for stale state or unfinished settling.');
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
