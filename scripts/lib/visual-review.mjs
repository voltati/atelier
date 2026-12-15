import { existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { selection, coverage, checkType } from './continuity.mjs';
import { sheet } from './sequence.mjs';

// The maker can review an earlier pair against a live capture. Keep earlier
// work out of the evidence directory that goes to an independent reviewer.
export async function compareOpening(browser, from, runDir, warnings=[], metrics={}) {
  const accepted=[
    {phone:'phone',desktop:'desktop',short:'short',laptop:'laptop'},
    {phone:'mhero',desktop:'dhero',short:'phone-short',laptop:'laptop'},
    {phone:'spec-mobile',desktop:'spec-hero'}
  ];
  const live=accepted[1];
  for (const [view,code] of [['phone','m'],['desktop','d']]) {
    for(const phase of ['reduced','focus','end','scene-1-entry','scene-1-turn','scene-1-middle','scene-1-active','scene-1-reveal','scene-1-exit']) {
      const key=view+'-'+phase;
      accepted[0][key]=key;
      live[key]=code+'-'+phase;
    }
  }
  const sizes={phone:[390,844],desktop:[1440,900],short:[320,568],laptop:[1280,720]};
  const resolvedFrom=resolve(from);
  const earlier=accepted.find(row=>['phone','desktop'].every(k=>existsSync(join(resolvedFrom,row[k]+'.png'))));
  if (!earlier) throw Error('Use a numbered critique folder, a spec run or a prior QA evidence folder.');
  const out=join(runDir,'opening-review');
  const isCritique=/(?:^|[/\\])critique[/\\]\d+[/\\]?$/.test(from) || /(?:^|[/\\])critique[/\\]\d+$/.test(resolvedFrom);
  const picked=selection(resolvedFrom);
  if (isCritique && !picked) throw Error('Missing or invalid critique key');
  const manifest=join(resolvedFrom,earlier===live?'manifest.json':'redlines.json');
  if (earlier===accepted[2]) {
    if (!existsSync(manifest)) throw Error('Missing redlines.json for spec-board reference');
    let run;
    try { run=JSON.parse(readFileSync(manifest,'utf8')); }
    catch { throw Error('Invalid or failed reference run'); }
    if (run.pass!=='spec-board' || run.errors?.length)
      throw Error('Invalid or failed reference run');
  } else if (earlier===live && existsSync(manifest)) {
    let run;
    try { run=JSON.parse(readFileSync(manifest,'utf8')); }
    catch { throw Error('Invalid or failed reference run'); }
    if (run.passed!==true) throw Error('Invalid or failed reference run');
  } else if(!picked) warnings.push('Legacy image-only reference. Provenance unverified.');
  if(picked && !picked.run.openingMode)warnings.push('Legacy study openings may use reduced motion. Check the motion setting before judging changes.');
  if(picked?.initial)warnings.push('A later study was selected. Compare the first version of '+picked.id+' beside the reference and live page in opening-review/. Verify the same premise survived.');
  const pairs=[];
  metrics.visualChanges={};
  for (const [view,name] of Object.entries(earlier)) {
    const a=join(resolvedFrom,name+'.png'), b=join(runDir,'evidence',live[view]+'.png');
    if (!existsSync(a) && !['phone','desktop'].includes(view)) {
      if (existsSync(b) && /-(focus|end|scene-1-reveal)$/.test(view))
        warnings.push('Missing reference '+view+'. Compare the selected later study manually and check the separate motion prototype.');
      continue;
    }
    if(!existsSync(b) && view.includes('-')) {
      warnings.push('Missing live '+view+' for the chosen journey. Check the markers and compare manually.');
      continue;
    }
    const [width,height]=sizes[view.split('-')[0]];
    const original=picked?.initial && join(picked.initial,name+'.png');
    const first=original && existsSync(original) ? original : null;
    for (const path of [first,a,b].filter(Boolean)) {
      const info=lstatSync(path);
      if (!info.isFile() || info.size>32*1024*1024) throw Error('Expected a local PNG for '+view);
      const data=readFileSync(path);
      if (data.length<24 || data.readUInt32BE(0)!==0x89504e47 ||
          ![1,2].some(d=>data.readUInt32BE(16)===d*width && data.readUInt32BE(20)===d*height))
        throw Error('Expected '+width+'×'+height+' at 1× or 2× for '+view);
    }
    pairs.push({view,width,first,a,b});
  }
  mkdirSync(out);
  for (const {view,width,first,a,b} of pairs) {
    const rows=[first,a,b].map((file,i)=>file && {file:relative(out,file),width,label:['Initial study','Reference','Live'][i]}).filter(Boolean);
    const screens=await sheet(browser,out,view+'.png',rows,rows.length,1,false,coverage);
    metrics.visualChanges[view]=Object.fromEntries(rows.map((row,i)=>[row.label,screens[i]]));
    const base=screens[0],live=screens.at(-1);
    if(live.pale-base.pale>=25 || base.colour-live.colour>=25)
      warnings.push(view+' · Large colour shift. Coloured area '+base.colour+'% → '+live.colour+'%, near-white '+base.pale+'% → '+live.pale+'%. Check the original field and scale before accepting the change.');
    if(picked && ['phone','desktop'].includes(view)){
      const code=view==='phone'?'m':'d';
      const original=picked.first.studies?.[picked.id+'-'+code]?.interface;
      for(const note of checkType(original,metrics.interfaces?.[code]))warnings.push(view+' · '+note);
    }
  }
  return pairs.map(p=>p.view+'.png');
}
