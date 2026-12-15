// Run serially. The two-worker viewport check uses the production pool inside
// one browser. RSS is sampled across this process tree and includes shared pages.
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {launch} from '../scripts/lib/pw.mjs';
import {visit} from '../scripts/lib/safe-action.mjs';
import {assertViewport} from '../scripts/lib/evidence.mjs';
import {firstScreen} from '../scripts/lib/first-screen.mjs';
import {shortPhoneTiming} from '../scripts/lib/scenes.mjs';
import {sheet,sequence} from '../scripts/lib/sequence.mjs';
import {localCheck,section} from './probes.mjs';

const dir=mkdtempSync(join(tmpdir(),'atelier-perf-'));
const baseline=file=>execFileSync('git',['show','8c1449a:'+file],{cwd:import.meta.dirname,encoding:'utf8'});
const original=baseline('scripts/lib/sequence.mjs').replace('./interface-details.mjs',new URL('../scripts/lib/interface-details.mjs',import.meta.url).href);
const before=await import('data:text/javascript;base64,'+Buffer.from(original).toString('base64'));
function memory(pid) {
  try {
    const rss=Number(readFileSync('/proc/'+pid+'/status','utf8').match(/VmRSS:\s+(\d+)/)?.[1]||0);
    const children=readFileSync('/proc/'+pid+'/task/'+pid+'/children','utf8').trim();
    return rss+(children?children.split(' ').reduce((n,id)=>n+memory(id),0):0);
  } catch {return 0;}
}
let peak=0;
const sample=setInterval(()=>{peak=Math.max(peak,memory(process.pid))},250);
const server=createServer((req,res)=>res.writeHead(200,{'Content-Type':'text/html'}).end('<meta name="viewport" content="width=device-width, initial-scale=1"><h1>Title</h1><button data-hero-cta>Visit</button>'));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await launch();
const only=process.argv.slice(2);
const want=id=>!only.length || only.includes(String(id));
try {
  if(want(81)){
    const page=await browser.newPage();
    await page.setContent('<main>Ready</main>');
    const waitAssets=await localCheck(section('render-board','const errors = [];','const extractRootTokens')+'return waitAssets');
    await waitAssets(page);
    const open=await localCheck('return '+section('render-board','open:(mobile,key,motion)=>',',waitAssets,separate').slice(5),
      {page,names:['a','b','c'],open:()=>({})});
    const views=new Set([page]);
    for(const id of ['a','b','c']) for(const mobile of [false,true]) for(const motion of [false,true])
      views.add(open(mobile,id+(mobile?'-m':'-d'),motion));
    assert.equal(views.size,12);
    await page.close();
    console.log('81 metadata page reused, 12 unique views including motion variants');
  }
  if(want(82)){
    peak=0;
    let previous;
    for(let i=0;i<2;i++){
      const fails=[],warns=[],metrics={firstScreens:{}};
      const source=section('studio-qa','async function checkOpening','async function checkLinks')+
        section('studio-qa','const pendingViews=','// Fresh contexts');
      await localCheck(source,{browser,visit,assertViewport,firstScreen,shortPhoneTiming,metrics,fails,warns,
        extraScreens:[['phone-short',320,568],['tablet',768,1024],['laptop',1280,720]],join,evidenceDir:dir,
        requireScene:false,preview:false,url,attachErrorListeners:()=>{}});
      assert.equal(Object.keys(metrics.firstScreens).length,4);
      if(previous)assert.deepEqual({metrics,fails,warns},previous);
      previous={metrics,fails,warns};
    }
    console.log('82 four repeatable views, peak tree RSS KiB',peak);
  }
  if(want(84)){
    const page=await browser.newPage();
    const probe=await localCheck(section('lib/scenes','async function probe','// Compare the same node')+'return probe');
    for(const count of [10,100,1000]){
      await page.setContent('<section><b>Visible</b>'+'<div>Row</div>'.repeat(count-1)+'</section>');
      const el=page.locator('section');
      const full=await el.evaluate(probe,{diagnostic:true,reset:true});
      await page.locator('b').evaluate(n=>n.style.color='blue');
      const start=performance.now();
      const compact=await el.evaluate(probe);
      assert.ok(compact.visible>0 && !compact.nodes);
      await page.locator('b').evaluate(n=>n.style.color='');
      assert.ok((await el.evaluate(probe)).visible>0);
      console.log('84',count,'nodes, diagnostic and summary bytes',JSON.stringify(full).length,JSON.stringify(compact).length,'two changes ms',Math.round(performance.now()-start));
    }
    await page.close();
  }
  if(want(85)){
    peak=0;
    const page=await browser.newPage({viewport:{width:390,height:600},deviceScaleFactor:2});
    await page.setContent('<body style="height:2200px;background:linear-gradient(navy,gold)">Long page</body>');
    await page.screenshot({path:join(dir,'long.png'),fullPage:true});
    await page.close();
    const rows=[{file:'long.png',width:390,label:'First label'}];
    await before.sheet(browser,dir,'old.png',rows,1,.5);
    await sheet(browser,dir,'new.png',rows,1,.5);
    assert.ok(readFileSync(join(dir,'old.png')).equals(readFileSync(join(dir,'new.png'))));
    rows[0].label='Second label';
    const label=await sheet(browser,dir,'second.png',rows,1,.5,false,()=>document.body.innerText.trim());
    assert.equal(label,'Second label');
    console.log('85 identical 2x proof, clean labels, peak tree RSS KiB',peak);
  }
  if(want(89)){
    for(const version of ['old','new']){
      const page=await browser.newPage({viewport:{width:800,height:600}});
      await page.setContent(`<body style="margin:0;height:3000px"><div style="position:absolute;top:500px;height:100px" data-drift="-16"><button data-split-hover><svg></svg><span>Live</span></button></div>
        <div data-sc-words style="margin-top:550px">${'word '.repeat(1000)}</div>
        <div class=mbar></div><dialog open>Open</dialog></body>`);
      await page.evaluate(()=>{
        window.toggles=0;
        const toggle=DOMTokenList.prototype.toggle;
        DOMTokenList.prototype.toggle=function(name,...args){
          if(name==='is-lit')window.toggles++;
          return toggle.call(this,name,...args);
        };
        document.querySelector('button span').addEventListener('click',e=>e.target.textContent='Updated');
      });
      const path='assets/atelier-engine.js';
      await page.addScriptTag({content:version==='old'?baseline(path):readFileSync(new URL('../'+path,import.meta.url),'utf8')});
      await page.waitForTimeout(300);
      await page.evaluate(()=>{window.toggles=0;window.ticks=0;AtelierEngine.onScroll(()=>window.ticks++);});
      const shifts=[];
      for(const y of [0,250,500,250]){
        await page.evaluate(y=>scrollTo(0,y),y);
        await page.waitForTimeout(180);
        shifts.push(await page.locator('[data-drift]').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41));
      }
      const result=await page.evaluate(()=>({ticks,toggles,lit:document.querySelectorAll('.is-lit').length}));
      console.log('65, 89',version,shifts,result);
      if(version==='new'){
        assert.ok(shifts[0]<0 && shifts[1]===0 && shifts[2]>0 && shifts[3]===0);
        assert.ok(result.toggles>0 && result.toggles<3000 && result.ticks>3);
        assert.equal(await page.locator('.mbar.is-hidden').count(),1);
        await page.locator('dialog').evaluate(el=>{el.close();el.showModal()});
        await page.keyboard.press('Escape');
        await page.locator('.mbar.is-hidden').waitFor({state:'detached',timeout:1500});
        await page.locator('button span').evaluate(el=>el.click());
        assert.equal(await page.locator('button span').innerText(),'Updated');
        assert.equal(await page.locator('button svg').count(),1);
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.waitForFunction(()=>document.querySelectorAll('.is-lit').length===1000);
        await page.emulateMedia({reducedMotion:'no-preference'});
        await page.waitForFunction(n=>document.querySelectorAll('.is-lit').length===n,result.lit);
        console.log('66, 68 dialog state, SVG, live label and reduced motion');
      }
      await page.close();
    }
  }
  if(want(80)){
    const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="100"><rect width="1000" height="100" fill="green"/></svg>');
    const catalogue='<main style="height:900px;overflow:hidden"><img width="100" height="100" style="object-fit:cover" src="'+image+'">'+'<div>Row</div>'.repeat(500)+'</main>';
    for(const kind of ['static','sticky','delayed']){
      let previous;
      for(const [version,run] of [['old',before.sequence],['new',sequence],['conservative',sequence]]){
        if(version==='conservative') process.env.ATELIER_CONSERVATIVE_SCROLL='1';
        else delete process.env.ATELIER_CONSERVATIVE_SCROLL;
        const page=await browser.newPage({viewport:{width:390,height:600}});
        await page.setContent('<style>body{margin:0}header{background:gold;top:0;position:'+(kind==='static'?'static':'sticky')+'}</style><header>Title</header>'+catalogue+
          (kind==='delayed'?'<script>onscroll=()=>setTimeout(()=>document.querySelector("header").style.background="red",320)</script>':''));
        const start=performance.now();
        const result=await run(page,dir,'proof');
        const frames=result.frames.map(frame=>readFileSync(join(dir,frame.file)));
        const report=JSON.stringify([result.notes,result.frames.map(f=>[f.crops,f.details])]);
        console.log('80, 83',kind,version,Math.round(performance.now()-start),'ms');
        if(previous){
          assert.equal(report,previous.report);
          assert.ok(frames.every((frame,i)=>frame.equals(previous.frames[i])),kind+' frame mismatch');
        }
        previous={frames,report};
        await page.close();
      }
    }
  }
} finally {
  clearInterval(sample);
  server.close();
  await browser.close();
  rmSync(dir,{recursive:true,force:true});
}
