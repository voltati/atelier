import {launch,load} from '../scripts/lib/pw.mjs';
import {visit,safeControl} from '../scripts/lib/safe-action.mjs';
import {qa} from '../scripts/lib/limits.mjs';
import {firstScreen} from '../scripts/lib/first-screen.mjs';
import {exercise} from '../scripts/lib/interaction.mjs';
import {captureScenes} from '../scripts/lib/scenes.mjs';
import {compareOpening} from '../scripts/lib/visual-review.mjs';
import {section,localCheck} from './probes.mjs';
import {createServer} from 'node:http';
import {gzipSync} from 'node:zlib';
import {randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import assert from 'node:assert/strict';

const dir=mkdtempSync(join(tmpdir(),'atelier-browser-'));
const servers=[];
async function serve(handler) {
  const server=createServer(handler);
  servers.push(server);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return 'http://127.0.0.1:'+server.address().port;
}
const meta='<meta name="viewport" content="width=device-width,initial-scale=1">';
let html,requests=0;
const compressed=gzipSync(Buffer.concat([Buffer.alloc(500000),randomBytes(24000)]));
function asset(req,res) {
  requests++;
  res.writeHead(200,{'Content-Encoding':'gzip','Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
  res.end(compressed);
}
const other=await serve(asset);
const url=await serve((req,res)=>{
  if(req.url==='/data') return asset(req,res);
  res.writeHead(200,{'Content-Type':'text/html'});
  res.end(meta+'<link rel="icon" href="data:,">'+html);
});
const b=await launch();
try {
  const tabs=i=>`<div role=tablist onclick="for(const el of this.children){el.ariaSelected=String(event.target===el);document.getElementById(el.getAttribute('aria-controls')).hidden=event.target!==el}">
  <button role=tab aria-selected=true aria-controls=a${i}>First</button>
  <button role=tab aria-selected=false aria-controls=b${i}>Second</button></div>
  <div role=tabpanel id=a${i}>A</div><div role=tabpanel hidden id=b${i}>B</div>`;
  html=`<title>Test</title><style>@media(min-width:500px){#mobile{display:none}}dialog[open]{top:400px}</style>
    <main><h1>Test</h1><button id=mobile></button>${tabs(1)}${tabs(2)}
    <dialog open>Unrelated</dialog><dialog id=own>Own</dialog>
    <button data-open-dialog="#own" onclick="own.showModal()">Open</button></main>
    <script>(async()=>{for(const u of ['/data','/data','${other}/data'])await (await fetch(u)).arrayBuffer()})()</script>`;
  const rendered=section('core-qa','async function runRenderedAudit','let layoutFails');
  for(const mobile of [false,true]) {
    const result=await localCheck(rendered+'return runRenderedAudit(url,mobile)',{
      load,launch:async()=>({newContext:opts=>b.newContext(opts),close:async()=>{}}),visit,safeControl,qa,url,mobile,preview:false});
    assert.equal(result.auditFails.some(x=>x.includes('Initial axe') && x.includes('button-name')),mobile,JSON.stringify(result));
    assert.ok(!result.auditFails.some(x=>/Tab did|Dialog did|ambiguous/.test(x)),JSON.stringify(result));
    assert.ok(result.transferKB>=70 && result.transferKB<90,JSON.stringify(result));
    assert.ok(result.traffic.decoded>1500000 && result.traffic.thirdParty>=compressed.length &&
      result.traffic.thirdParty<compressed.length+1000,JSON.stringify(result.traffic));
    console.log('13, 16, 59',mobile?'phone':'desktop',result.transferKB,'KiB');
  }
  assert.equal(requests,6);
  html='<title>Hidden</title><main style="display:none"><h1>Hidden</h1></main>';
  const layout=section('layout-check','const copyByViewport','await Promise.all([\n  runDesktop1440');
  const fails=[],warns=[];
  const bindings={b,url,visit,argv:[],fails,warns,add:(list,check,size,msg)=>list.push({check,size,msg})};
  await localCheck(layout+'await runNoJs(390,844,true)',bindings);
  assert.ok(fails.some(x=>x.msg.includes('empty or hidden main')));
  html='<title>Empty</title><main></main><script>document.querySelector("main").innerHTML="<h1>JS</h1>"</script>';
  fails.length=0;
  await localCheck(layout+'await runNoJs(1440,900,false)',bindings);
  assert.ok(fails.some(x=>x.msg.includes('empty or hidden main')));
  html='<main style="height:3000px"><h1>Grow</h1></main><script>onscroll=()=>document.body.style.height=document.body.scrollHeight+innerHeight+"px"</script>';
  await localCheck(layout+'const {ctx}=await open(390,844,{phone:true});await ctx.close()',bindings);
  assert.ok(warns.some(x=>x.msg.includes('truncated')));
  console.log('14, 18 hidden, JS-only and growing documents');
  html='<header style="position:fixed;inset:0 0 auto;height:50px">'+[23,24,35,36,44].map(n=>'<button style="padding:0;width:'+n+'px;height:'+n+'px">'+n+'</button>').join('')+
    '<button style="opacity:0;width:10px">hidden</button></header><main><p>Long paragraph with <a href="#">x</a> inline link.</p></main>';
  fails.length=0;
  await localCheck(layout+'await runPhone390()',bindings);
  assert.equal(fails.filter(x=>x.check==='tap-size').length,1,JSON.stringify(fails));
  const page=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.goto(url);
  await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend', [40,80,-80].map(y=>'<nav style="position:fixed;width:100%;height:40px;top:'+y+'px"></nav>').join('')+
    '<aside data-fixed-chrome style="position:fixed;width:100%;height:600px;top:0"></aside>'));
  const check=section('studio-qa','const mChromeCheck =','metrics.mobile.overlays');
  const chrome=await localCheck(check+'return mChromeCheck',{mPage:page,qa});
  assert.equal(chrome.combined,120);
  assert.equal(chrome.overlays.length,1);
  assert.equal(chrome.smallTargets.length,3,JSON.stringify(chrome));
  console.log('61, 63 hit target boundaries and chrome union');
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:844});
    await page.setContent('<section style="opacity:0"><h1>Invisible</h1></section><div hidden><h2>Inactive</h2></div>');
    const fails=[];
    await localCheck(section('studio-qa','const reducedIntegrity =','const attachErrorListeners')+'await reducedIntegrity(page,"view")',{page,fails});
    assert.deepEqual(fails,['view hidden with reduced motion: Invisible']);
  }
  console.log('15 effective opacity on both screens');
  for(const [control,valid] of [['<div data-hero-cta>Fake</div>',false],['<button data-hero-cta disabled>Off</button>',false],
    ['<button data-hero-cta>A</button><button data-hero-cta>B</button>',false],['<a data-hero-cta href="#target">Go</a>',true]]) {
    await page.setContent('<h1>Heading</h1>'+control+'<p id=target>Details</p>');
    const result=await page.locator('body').evaluate(firstScreen,{board:true});
    assert.equal(result.issues.length===0,valid,JSON.stringify(result.issues));
  }
  console.log('38 CTA validity');
  await page.setContent('<section data-qa-flow><button onclick="this.nextElementSibling.firstElementChild.textContent=Date.now()">Tick</button><p data-qa-result><time>Before</time> Unchanged</p></section>');
  await assert.rejects(exercise(page,dir,'mouse'),/unchanged/);
  console.log('12 clock-only change rejected');
  await page.setContent(`<section data-qa-flow><div role=tablist>
    <button role=tab aria-selected=true>Initial</button>
    <button role=tab aria-selected=false tabindex=-1>Next</button></div>
    <p data-qa-result>Initial</p></section>
    <script>
    const list=document.querySelector('[role=tablist]');
    list.onkeydown=e=>{
      if(e.key==='ArrowRight')list.children[1-Array.from(list.children).indexOf(e.target)].focus();
    };
    list.onclick=e=>{
      for(const tab of list.children)tab.ariaSelected=String(tab===e.target);
      document.querySelector('p').textContent=e.target.textContent;
    };
    </script>`);
  await exercise(page,dir,'keyboard');
  assert.equal(await page.locator('p').innerText(),'Initial');
  console.log('10, 11 roving keyboard selection and reset');
  const ref=join(dir,'critique','01');
  mkdirSync(ref,{recursive:true});
  for(const name of ['phone','desktop','mhero','dhero']) await page.screenshot({path:join(ref,name+'.png')});
  await assert.rejects(compareOpening(b,ref,dir),/critique key/);
  const prior=join(dir,'evidence');
  mkdirSync(prior);
  for(const name of ['mhero','dhero']) await page.screenshot({path:join(prior,name+'.png')});
  writeFileSync(join(prior,'manifest.json'),'{"passed":false}');
  await assert.rejects(compareOpening(b,prior,dir),/failed reference/);
  console.log('41 missing key and failed evidence rejected');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:400,height:500});
  for(const kind of ['spinner','one-way','hidden']) {
    await page.setContent(`<style>body{margin:0}section{height:1200px}div{position:sticky;top:0;height:300px}span{display:block;width:40px;height:40px;background:red}@keyframes spin{to{transform:rotate(360deg)}}</style>
      <section data-qa-scene><div><span>Test</span><video hidden></video></div></section>
      <script>const item=document.querySelector('span');${kind==='spinner'?'item.style.animation="spin 1s linear infinite"':kind==='one-way'?'onscroll=()=>{if(scrollY>100)item.style.transform="translateX(60px)"}':''}</script>`);
    const result=await captureScenes(page,dir,kind,{required:true});
    assert.ok(result.issues.length,kind);
    if(kind==='spinner')assert.ok(result.issues.some(x=>x.includes('at rest')));
    console.log('36, 37',kind,result.issues[0]);
  }
} finally {
  await b.close();
  for(const server of servers) server.close();
  rmSync(dir,{recursive:true,force:true});
}
