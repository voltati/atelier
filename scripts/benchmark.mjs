#!/usr/bin/env node
// Trusted local prototype folders. Serve only blind/, never the answer key.
import { randomInt } from 'node:crypto';
import { lstatSync, mkdtempSync, renameSync, rmSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { skillVersion } from './lib/version.mjs';

export const cases=['caydi','service','software','framework','local','event','museum','catalogue','service2','software2'];
// The two device votes describe a single priority, the hero. A weak phone
// opening needs a repair even if the desktop wins. Never average these votes.
export const firstLook=['desktop','phone','feeling','artwork','originality'];
const legacy=['desktop','phone','second','motion','visit','final'];
export const axes=[...firstLook,'second','motion','visit','final'];
const load=path=>JSON.parse(readFileSync(path,'utf8'));
const save=(path,json)=>writeFileSync(path,JSON.stringify(json,null,2)+'\n',{flag:'wx'});

export function prepare(root,baseline='2.0.1'){
  const blind=join(root,'blind');
  const key={baseline,candidate:skillVersion,axes,assignments:{}};
  for(const name of cases) for(const version of ['old','new']){
    const entry=join(root,version,name,'site','index.html');
    if(!existsSync(entry)) throw Error('Missing prototype '+entry);
  }
  const answer=join(root,'key.json');
  if (existsSync(answer) || existsSync(blind)) throw Error('Existing key or blind tree. Use a fresh run.');
  const stage=mkdtempSync(join(root,'.prepare-'));
  const pending=join(stage,'blind');
  try {
  mkdirSync(pending);
  for(const name of cases){
    const candidate=randomInt(2)?'A':'B';
    key.assignments[name]=candidate;
    for(const side of ['A','B']){
      const src=join(root,candidate===side?'new':'old',name,'site');
      cpSync(src,join(pending,name,side),{recursive:true,filter:f=>{
        const stat=lstatSync(f);
        if(stat.isSymbolicLink()) throw Error('Symlink in prototype '+f);
        const entry=basename(f);
        if(f!==src && (entry.startsWith('.') || entry.startsWith('_'))) return false;
        if(stat.isDirectory()) return f===src || !['node_modules','captures','boards'].includes(entry);
        if(!/\.(?:html?|css|m?js|webmanifest|woff2?|ttf|otf|svg|png|jpe?g|avif|gif|webp|ico|mp[34]|webm|wav|json)$/i.test(entry) ||
           /^(?:package(?:-lock)?|tsconfig|redlines|palette|triage|impeccable)\.json$/i.test(entry)) return false;
        if(/\.(?:html?|css|m?js|json|svg|webmanifest)$/i.test(entry) && /\b(?:atelier[- ]?v?\d+\.\d+|baseline revision|candidate revision)\b/i.test(readFileSync(f,'utf8')))
          throw Error('Revision hint in '+f);
        return true;
      }});
    }
  }
  save(join(pending,'ballot.json'),Object.fromEntries(cases.map(name=>[name,Object.fromEntries(axes.map(axis=>[axis,null]))])));
  save(answer,key);
  try { renameSync(pending,blind); }
  catch(error) { rmSync(answer); throw error; }
  } finally { rmSync(stage,{recursive:true,force:true}); }
}

export function score(key,votes){
  const results={};
  const extended=!!key.axes || cases.some(name=>['feeling','artwork','originality'].some(axis=>
    Object.hasOwn(votes[name]??{},axis)));
  const firstLookLosses=[];
  for(const axis of extended ? axes : legacy){
    const counts={wins:0,losses:0,ties:0};
    for(const name of cases){
      const choice=votes[name]?.[axis], candidate=key.assignments[name];
      if(!['A','B'].includes(candidate) || !['A','B','tie'].includes(choice))
        throw Error('Incomplete or invalid vote for '+name+' / '+axis);
      if (firstLook.includes(axis) && choice!=='tie' && choice!==candidate)
        firstLookLosses.push({case:name,axis});
      counts[choice==='tie'?'ties':choice===candidate?'wins':'losses']++;
    }
    const decisive=counts.wins+counts.losses;
    results[axis]={...counts,decisive,share:decisive?counts.wins/decisive:null};
  }
  const preferenceThreshold=['desktop','phone'].every(k=>results[k].wins>=results[k].losses)
    && ['second','visit'].every(k=>results[k].decisive>0 && results[k].wins>=2*results[k].losses);
  const regressions=Object.keys(results).filter(k=>results[k].losses>results[k].wins);
  const reviewRequired=!extended || firstLookLosses.length>0 || regressions.length>0 ||
    !results.motion.decisive || !results.final.decisive;
  return {baseline:key.baseline,candidate:key.candidate,results,preferenceThreshold,regressions,
    firstLookComplete:extended,firstLookLosses,reviewRequired};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,dir,ballot]=process.argv.slice(2);
  if(!dir || !['prepare','score'].includes(mode)) throw Error('benchmark.mjs prepare ROOT [BASELINE] | score ROOT [BALLOT]');
  const root=resolve(dir);
  if(mode==='prepare') prepare(root,ballot);
  else console.log(JSON.stringify(score(load(join(root,'key.json')), load(ballot||join(root,'blind','ballot.json'))),null,2));
}
