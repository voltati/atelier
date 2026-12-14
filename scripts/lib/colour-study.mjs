// Compare a second set of inks on *exactly* the same drawing. These are
// workshop proofs. They never enter the concept vote or qualify a build.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {sheet} from './sequence.mjs';

// The action can be the only place where colour earns its keep. Use the
// same two existing reading views, without invoking any visitor action.
export async function laterColour({browser,page,dir,key,focus,study,note}){
  const name=key.split('-')[0];
  const alt=page.locator('style[data-palette="'+name+'"]');
  const rows=[], changed=[];
  try {
    await alt.evaluateAll(styles=>styles.forEach(style=>style.media='all'));
    await page.evaluate(()=>document.fonts.ready);
    for(const phase of ['focus','end']){
      if(phase==='focus')await focus.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      else await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      await page.waitForTimeout(200);
      const base=key+'-'+phase+'.png', sample=key+'-'+phase+'-alternate.png';
      const bytes=await page.screenshot({path:join(dir,sample)});
      if(!bytes.equals(readFileSync(join(dir,base))))changed.push(phase);
      rows.push({file:base,width:study.width,label:'Original · '+phase},{file:sample,width:study.width,label:'Alternate · '+phase});
    }
  } finally {
    await alt.evaluateAll(styles=>styles.forEach(style=>style.media='not all'));
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  }
  study.later='colour-'+key+'-later.png';
  study.laterChanges=changed;
  await sheet(browser,dir,study.later,rows,2,Math.min(.7,570/study.width));
  if(!changed.length)note(study.later+' · Alternate colours do not reach the focus or ending. Check continuity.');
}

export async function colourStudy({browser,page,root,name,key,dir,redlines,note,waitAssets}) {
  const alt=page.locator('style[data-palette="'+name+'"]');
  if (!await alt.count()) return;
  if (!await alt.evaluateAll(styles=>styles.every(s=>s.media.trim().toLowerCase()==='not all'))) {
    note(key+': use media="not all" on each alternate data-palette style. Recheck the original colours.');
    return;
  }
  const {width,height}=page.viewportSize();
  const file='colour-'+key+'.png', sample=key+'-alternate.png';
  const base=redlines.artboards['concept-'+name+(key.endsWith('-m')?'-mobile':'')];
  const geometry=()=>root.evaluate(el=>{
    const rects=node=>Array.from(node.getClientRects(),r=>[r.x,r.y,r.width,r.height]);
    const boxes=[rects(el),...Array.from(el.querySelectorAll('*'),rects)];
    // Include line boxes. A fixed outer size can disguise reflow.
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    const range=document.createRange();
    for(let n; (n=walker.nextNode());) if (n.textContent.trim()) {
      range.selectNodeContents(n);
      boxes.push(rects(range));
    }
    return JSON.stringify([innerWidth,innerHeight,scrollX,scrollY,boxes]);
  });
  const freeze=await page.addStyleTag({content:'*,*::after,*::before{transition:none!important;animation-play-state:paused!important}'});
  let bytes, changedLayout;
  try {
    const original=await geometry();
    await alt.evaluateAll(styles=>styles.forEach(style=>{style.media='all'}));
    await waitAssets(page);
    changedLayout=(await geometry())!==original;
    bytes=await page.screenshot({path:join(dir,sample)});
  } finally {
    await alt.evaluateAll(styles=>styles.forEach(style=>{style.media='not all'}));
    await freeze.evaluate(el=>el.remove());
    await waitAssets(page);
  }
  const sha256=createHash('sha256').update(bytes).digest('hex');
  if (changedLayout) note(file+': layout moved. Hold line breaks, crop and geometry fixed before judging colour.');
  if (sha256===base.sha256) note(file+': no visible colour change in the opening. Check the rules and the current viewport.');
  const pair=[{file:'concept-'+name+(key.endsWith('-m')?'-mobile':'')+'.png',label:'Original',width},
    {file:sample,label:'Alternate',width}];
  await sheet(browser,dir,file,[...pair,...pair.map(item=>({...item,mono:true,label:item.label+' · greyscale'}))],
    2,Math.min(.62,545/width));
  redlines.colourStudies??={};
  redlines.colourStudies[key]={file,sample,width,height,sha256,changedLayout,identical:sha256===base.sha256};
  console.log('Compare the colour and greyscale rows -> '+join(dir,file));
}
