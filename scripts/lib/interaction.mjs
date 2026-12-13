import { join } from 'node:path';
import { lostLabel } from './interface-details.mjs';

// Never scroll the result into view for the screenshot. Test what the visitor actually sees.
export async function exercise(page, dir, input, warnings = []) {
  const prefix = input === 'mouse' ? '' : input + '-';
  const root = page.locator('[data-artifact], [data-qa-flow]').first();
  const target = root.locator('[data-artifact-target]').first();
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
  await frame('after');
  await activate(back);
  await page.waitForTimeout(560);
  const returned = await box();
  if (original ? !returned || !original.equals(await pixels(returned)) : returned || await target.isVisible())
    throw Error(input + ': result did not return to initial state');
  await frame('return');
  return frames;
}
