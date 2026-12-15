import {PNG} from 'pngjs';
import {protect,safeControl} from './safe-action.mjs';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { lostLabel } from './interface-details.mjs';

// Never scroll the result into view for the screenshot. Test what the visitor actually sees.
export async function exercise(page, dir, input, warnings = [], {preview=false}={}) {
  await protect(page);
  const roots = page.locator(preview?'[data-qa-flow]':'[data-qa-flow],[data-artifact]')
    .filter({has:page.locator('button:visible,summary:visible,[role=tab]:visible,[data-qa-action]:visible')});
  const count = await roots.count();
  if (!count) throw Error(input+': no visible flow');
  const results = [];
  for (let i=0;i<count;i++) results.push(await exerciseOne(page,dir,input,warnings,roots.nth(i),i));
  return results.length===1 ? results[0] : results;
}
async function exerciseOne(page,dir,input,warnings,root,index) {
  const prefix = (index ? 'flow-'+(index+1)+'-' : '') + (input === 'mouse' ? '' : input + '-');
  const target = root.locator('[data-artifact-target],[data-qa-result]').first();
  const controls = root.locator('button:visible, summary:visible, [role=tab]:visible, [data-qa-action]:visible');
  const selected = '.is-active, [aria-selected=true], [aria-pressed=true]';
  const explicit = root.locator('[data-qa-action]:visible');
  const action = await explicit.count() ? explicit.first() :
    controls.and(page.locator(':not(:is(' + selected + '))')).first();
  const reset = root.locator('[data-qa-reset]');
  const initial = await controls.evaluateAll((els, sel) => els.findIndex(e => e.matches(sel)), selected);
  const back = await reset.count() ? reset.first() : initial >= 0 ? controls.nth(initial) : action;
  if (!await action.count() || !await target.count()) throw Error(input + ': missing action or designated result');
  await action.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
  await page.waitForTimeout(400);
  const box = () => target.evaluate(el => {
    let opacity = 1;
    for (let p = el; p; p = p.parentElement) opacity *= Number(getComputedStyle(p).opacity);
    const r = el.getBoundingClientRect();
    const x = Math.ceil(Math.max(0, r.left)), y = Math.ceil(Math.max(0, r.top));
    const width = Math.floor(Math.min(innerWidth, r.right)) - x;
    const height = Math.floor(Math.min(innerHeight, r.bottom)) - y;
    if (opacity < .1 || width < 16 || height < 12 || width*height < r.width*r.height*.25) return null;
    if (!el.checkVisibility({opacityProperty:true,visibilityProperty:true})) return null;
    if (getComputedStyle(el).pointerEvents==='none') return {x,y,width,height};
    for (const i of [.25,.5,.75]) for (const j of [.25,.5,.75])
      if (!el.contains(document.elementFromPoint(x+i*width,y+j*height))) return null;
    return { x,y,width,height };
  });
  const chosen = await safeControl(action);
  const restore = await safeControl(back);
  const activate = async ctrl => {
    if (input === 'mobile') await ctrl.tap({timeout:2500});
    else if (input === 'keyboard') {
      const focused = () => ctrl.evaluate(el => document.activeElement === el);
      for (let i=0;i<80 && !await focused();i++) {
        const roving = await ctrl.evaluate(el => el.matches('[role=tab]') &&
          el.closest('[role=tablist]')?.contains(document.activeElement));
        await page.keyboard.press(roving ? 'ArrowRight' : 'Tab');
      }
      if (!await focused()) throw Error('Control unreachable by keyboard');
      await page.keyboard.press(await ctrl.evaluate(el=>el.matches('button'))?'Space':'Enter');
    } else await ctrl.click({timeout:2500});
  };
  const frames = {};
  const frame = async name => {
    await page.screenshot({path:join(dir,prefix+'artifact-'+name+'.png')});
    frames[name] = Date.now();
    if (name==='before' || name==='after' || name==='return') {
      const label=await chosen.evaluate(lostLabel);
      if (label) warnings.push(prefix+'artifact-'+name+'.png · “'+label+'” has the same text and background colour. Check the control in this state.');
    }
  };
  const pixels = async clip => PNG.sync.read(await page.screenshot({clip, scale:'css', caret:'hide'}));
  function matches(a,b) {
    if (a.width!==b.width || a.height!==b.height) return false;
    let changed=0;
    for(let i=0;i<a.data.length;i+=4)
      if(Math.abs(a.data[i]-b.data[i])+Math.abs(a.data[i+1]-b.data[i+1])+Math.abs(a.data[i+2]-b.data[i+2])>45) changed++;
    return changed<Math.max(4,a.width*a.height*.0001);
  }
  const state=()=>target.evaluate(el=>{
    if (el.hasAttribute('data-qa-state')) return el.dataset.qaState;
    const clone=el.cloneNode(true);
    clone.querySelectorAll('time,[role=timer],[data-qa-ignore]').forEach(n=>n.remove());
    return JSON.stringify([clone.textContent.trim(),el.value,el.currentSrc,el.ariaExpanded,el.hidden,
      ...[...clone.querySelectorAll('img,source')].map(n=>n.getAttribute('src'))]);
  });
  // Focus can itself select an item in the bundled photo stage.
  // Capture the resting result before the first keyboard interaction.
  const region = await action.boundingBox({timeout:500}).catch(()=>null);
  const viewport = page.viewportSize();
  const before = await box();
  const initialState=await state();
  const original = before && await pixels(before);
  await frame('before');
  await activate(chosen);
  await frame('start');
  await page.waitForTimeout(110);
  await frame('mid');
  await page.waitForTimeout(450);
  const after = await box();
  if (!after || (original && (initialState===await state() || matches(original,await pixels(after))))) throw Error(input + ': result hidden, obstructed or unchanged');
  const settled=await chosen.boundingBox().catch(()=>null);
  if(region && settled) {
    const shift=Math.round(Math.hypot(region.x-settled.x,region.y-settled.y));
    if(shift>8) warnings.push(input+' · The action moved '+shift+'px after selection. Try repeating it without moving the pointer.');
  }
  await frame('after');
  await activate(await safeControl(restore));
  await page.waitForTimeout(560);
  const returned = await box();
  if (original ? !returned || initialState!==await state() || !matches(original,await pixels(returned)) : returned || await target.isVisible())
    throw Error(input + ': result did not return to initial state');
  await frame('return');
  try {
    await controlStrip(page,dir,input,prefix,region,viewport);
  } catch (error) {
    warnings.push('Control close-up unavailable for '+input+': '+error.message);
  }
  return frames;
}

// Compare the same physical patch of the screen through a choice. Reuse
// the five real input frames so making this proof never clicks a second time.
async function controlStrip(page,dir,input,prefix,rect,viewport) {
  if (!rect || !viewport) return;
  const w=Math.min(viewport.width,Math.max(260,Math.min(420,Math.ceil(rect.width+56))));
  const h=Math.min(viewport.height,Math.max(126,Math.min(206,Math.ceil(rect.height+48))));
  const x=Math.max(0,Math.min(viewport.width-w,Math.round(rect.x+(rect.width-w)/2)));
  const y=Math.max(0,Math.min(viewport.height-h,Math.round(rect.y+(rect.height-h)/2)));
  const names=['before','start','mid','after','return'];
  const images=names.map(name=>{
    const file=prefix+'artifact-'+name+'.png';
    return {name,src:'data:image/png;base64,'+readFileSync(join(dir,file)).toString('base64')};
  });
  const proof=await page.context().browser().newPage({
    viewport:{width:5*(w+8)+8,height:h+46},deviceScaleFactor:1
  });
  try {
    await proof.evaluate(async ({images,viewport,w,h,x,y,input})=>{
      document.body.style.cssText='display:flex;gap:8px;margin:8px;background:#ededed;color:#171717;font:14px sans-serif';
      await Promise.all(images.map(async ({name,src})=>{
        const column=document.createElement('div'), label=document.createElement('div');
        label.style.height='30px';
        label.textContent=input+' / '+name;
        const crop=document.createElement('div'), image=new Image();
        crop.style.cssText='overflow:hidden;position:relative;width:'+w+'px;height:'+h+'px';
        image.style.cssText='position:absolute;left:-'+x+'px;top:-'+y+'px;width:'+viewport.width+'px';
        image.src=src;
        crop.append(image);
        column.append(label,crop);
        document.body.append(column);
        await image.decode();
      }));
    },{images,viewport,w,h,x,y,input});
    const file=prefix.replace(/(keyboard|mobile)-$/,'')+'control-'+input+'.png';
    await proof.screenshot({path:join(dir,file)});
    return file;
  } finally { await proof.close(); }
}
