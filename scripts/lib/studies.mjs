// A responsive study compares real page lengths and a chosen point of tension.
// Use simple HTML at natural height. The CSS determines what happens on phone.
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { interfaceProof, openingInterface } from './interface-proof.mjs';
import { interfaceDetails } from './interface-details.mjs';
import { colourStudy, laterColour } from './colour-study.mjs';
import { firstScreen } from './first-screen.mjs';
import { assertViewport } from './evidence.mjs';
import { captureScenes, captureLater } from './scenes.mjs';
import { overview, pairedSheet, sheet } from './sequence.mjs';

export function validateStudies(names,directions,heroes) {
  if (!names.length || names.length > 3 || new Set(names).size !== names.length ||
      names.some(name => !/^[a-z][a-z0-9-]{0,20}$/.test(name)))
    throw Error('Use one to three unique data-sequence names with a lowercase initial and up to 21 lowercase letters, digits or hyphens.');

  if (directions && (names.length!==3 || names.join()!=='a,b,c'))
    throw Error('directions.html needs three sibling studies in order: data-sequence="a", "b", "c".');
  if (heroes && !['a,b','a,b,c'].includes(names.join()))
    throw Error('heroes.html needs data-sequence="a", "b", "c" for directions or "a", "b" for a challenge.');
}

export async function renderStudies({browser,open,waitAssets,separate=false,names,outDir,redlines,directions,heroes,extractBoardMetrics}) {
  validateStudies(names,directions,heroes);
  const compact=[], pages=[], details=[], fonts=new Set(), seen=new Map(), seenFocus=new Map();
  if (directions) redlines.studies={};
  if (heroes) redlines.compact={};
  redlines.reviewNotes=[];
  const note=message=>{ redlines.reviewNotes.push(message); console.warn('Inspect: '+message); };
  const sha=file=>createHash('sha256').update(readFileSync(join(outDir,file))).digest('hex');
  for (const name of names) for (const mobile of [true,false]) {
    const key=name+(mobile?'-m':'-d'), device=mobile?'Phone':'Desktop';
    const challenge=redlines.challenge;
    if (challenge && name===challenge.variant && challenge.view!==device.toLowerCase()) {
      // Preserve the actual winner, including its compact view. A single-format
      // challenger does not have to fake a change on the opposite screen.
      const suffix=mobile?'-mobile':'', code=mobile?'-m':'-d';
      const keep=(record,file)=>{
        const png=join(outDir,file);
        copyFileSync(record.png,png);
        return {...record,png,inheritedFrom:challenge.base};
      };
      redlines.artboards['concept-'+name+suffix]=keep(redlines.artboards['concept-'+challenge.base+suffix],
        'concept-'+name+suffix+'.png');
      const file=key+'-short.png';
      const held=redlines.compact[key]=keep(redlines.compact[challenge.base+code],file);
      compact.push({file,width:held.width,label:name+' / retained from '+challenge.base});
      continue;
    }
    const isolate=async p=>{
      if(!separate) await p.evaluate(id=>{
        for (const el of document.querySelectorAll('[data-sequence]')) {
          if (el.dataset.sequence!==id) el.style.setProperty('display','none','important');
        }
      },name);
      await p.evaluate(()=>dispatchEvent(new Event('resize')));
      await waitAssets(p);
    };
    const p=await open(mobile,key);
    let moving;
    try {
      await isolate(p);
      const {width,height}=p.viewportSize();
      await assertViewport(p,[width,height],key);
      if (!separate && !await p.evaluate(()=>{
        const els=[...document.querySelectorAll('[data-sequence]')];
        return els.every(el=>el.parentElement===els[0].parentElement);
      })) throw Error('All data-sequence articles must be siblings.');
      if (await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))
        throw Error(key+': horizontal overflow in page study');
      for (const font of await p.evaluate(()=>[...document.fonts].filter(f=>f.status==='loaded')
        .map(f=>f.family+' ('+f.weight+')'))) fonts.add(font);
      const locate=tab=>tab.locator(separate?'body':'[data-sequence="'+name+'"]');
      const root=locate(p);
      const focus=root.locator('[data-study-focus]:visible');
      if (!heroes && await focus.count()!==1)
        throw Error(key+': mark one visible decision below the opening with data-study-focus');
      if(directions){
        moving=await open(mobile,key,true);
        await isolate(moving);
        await assertViewport(moving,[width,height],key+' motion');
      }
      const screen=moving || p;
      const subject=locate(screen);
      if (directions || heroes) {
        await screen.evaluate(()=>scrollTo({top:0,left:0,behavior:'instant'}));
        const opening='concept-'+name+(mobile?'-mobile':'');
        const png=join(outDir,opening+'.png');
        const audit=await subject.evaluate(firstScreen,{board:true});
        for (const issue of audit.issues) redlines.errors.push(opening+': '+issue);
        for (const warning of audit.warnings) note(opening+': '+warning);
        const metrics=await extractBoardMetrics(subject);
        metrics.details=await screen.evaluate(interfaceDetails).catch(()=>null);
        await screen.screenshot({path:png});
        const hash=sha(opening+'.png');
        if (seen.has(hash)) redlines.errors.push(opening+': identical rendering to '+seen.get(hash));
        seen.set(hash,opening);
        redlines.artboards[opening]={...metrics,width,height,png,sha256:hash,firstScreen:audit};
        console.log('Rendered '+opening+' '+width+'x'+height+' -> '+png);
      }
      if (directions || heroes) {
        if (directions || name==='a') {
          try { await typeStudy(browser,screen,key,outDir,redlines); }
          catch (error) { note(key+' · Compare the lettering manually. '+error.message); }
        }
        await colourStudy({browser,page:screen,root:subject,name,key,dir:outDir,redlines,note,waitAssets});
      }
      if (heroes) {
        // A live resize reveals an accidental cut at the first fold.
        // Keep these early optical prompts separate from the final viewport tests.
        const small=mobile ? {width:320,height:568} : {width:1280,height:720};
        const file=key+'-short.png';
        await p.setViewportSize(small);
        await waitAssets(p);
        await p.evaluate(()=>scrollTo({top:0,left:0,behavior:'instant'}));
        const audit=await root.evaluate(firstScreen,{board:true});
        await p.screenshot({path:join(outDir,file)});
        redlines.compact[key]={...small,png:join(outDir,file),sha256:sha(file),firstScreen:audit};
        compact.push({file,width:small.width,label:name+' / '+small.width+' × '+small.height});
        for (const msg of [...audit.issues,...audit.warnings]) note(file+': '+msg);
        continue;
      }
      const reducedOpening=key+'-reduced.png';
      if(directions)await p.screenshot({path:join(outDir,reducedOpening)});
      const file=key+'.png', detail=key+'-focus.png', label=name+' / '+device;
      const size=await overview(p,join(outDir,file));
      const {y,end}=await captureLater(p,outDir,key,focus);
      pages.push({label,file,...size});
      details.push({label,file:detail,width});
      const markerY=await focus.evaluate(el=>Math.round(el.getBoundingClientRect().top+scrollY));
      const maxScroll=Math.max(0,size.height-height);
      if (directions && (markerY<height*.75 || (maxScroll>=height*.25 ? y<height*.25 : maxScroll>0 && y===0)))
        redlines.errors.push(key+': study focus must be below the opening');
      else if (!directions && !heroes && maxScroll>=height*.25 && markerY<height*.45 && y===0)
        redlines.errors.push(key+': study focus must be below the opening');
      const focusHash=sha(detail);
      if (seenFocus.has(focusHash)) note(key+' and '+seenFocus.get(focusHash)+
        ' show exactly the same focus frame. Check where the choices differ.');
      seenFocus.set(focusHash,key);
      const record={...size,viewport:{width,height},png:join(outDir,file),sha256:sha(file),
        focus:{y,markerY,png:join(outDir,detail),sha256:focusHash}};
      record.end={png:join(outDir,end),sha256:sha(end)};
      if (directions) {
        record.reducedOpening=reducedOpening;
        try {
          const opening=await openingInterface(screen,outDir,key,subject);
          record.interface=await interfaceProof(p,outDir,key,root,opening);
          const title=redlines.artboards['concept-'+name+(mobile?'-mobile':'')].details?.headings?.find(h=>h.primary);
          if(title)title.renderedFamily=opening.roles.title?.renderedFamily;
        }
        catch(error) { note(key+' · Inspect the interface manually. '+error.message); }
      }
      const markers='[data-qa-scene],[data-sc-stage],[data-sc-pan]';
      if (await root.locator(markers).count() || (moving && await subject.locator(markers).count())) {
        record.reducedScenes=await captureScenes(p,outDir,key,{reduced:true});
        const motion=moving || await open(mobile,key,true);
        try {
          if(!moving)await isolate(motion);
          record.scenes=await captureScenes(motion,outDir,key);
          for (const msg of [...record.scenes.issues,...record.scenes.notes]) note(key+' · '+msg);
          if(record.reducedScenes.tracks.length!==record.scenes.tracks.length)
            note(key+' · Inspect the reduced alternative. Scene counts differ.');
        } finally { if(!moving)await motion.close(); }
      }
      const palette=redlines.colourStudies?.[key];
      if(directions && palette)await laterColour({browser,page:p,dir:outDir,key,focus,study:palette,note});
      if (directions && mobile) {
        await screen.setViewportSize({width:320,height:568});
        await waitAssets(screen);
        await screen.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
        record.short=key+'-short.png';
        await screen.screenshot({path:join(outDir,record.short)});
        const audit=await subject.evaluate(firstScreen,{board:true});
        for(const msg of [...audit.issues,...audit.warnings])note(record.short+' · '+msg);
      }
      if (directions) redlines.studies[key]=record;
      else redlines.artboards[key]=record;
      console.log('Rendered '+key+' '+width+'x'+size.height+' -> '+join(outDir,file));
    } finally { await moving?.close(); await p.close(); }
  }
  redlines.loadedFonts=[...fonts];
  if (redlines.errors.length) return;
  if (heroes) {
    await sheet(browser,outDir,'short-comparison.png',compact,2,.61);
    redlines.shortComparison=join(outDir,'short-comparison.png');
    return;
  }
  const more=await pairedSheet(browser,outDir,pages);
  if (more) redlines.continuations=join(outDir,more);
  await sheet(browser,outDir,'focus-pairs.png',details,2,.56);
  redlines.pageComparison=join(outDir,'page-pair.png');
  if (!directions) redlines.comparison=redlines.pageComparison;
  redlines.focusComparison=join(outDir,'focus-pairs.png');
}

// Isolate common styling choices after the vote. Temporary screenshot styles
// leave the approved composition, the blind pairs and the source untouched.
async function typeStudy(browser,page,key,dir,redlines) {
  const opening='concept-'+key.split('-')[0]+(key.endsWith('-m')?'-mobile':'');
  const base=redlines.artboards[opening];
  const title=base.details?.headings.find(h=>h.primary);
  if (!title?.kicker && !title?.italic) return;
  const selectors=await page.evaluate(title=>{
    const el=[...document.querySelectorAll('h1,[data-headline]')].find(h=>
      h.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
      (h.innerText||h.textContent||'').trim().replace(/\s+/g,' ').slice(0,72)===title);
    if (!el) return null;
    const path=node=>{
      const steps=[];
      for(;node?.parentElement;node=node.parentElement)
        steps.unshift(':nth-child('+([...node.parentElement.children].indexOf(node)+1)+')');
      return ':root > '+steps.join(' > ');
    };
    return {heading:path(el),prior:el.previousElementSibling && path(el.previousElementSibling)};
  },title.title);
  if (!selectors) throw Error('Heading changed after capture');
  const rows=[{file:opening+'.png',label:'Original',width:base.width}];
  const hide=title.kicker && selectors.prior ? selectors.prior+'{transition:none!important;opacity:0!important}' : '';
  const roman=title.italic ? selectors.heading+','+selectors.heading+' *{transition:none!important;font-style:normal!important}' : '';
  const variants=[['label','Label hidden',hide],['upright','Upright',roman],
    ['both','Label hidden + upright',hide && roman && hide+roman]];
  for(const [suffix,label,style] of variants) {
    if (!style) continue;
    const file=key+'-'+suffix+'.png';
    await page.screenshot({path:join(dir,file),style});
    rows.push({file,label,width:base.width});
  }
  if (rows.length<2) return;
  const file='type-'+key+'.png';
  await sheet(browser,dir,file,rows,2,Math.min(.8,700/base.width));
  redlines.typeStudies??={};
  redlines.typeStudies[key]={file,frames:rows.map(r=>r.file)};
  console.log('After the picture vote, compare lettering -> '+join(dir,file));
}
