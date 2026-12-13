import { existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { sheet } from './sequence.mjs';

// The maker can review an earlier pair against a live capture. Keep earlier
// work out of the evidence directory that goes to an independent reviewer.
export async function compareOpening(browser, from, runDir) {
  const accepted=[
    {phone:'phone',desktop:'desktop',short:'short',laptop:'laptop'},
    {phone:'mhero',desktop:'dhero',short:'phone-short',laptop:'laptop'},
    {phone:'spec-mobile',desktop:'spec-hero'}
  ];
  const live=accepted[1];
  const sizes={phone:[390,844],desktop:[1440,900],short:[320,568],laptop:[1280,720]};
  const earlier=accepted.find(row=>['phone','desktop'].every(k=>existsSync(join(from,row[k]+'.png'))));
  if (!earlier) throw Error('Use a numbered critique folder, a spec run or a prior QA evidence folder.');
  const out=join(runDir,'opening-review');
  const pairs=[];
  for (const [view,name] of Object.entries(earlier)) {
    const a=join(from,name+'.png'), b=join(runDir,'evidence',live[view]+'.png');
    if (!existsSync(a) && ['short','laptop'].includes(view)) continue;
    const [width,height]=sizes[view];
    for (const path of [a,b]) {
      const info=lstatSync(path);
      if (!info.isFile() || info.size>32*1024*1024) throw Error('Expected a local PNG for '+view);
      const data=readFileSync(path);
      if (data.length<24 || data.readUInt32BE(0)!==0x89504e47 ||
          ![1,2].some(d=>data.readUInt32BE(16)===d*width && data.readUInt32BE(20)===d*height))
        throw Error('Expected '+width+'×'+height+' at 1× or 2× for '+view);
    }
    pairs.push({view,width,a,b});
  }
  mkdirSync(out);
  for (const {view,width,a,b} of pairs) {
    const rows=[a,b].map((file,i)=>({file:relative(out,file),width,label:i?'Live':'Reference'}));
    await sheet(browser,out,view+'.png',rows,2,1);
  }
  return pairs.map(p=>p.view+'.png');
}
