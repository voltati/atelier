import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { studies } from './studies.mjs';
import { proof } from './proof.mjs';
import { shortlist } from './shortlist.mjs';
import { launch } from './lib/pw.mjs';

function example(t) {
  const root = mkdtempSync(join(tmpdir(),'atelier-studies-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const sources = ['alpine','tundra','fjord'].map((name,i) => {
    const dir = join(root,name);
    mkdirSync(dir);
    writeFileSync(join(dir,'private.txt'),'unpublished');
    writeFileSync(join(dir,'index.html'),`<!doctype html><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <style>*{box-sizing:border-box}body{margin:0}section,footer{padding:36px;height:100vh}
      button{padding:20px}section{background:rgb(${40*i+80},230,240)}</style>
      <section data-qa-flow>
        <h1>Outward</h1>
        <button data-hero-cta data-qa-action>Turn</button><h2 data-qa-result>Start</h2>
      </section><footer><h2>Untouched</h2></footer>
      <script src="/effect.js"></script>`);
    writeFileSync(join(dir,'effect.js'),`document.querySelector("button").onclick=()=>{
      document.querySelector("[data-qa-result]").textContent="Return ${i}";
      document.querySelector("footer h2").textContent="Changed ${i}";
    }`);
    return dir;
  });
  return {root, sources, out:join(root,'review')};
}

const list = dir => readdirSync(dir).sort();
const keyOf = dir => JSON.parse(readFileSync(join(dir,'key.json')));
const pixels = path => PNG.sync.read(readFileSync(path)).data;

test('three studies keep the opening vote separate, align decisions and preserve a chosen letter across edits',async t=>{
  const {sources,out}=example(t);
  const browser=await launch();
  t.after(()=>browser.close());
  // One study can only be sampled, and must not be labelled an after-choice.
  const unmarked=join(sources[1],'index.html');
  writeFileSync(unmarked,readFileSync(unmarked,'utf8').replace('data-qa-action',''));
  const {dir,blind,report}=await studies(sources,out,{browser,visits:true});
  const key=keyOf(dir);
  assert.deepEqual(Object.values(key).sort(),[...sources].sort());
  assert.equal(statSync(join(dir,'key.json')).mode & 0o077,0);
  const guidance = readFileSync(join(blind,'READ-ME.md'),'utf8');
  assert.match(guidance, /hold the vote[\s\S]*fresh anonymous comparison[\s\S]*Otherwise, pick/);
  assert.deepEqual(list(blind),['A','B','C','READ-ME.md','glance.png']);
  assert.deepEqual(list(join(dir,'later')),['A','B','C','READ-ME.md','visits.png']);
  assert.deepEqual(report.errors,[]);
  assert.equal(report.visualReview,'pending');
  assert.equal(report.openingsOnly,false);
  for (const [label,source] of Object.entries(key)) {
    const i=sources.indexOf(source);
    assert.deepEqual(list(source),['effect.js','index.html','private.txt']);
    const initial=join(blind,label);
    assert.deepEqual(list(initial),['desktop.png','phone.png','short.png']);
    for (const device of ['short','phone','desktop']) {
      const {frames}=report.views[label][device];
      assert.equal(pixels(join(initial,device+'.png'))[0],40*i+80);
      assert.deepEqual(frames.open.headings,['Outward','Start']);
      if (device==='short') {assert.deepEqual(Object.keys(frames),['open']);continue}
      const selected=i!==1;
      assert.equal(Boolean(frames.choice),selected);
      assert.deepEqual(frames.end.headings,[selected?'Changed '+i:'Untouched']);
      if (selected) assert.deepEqual(frames.choice.headings,['Outward','Return '+i]);
      else assert.equal(frames.focus.label,'Later view');
      for (const [stage,f] of Object.entries(frames)) {
        if (stage!=='open') assert.ok(statSync(join(dir,'later',label,f.file)).size>500);
      }
    }
  }
  const chosen=join(blind,'A');
  const css=join(key.A,'fix.css');
  writeFileSync(css,'@media(max-width:500px){section{background:lime}}');
  const {dir:edit}=await proof(key.A,{browser,out,openings:true,trial:css,against:chosen});
  const original=JSON.parse(readFileSync(join(edit,'proof.json')));
  assert.deepEqual(original.preservation.matches,{phone:true,desktop:true,short:true});
  assert.ok(pixels(join(edit,'rival','desktop.png')).equals(pixels(join(chosen,'desktop.png'))));
  assert.ok(!pixels(join(edit,'rival','short.png')).equals(pixels(join(chosen,'short.png'))));
  const check=await shortlist([chosen,join(blind,'C'),join(edit,'rival')],out,{browser});
  assert.doesNotMatch(readFileSync(join(check.blind,'READ-ME.md'),'utf8'), /hold the vote/);
  assert.deepEqual(new Set(Object.values(keyOf(check.dir))),new Set([chosen,join(blind,'C'),join(edit,'rival')]));
});

test('the default only captures openings and never activates the marked control',async t=>{
  const {out,sources}=example(t);
  for (const source of sources) writeFileSync(join(source,'effect.js'),
    'document.querySelector("button").onclick=()=>{throw Error("activation was not requested")}');
  const {dir,report}=await studies(sources.slice(0,2),out);
  assert.deepEqual(report.errors,[]);
  assert.equal(report.openingsOnly,true);
  assert.ok(!list(dir).includes('later'));
  assert.ok(report.comparison.some(n=>n.includes('Same visible geometry')));
  for (const study of Object.values(report.views))
    for (const view of Object.values(study)) assert.deepEqual(Object.keys(view.frames),['open']);
});

test('a repaired pair gets a fresh CLI review without overwriting the first frames',async t=>{
  const {sources,out}=example(t);
  const pair=sources.slice(0,2);
  const render=async()=>{
    const script=fileURLToPath(new URL('./studies.mjs',import.meta.url));
    const {stdout}=await promisify(execFile)(process.execPath,[script,...pair,'--out',out]);
    assert.match(stdout,/First impression · /);
    assert.match(stdout,/repair the study and rerun/i);
    const dir=stdout.match(/^Study set · (.+)$/m)[1];
    const blind=join(dir,'blind');
    const guidance=readFileSync(join(blind,'READ-ME.md'),'utf8');
    assert.match(guidance,/hold the vote[\s\S]*letter, screen and missing detail[\s\S]*fresh anonymous comparison/);
    const key=keyOf(dir);
    assert.deepEqual(Object.values(key).sort(),[...pair].sort());
    // Each run shuffles independently. The same letter can legitimately recur.
    const letter=Object.keys(key).find(label=>key[label]===pair[0]);
    return {dir,frame:join(blind,letter,'short.png')};
  };
  const first=await render();
  const original=readFileSync(first.frame);
  const source=join(pair[0],'index.html');
  const repair='@media(max-width:350px){section{background:lime}}';
  writeFileSync(source,readFileSync(source,'utf8').replace('</style>',repair+'</style>'));
  const repaired=await render();
  assert.notEqual(first.dir,repaired.dir);
  assert.deepEqual(readFileSync(first.frame),original);
  assert.equal(pixels(first.frame)[0],80);
  assert.equal(pixels(repaired.frame)[0],0);
});

test('invalid roots, linked output and a failed browser never leave a partial vote',async t=>{
  const {sources,root,out}=example(t);
  await assert.rejects(studies([sources[0]],out),/Usage/);
  await assert.rejects(studies([...sources,sources[0]],out),/Usage/);
  await assert.rejects(studies(sources),/Usage/);
  await assert.rejects(studies([sources[1],sources[1]],out),/different opening/);
  symlinkSync(sources[0],join(root,'alias'));
  await assert.rejects(studies([join(root,'alias'),sources[0]],out),/different opening/);
  await assert.rejects(studies(sources,join(root,'alias','new')),/linked studies/);
  assert.deepEqual(list(sources[0]),['effect.js','index.html','private.txt']);
  const browser={newContext:async()=>{throw Error('capture aborted')}};
  await assert.rejects(studies(sources,out,{browser}),/capture aborted/);
  assert.deepEqual(list(out),[]);
  rmSync(join(sources[0],'index.html'));
  await assert.rejects(studies(sources,out,{browser}),/ENOENT/);
  assert.deepEqual(list(out),[]);
});
