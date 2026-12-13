// Compare a second set of inks on *exactly* the same drawing. These are
// workshop proofs. They never enter the concept vote or qualify a build.
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {sheet} from './sequence.mjs';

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
  if (sha256===base.sha256) note(file+': no visible colour change. Check the rules and the current viewport.');
  const pair=[{file:'concept-'+name+(key.endsWith('-m')?'-mobile':'')+'.png',label:'Original',width},
    {file:sample,label:'Alternate',width}];
  await sheet(browser,dir,file,[...pair,...pair.map(item=>({...item,mono:true,label:item.label+' · greyscale'}))],
    2,Math.min(.62,545/width));
  redlines.colourStudies??={};
  redlines.colourStudies[key]={file,sample,width,height,sha256,changedLayout,identical:sha256===base.sha256};
  console.log('Compare the colour and greyscale rows -> '+join(dir,file));
}
