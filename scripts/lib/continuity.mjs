// Review the original study even after a later render reshuffles the numbers.
// Only traverse earlier runs of this same board, never paths named by a manifest.
import {existsSync,lstatSync,readFileSync,readdirSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';

function readJson(path){
  const info=lstatSync(path);
  if(!info.isFile() || info.size>8_000_000)return;
  return JSON.parse(readFileSync(path,'utf8'));
}

function manifest(folder,allowed=['directions']){
  try{
    const run=readJson(join(folder,'redlines.json'));
    if(!run || !allowed.includes(run.pass) || run.errors?.length)return;
    if(run.pass==='directions' && !run.studies)return;
    if(allowed.length===1 && (!run.critiqueKey || typeof run.critiqueKey!=='object'))return;
    return run;
  }catch{ /* Partial and old runs cannot provide a reliable source. */ }
}

function original(folder,run){
  if(run.pass!=='directions' || !run.studies)return;
  const parent=dirname(folder);
  let oldest;
  for(const entry of readdirSync(parent,{withFileTypes:true})){
    if(!entry.isDirectory() || !/^directions-[\w-]+$/.test(entry.name) || entry.name===basename(folder))continue;
    const dir=join(parent,entry.name), other=manifest(dir);
    if(other && other.source===run.source && other.timestamp<run.timestamp &&
       (!oldest || other.timestamp<oldest.run.timestamp))oldest={dir,run:other};
  }
  return oldest;
}

const face=role=>role?.renderedFamily || role?.family;
const title=(run,key)=>run.studies?.[key]?.interface?.roles?.title;

export function compareStudies(folder,run){
  const prior=original(folder,run);
  if(!prior)return;
  const notes=[];
  for(const view of ['m','d']){
    const keys=['a','b','c'].map(k=>k+'-'+view);
    const before=keys.map(k=>title(prior.run,k)), now=keys.map(k=>title(run,k));
    for(const [what,get] of [['grounds',r=>r?.background],['display faces',face]]){
      const count=rows=>new Set(rows.map(get).filter(Boolean)).size;
      if(count(before)>1 && now.every(get) && count(now)===1)
        notes.push((view==='m'?'Phone':'Desktop')+' · Distinct '+what+
          ' have collapsed into one since the first vote. Check shared CSS before comparing rivals. See '+prior.dir);
    }
  }
  return {first:basename(prior.dir),notes};
}

export function selection(from){
  const dir=resolve(from);
  const number=basename(dir), group=dirname(dir);
  if(!/^0[123]$/.test(number) || basename(group)!=='critique')return;
  const folder=dirname(group), run=manifest(folder,['directions','heroes','sketchboard']);
  if(!run)return;
  let key=run.critiqueKey && typeof run.critiqueKey==='object' && !Array.isArray(run.critiqueKey) ? run.critiqueKey : null;
  const keyPath=join(group,'key.json');
  if(existsSync(keyPath)){
    try{
      const extra=readJson(keyPath);
      if(!extra || typeof extra!=='object' || Array.isArray(extra))return;
      if(key && extra[number] && key[number] && extra[number]!==key[number])return;
      key={...extra,...(key||{})};
    }catch{
      return;
    }
  }
  const id=key?.[number];
  if(!['a','b','c'].includes(id))return;
  const prior=original(folder,run);
  const label=Object.keys(prior?.run.critiqueKey || {}).find(k=>/^0[123]$/.test(k) && prior.run.critiqueKey[k]===id);
  const initial=label && join(prior.dir,'critique',label);
  return {id,run,initial,first:label ? prior.run : run};
}

export function checkType(earlier,current){
  const notes=[];
  const then=earlier?.roles, now=current?.roles;
  if(!then?.title || !now?.title)return notes;
  const a=then.title,b=now.title;
  if(face(a) && face(b) && face(a)!==face(b))notes.push('Display face changed from '+face(a)+' to '+face(b)+'. Compare the name, numbers and control before accepting it.');
  if(a.size && b.size && (b.size/a.size<.72 || b.size/a.size>1.4))notes.push('Headline scale changed materially. Inspect the relationship to the subject.');
  if(then.action && now.action && then.action.fill!==now.action.fill)notes.push('The primary action changed from '+(then.action.fill?'solid to unfilled.':'unfilled to solid.'));
  return notes;
}

// Measured on the offline sheet, never on a live site. This is coverage,
// including artwork and photographs, not a palette score or a saturation goal.
export function coverage(){
  const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
  c.width=100; c.height=100;
  return [...document.images].map(image=>{
    ctx.drawImage(image,0,0,100,100);
    const data=ctx.getImageData(0,0,100,100).data;
    let pale=0,colour=0;
    for(let i=0;i<data.length;i+=4){
      const hi=Math.max(data[i],data[i+1],data[i+2]),lo=Math.min(data[i],data[i+1],data[i+2]);
      if(lo>222 && hi-lo<22)pale++;
      if(hi-lo>=44)colour++;
    }
    return {pale:Math.round(pale/100),colour:Math.round(colour/100)};
  });
}
