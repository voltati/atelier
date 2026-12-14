import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { lostLabel } from './interface-details.mjs';

// Never scroll the result into view for the screenshot. Test what the visitor actually sees.
export async function exercise(page, dir, input, warnings = [], {preview=false}={}) {
  const prefix = input === 'mouse' ? '' : input + '-';
  const root = page.locator(preview?'[data-qa-flow]':'[data-artifact], [data-qa-flow]').first();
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
    for (const i of [.25,.5,.75]) for (const j of [.25,.5,.75])
      if (!el.contains(document.elementFromPoint(x+i*width,y+j*height))) return null;
    return { x,y,width,height };
  });
  const activate = async ctrl => {
    if(preview && await ctrl.evaluate(el=>!!el.closest('a[href],form') && !el.matches('button[type="button"]')))
      throw Error('Preview flow must use a reversible local control outside navigation and submission.');

    if (input === 'mobile') await ctrl.tap({timeout:2500});
    else if (input === 'keyboard') {
      await ctrl.focus({timeout:2500});
      await page.keyboard.press('Enter');
    } else await ctrl.click({timeout:2500});
  };
  const frames = {};
  const frame = async name => {
    await page.screenshot({path:join(dir,prefix+'artifact-'+name+'.png')});
    frames[name] = Date.now();
    if (name==='before' || name==='after' || name==='return') {
      const label=await action.evaluateAll(lostLabel);
      if (label) warnings.push(prefix+'artifact-'+name+'.png · “'+label+'” has the same text and background colour. Check the control in this state.');
    }
  };
  const pixels = clip => page.screenshot({clip, scale:'css', caret:'hide'});
  // Focus can itself select an item in the bundled photo stage.
  // Capture the resting result before the first keyboard interaction.
  const region = await action.boundingBox({timeout:500}).catch(()=>null);
  const viewport = page.viewportSize();
  const before = await box();
  const original = before && await pixels(before);
  await frame('before');
  await activate(action);
  await frame('start');
  await page.waitForTimeout(110);
  await frame('mid');
  await page.waitForTimeout(450);
  const after = await box();
  if (!after || (original && original.equals(await pixels(after)))) throw Error(input + ': result hidden, obstructed or unchanged');
  const settled=await action.boundingBox({timeout:500}).catch(()=>null);
  if(region && settled) {
    const shift=Math.round(Math.hypot(region.x-settled.x,region.y-settled.y));
    if(shift>8) warnings.push(input+' · The action moved '+shift+'px after selection. Try repeating it without moving the pointer.');
  }
  await frame('after');
  await activate(back);
  await page.waitForTimeout(560);
  const returned = await box();
  if (original ? !returned || !original.equals(await pixels(returned)) : returned || await target.isVisible())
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
    const file='control-'+input+'.png';
    await proof.screenshot({path:join(dir,file)});
    return file;
  } finally { await proof.close(); }
}
