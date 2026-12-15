import {localCheck,section} from './probes.mjs';
import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as fs from 'node:fs';
import {activeCSS} from '../scripts/lib/source.mjs';
import {finishEvidence} from '../scripts/lib/evidence.mjs';

const root=fs.mkdtempSync(join(tmpdir(),'atelier-gates-'));
try {
  const cmd=section('studio-qa','const run = (label','// Gate 3:');
  const result=await localCheck(cmd+'return run("timeout",process.execPath,["-e","setInterval(()=>{},1000)"])',
    {root,spawnSync:(exe,args,opts)=>{
      assert.equal(opts.timeout,180000);
      const child=spawnSync(exe,args,{...opts,timeout:120});
      assert.equal(child.signal,'SIGKILL');
      assert.throws(()=>process.kill(child.pid,0),{code:'ESRCH'});
      return child;
    }});
  assert.ok(result.status && result.out.includes('ETIMEDOUT'));
  console.log('18 stalled child killed with test deadline');

  for(const name of ['core','navigation','static','live','impeccable']) {
    const runDir=fs.mkdtempSync(join(root,'run-')), evidenceDir=join(runDir,'evidence');
    fs.mkdirSync(evidenceDir);
    const gate=k=>({out:k+' log',status:Number(k===name),fails:k===name?[k+' problem']:[]});
    const manifest=await localCheck(section('studio-qa','const failed = (strictLint','const evidencePath =')+'return manifest',{
      existsSync:fs.existsSync,readdirSync:fs.readdirSync,writeFileSync:fs.writeFileSync,join,runDir,evidenceDir,strictLint:true,g1:gate('core'),g2:gate('navigation'),g3:gate('static'),
      g4:{...gate('live'),metrics:{hover:{},mobile:{},later:{},sequences:{},scroll:{}}},
      impeccable:{status:name==='impeccable'?'error':'clear'},build:false,isDraft:false,preview:false,workflow:'test',
      extraScreens:[],skillVersion:'test',skippedChecks:[],requireScene:false});
    finishEvidence(runDir,join(root,'latest'),manifest);
    const saved=JSON.parse(fs.readFileSync(join(evidenceDir,'manifest.json')));
    assert.equal(saved.passed,false);
    assert.equal(saved.failures.length,1);
    assert.match(saved.failures[0],new RegExp(name,'i'));
    for(const key of ['core','navigation']) assert.equal(fs.readFileSync(join(evidenceDir,saved.gates[key].log),'utf8'),key+' log');
  }
  console.log('19 five isolated gate failures retain reasons and logs');

  const indexHtml=join(root,'index.html'), css=join(root,'main.css');
  fs.writeFileSync(indexHtml,'<main></main>');
  fs.writeFileSync(css,':root{--color-hero-scrim-top:rgb(0 0 0 / .6)} /*a{transition:all 1s}*/ @media screen and (prefers-reduced-motion: reduce){a{color:red}}');
  const taste=await localCheck(section('studio-qa','function runTasteFloorAudit','const extraScreens')+'return runTasteFloorAudit()',{
    indexHtml,cssFiles:[css],activeCSS,readFileSync:fs.readFileSync});
  assert.deepEqual(taste.fails,[]);
  assert.ok(taste.warns.some(x=>x.includes('scrim')));
  console.log('54, 64 active media and advisory scrim');

  // Use deterministic samples to cover retry exhaustion without throttling the host.
  for(const [runs,times,expected] of [[3,[0,1800,3900,0],null],[3,[0,1800,3900,2400],2400],[1,[1800],1800]]){
    const output=[],status={};
    let contexts=0;
    const browser={close:async()=>{},newContext:async()=>{
      const t=times[contexts++];
      return {newCDPSession:async()=>({send:async()=>{}}),close:async()=>{},newPage:async()=>({
        addInitScript:async()=>{},waitForTimeout:async ms=>assert.equal(ms,4000),url:()=>'/',
        evaluate:async()=>({lcp:t?{t}:null,fcp:1200})
      })};
    }};
    await localCheck(section('lcp','const b = await launch();'),{process:status,console:{log:(...s)=>output.push(s.join(' '))},
      runs,url:'/',launch:async()=>browser,PHONE:{},showRes:false,visit:async()=>({status:()=>200})});
    assert.equal(contexts,times.length);
    assert.equal(status.exitCode===1,expected===null);
    if(expected) assert.ok(output.some(line=>line.includes('LCP '+expected+' ms')));
    assert.equal(output.some(line=>line.includes('Provisional')),runs===1);
    assert.ok(output.includes('Navigation 200 /'));
  }
  console.log('60, 87 LCP retry exhaustion, median, provisional mode and status');

  const mock=join(root,'mock.mjs');
  fs.writeFileSync(mock,`
    const seen=new Set();
    globalThis.fetch=async (url,options)=>{
      if(!options.signal) throw Error('Missing timeout');
      if(url.includes('googleapis'))return new Response(['normal','condensed'].map((width,i)=>
        '@font-face{font-weight:300 800;font-stretch:'+width+';src:url(https://local/a.woff2)}'
        +'@font-face{font-weight:400;font-style:italic;src:url(https://local/b.woff2)}').join(''));
      if(seen.has(url)) throw Error('Duplicate fetch');
      seen.add(url);
      if(process.env.FAIL_FONT && url.endsWith('b.woff2')) return new Response('missing',{status:404});
      return new Response('wOF2fixture');
    };
  `);
  const fonts=join(root,'fonts');
  const font=(fail,...opts)=>execFileSync(process.execPath,['--import',mock,join(import.meta.dirname,'../scripts/font.mjs'),
    'google','Demo','300..800','--dir',fonts,...opts],{encoding:'utf8',stdio:'pipe',cwd:root,env:{...process.env,FAIL_FONT:fail?'1':''}});
  assert.throws(()=>font(true),/Font request failed 404/);
  assert.deepEqual(fs.readdirSync(fonts),[]);
  const faces=font(false);
  assert.equal(faces.match(/@font-face/g).length,3);
  assert.match(faces,/font-stretch: condensed/);
  assert.match(faces,/font-style: italic/);
  assert.equal(fs.readdirSync(fonts).length,1);
  assert.match(font(false,'--next'),/weight: '300 800'/);
  console.log('70–71, 88 range, distinct faces, URL deduplication and failed download cleanup');
} finally {fs.rmSync(root,{recursive:true,force:true});}
