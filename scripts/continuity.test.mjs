import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {launch} from './lib/pw.mjs';
import {compareStudies,selection} from './lib/continuity.mjs';
import {compareOpening} from './lib/visual-review.mjs';
import {captureScenes} from './lib/scenes.mjs';

function workspace(t){
  const dir=mkdtempSync(join(tmpdir(),'atelier test '));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('standalone directions isolate global CSS, compare like motion settings and retain the original shuffled winner',async t=>{
  const dir=workspace(t), pages=join(dir,'_work','directions');
  mkdirSync(pages,{recursive:true});
  for(const [id,colour] of Object.entries({a:'purple',b:'teal',c:'maroon'})){
    writeFileSync(join(pages,id+'.html'),`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Independent page</title>
    <style>body{margin:0}header{display:flow-root;height:100svh;background:${colour};color:white}
    #choose{padding:18px}section{height:100svh}footer{background:gold;height:240px}
    @media(prefers-reduced-motion:reduce){header{background:white;color:black}}</style>
    ${id==='c'?'<style data-palette="c" media="not all">footer{background:violet}</style>':''}
    <header><h1>Page ${id}</h1><p>A title</p><button id="choose" data-hero-cta>Explore</button></header>
    <section data-study-focus><h2>Visit ${id}</h2><details><summary>Test</summary>Read</details></section><footer><h2>End ${id}</h2><a href="#choose">Return</a></footer>`);
  }
  const out=execFileSync(process.execPath,[join(import.meta.dirname,'render-board.mjs'),pages],{encoding:'utf8',stdio:'pipe'});
  const src=out.match(/Redlines written -> (.+)/)[1], first=dirname(src);
  const study=JSON.parse(readFileSync(src));
  assert.equal(study.format,'documents');
  assert.match(study.interfaceNotes.join(),/decision and ending/);
  assert.ok(existsSync(join(first,'c.html.txt')));
  assert.equal(study.openingMode,'no-preference');
  assert.equal(new Set(['a','b','c'].map(k=>study.studies[k+'-m'].interface.roles.title.background)).size,3);
  assert.equal(study.colourStudies['c-m'].identical,true);
  assert.deepEqual(study.colourStudies['c-m'].laterChanges,['end']);
  assert.ok(existsSync(join(first,'colour-c-d-later.png')));
  const number=Object.keys(study.critiqueKey).find(n=>study.critiqueKey[n]==='c');
  const proof=join(first,'critique',number);
  assert.ok(existsSync(join(proof,'short.png')));
  assert.ok(!readFileSync(join(proof,'phone.png')).equals(readFileSync(join(proof,'phone-reduced.png'))));
  const later=join(dirname(first),'directions-rerender');
  const label=number==='01'?'03':'01', rev=join(later,'critique',label);
  mkdirSync(rev,{recursive:true});
  const run=structuredClone(study);
  run.timestamp=new Date(Date.parse(study.timestamp)+1000).toISOString();
  run.critiqueKey[number]=study.critiqueKey[label];
  run.critiqueKey[label]='c';
  for(const s of Object.values(run.studies))s.interface.roles.title.background='rgb(255, 255, 255)';
  writeFileSync(join(later,'redlines.json'),JSON.stringify(run));
  assert.equal(selection(rev).initial,proof);
  assert.ok(compareStudies(later,run).notes.some(n=>n.includes('grounds')));
  assert.equal(compareStudies(later,{...run,source:'unrelated'}),undefined);
  const evidence=join(dir,'evidence');
  mkdirSync(evidence);
  for(const [view,live] of [['phone','mhero'],['desktop','dhero']]){
    copyFileSync(join(proof,view+'-reduced.png'),join(rev,view+'.png'));
    copyFileSync(join(rev,view+'.png'),join(evidence,live+'.png'));
  }
  const browser=await launch(),notes=[],metrics={};
  try{
    await compareOpening(browser,rev,dir,notes,metrics);
    assert.ok(metrics.visualChanges.phone['Initial study'].colour>80);
    assert.ok(metrics.visualChanges.phone.Live.pale>80);
    assert.match(notes.join(),/Large colour shift/);
  }finally{await browser.close();}
});

test('motion review spots inert and covered actions and leaves disabled or unpainted actions alone',async t=>{
  const dir=workspace(t),browser=await launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    await page.setContent(`<style>body{margin:0}section{height:1688px}article{position:sticky;top:0;height:844px}
    button{display:block;width:160px;height:48px}aside{position:absolute;top:48px;width:160px;height:48px}</style>
    <section data-qa-scene><article><button>Choose</button><button>Obscured</button><aside></aside>
    <button disabled>Disabled</button><button style="opacity:0" inert>Hidden</button><b>Print</b></article></section>
    <script>onscroll=()=>{document.querySelector('button').inert=scrollY>250&&scrollY<550;
    document.querySelector('b').style.fontSize=15+scrollY/100+'px'}</script>`);
    const s=await captureScenes(page,dir,'m',{required:true});
    const {blocked}=s.tracks[0];
    assert.deepEqual(Object.keys(blocked).sort(),['Choose (inert)','Obscured (covered)']);
    assert.ok(blocked['Choose (inert)']>250 && blocked['Choose (inert)']<550);
    assert.match(s.notes.join(),/visible controls/);
  }finally{await browser.close();}
});
