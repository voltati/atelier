#!/usr/bin/env node
// Trusted local prototype folders. Serve only blind/, never the answer key.
import { randomInt } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { skillVersion } from './lib/version.mjs';

export const cases=['caydi','service','software','framework','local','event','museum','catalogue','service2','software2'];
export const axes=['desktop','phone','second','motion','visit','final'];
const load=path=>JSON.parse(readFileSync(path,'utf8'));
const save=(path,json)=>writeFileSync(path,JSON.stringify(json,null,2)+'\n',{flag:'wx'});

export function prepare(root,baseline='1.3.2'){
  const blind=join(root,'blind');
  const key={baseline,candidate:skillVersion,assignments:{}};
  for(const name of cases) for(const version of ['old','new']){
    const entry=join(root,version,name,'site','index.html');
    if(!existsSync(entry)) throw Error('Missing prototype '+entry);
  }
  mkdirSync(blind);
  for(const name of cases){
    const candidate=randomInt(2)?'A':'B';
    key.assignments[name]=candidate;
    for(const side of ['A','B']){
      const src=join(root,candidate===side?'new':'old',name,'site');
      cpSync(src,join(blind,name,side),{recursive:true,filter:f=>!/(?:^|[/\\])(?:_work|\.git|\.qa|node_modules)$/.test(f)});
    }
  }
  save(join(root,'key.json'),key);
  save(join(blind,'ballot.json'),Object.fromEntries(cases.map(name=>[name,Object.fromEntries(axes.map(axis=>[axis,null]))])));
}

export function score(key,votes){
  const results={};
  for(const axis of axes){
    const counts={wins:0,losses:0,ties:0};
    for(const name of cases){
      const choice=votes[name]?.[axis], candidate=key.assignments[name];
      if(!['A','B'].includes(candidate) || !['A','B','tie'].includes(choice))
        throw Error('Incomplete or invalid vote for '+name+' / '+axis);
      counts[choice==='tie'?'ties':choice===candidate?'wins':'losses']++;
    }
    const decisive=counts.wins+counts.losses;
    results[axis]={...counts,decisive,share:decisive?counts.wins/decisive:null};
  }
  const preferenceThreshold=['desktop','phone'].every(k=>results[k].wins>=results[k].losses)
    && ['second','visit'].every(k=>results[k].decisive>0 && results[k].wins>=2*results[k].losses);
  const regressions=axes.filter(k=>results[k].losses>results[k].wins);
  const reviewRequired=regressions.length>0 || !results.motion.decisive || !results.final.decisive;
  return {baseline:key.baseline,candidate:key.candidate,results,preferenceThreshold,regressions,reviewRequired};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,dir,ballot]=process.argv.slice(2);
  if(!dir || !['prepare','score'].includes(mode)) throw Error('benchmark.mjs prepare ROOT [BASELINE] | score ROOT [BALLOT]');
  const root=resolve(dir);
  if(mode==='prepare') prepare(root,ballot);
  else console.log(JSON.stringify(score(load(join(root,'key.json')), load(ballot||join(root,'blind','ballot.json'))),null,2));
}
