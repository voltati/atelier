import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {launch} from './lib/pw.mjs';
import {anchorMotion} from './lib/anchor-motion.mjs';
import {captureScenes,shortPhoneTiming} from './lib/scenes.mjs';
import {localPreview} from './lib/preview.mjs';
import {score,cases,axes} from './benchmark.mjs';

async function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'atelier-scenes-'));
  const browser=await launch();
  t.after(async()=>{ await browser.close(); rmSync(dir,{recursive:true,force:true}); });
  const page=await browser.newPage({viewport:{width:420,height:600}});
  return {page,dir};
}

test('loopback preview retains framework paths and rejects external, missing and credentialed inputs',()=>{
  for (const host of ['localhost','127.0.0.1','[::1]']) {
    const url='http://'+host+':4321/catalog/?page=2#shop';
    assert.equal(localPreview(url).href,url);
  }
  for(const sample of [undefined,'--draft','file:///etc/hosts','https://localhost.example.com','http://name@localhost','ftp://localhost'])
    assert.throws(()=>localPreview(sample),/local HTTP/);
});

test('a changing fixed header cannot rescue a static scene, and a missing signature is explicit',async t=>{
  const {page,dir}=await fixture(t);
  await page.setContent('<header style="position:fixed">Heading</header><main style="height:1500px">Still</main>'+
    '<script>onscroll=()=>document.querySelector("header").style.transform="translateX("+scrollY/3+"px)"</script>');
  assert.match((await captureScenes(page,dir,'d',{required:true})).issues.join(),/Missing visible/);
  await page.locator('main').evaluate(el=>el.setAttribute('data-qa-scene',''));
  const scene=await captureScenes(page,dir,'d',{required:true});
  assert.equal(scene.tracks[0].forward,1);
  assert.match(scene.issues.join(),/scene-local/);
});

test('a 600px scene between old percentage stops has forward, reverse, playback and reduced evidence',async t=>{
  const {page,dir}=await fixture(t);
  await page.setContent(`<style>body{margin:0}section{height:1200px}div{position:sticky;top:0;height:600px}
    @media(prefers-reduced-motion:reduce){section{height:auto}div{position:static}}</style>
    <main style="padding:3600px 0 6400px"><section data-qa-scene><div><b style="display:block">Rise</b></div></section></main>
    <script>onscroll=()=>document.querySelector('b').style.transform='translateY('+Math.min(400,Math.max(0,scrollY-3600))+'px)'</script>`);
  const scene=await captureScenes(page,dir,'d',{required:true});
  const [track]=scene.tracks;
  assert.equal(track.to-track.from,600);
  assert.ok(track.active.y>3600 && track.active.y<4000);
  assert.ok(track.active.from<=track.active.y && track.active.to>=track.active.y);
  assert.ok(scene.files.includes(track.active.file));
  assert.ok(track.forward>3 && track.reverse>2 && track.restored);
  assert.deepEqual(scene.issues,[]);
  assert.deepEqual(track.frames.map(f=>f.y),[3600,3800,4000,4200]);
  assert.match(readFileSync(join(dir,track.preview),'utf8'),/Recorded frame/);
  await page.emulateMedia({reducedMotion:'reduce'});
  const flat=await captureScenes(page,dir,'d',{reduced:true,required:true});
  assert.equal(flat.tracks[0].pinned,false);
  assert.equal(flat.tracks[0].frames.length,4);
  for(const file of [...scene.files,...flat.files])assert.ok(statSync(join(dir,file)).size>0);
});

test('phone motion surfaces a growing visual gap without failing a deliberately sparse layout',async t=>{
  const {page,dir}=await fixture(t);
  const phone=await page.context().browser().newPage({viewport:{width:390,height:844},hasTouch:true});
  await phone.setContent(`<style>body{margin:0}section{height:1688px}article{position:sticky;top:0;height:844px}
    b{position:absolute;top:25%;left:25%;background:black;width:50%;height:25%}
    p{position:absolute;top:76%;left:25%}</style>
    <section data-qa-scene><article><b></b><p>Next detail</p></article></section>
    <script>onscroll=()=>{
      document.querySelector('b').style.transform='rotate('+scrollY/100+'deg)';
      document.querySelector('p').style.opacity=scrollY>180 && scrollY<640 ? 0 : 1
    }</script>`);
  const result=await captureScenes(phone,dir,'m',{required:true});
  const [track]=result.tracks;
  assert.equal(track.frames.length,7);
  assert.equal(track.frames[3].y,422);
  assert.ok(track.quietBandPercent[3]>track.quietBandPercent[0]+20);
  assert.match(result.notes.join(),/quiet band/);
  assert.deepEqual(result.issues,[]);
  await phone.addStyleTag({content:'p{display:none}'});
  const sparse=await captureScenes(phone,dir,'sparse',{required:true});
  assert.doesNotMatch(sparse.notes.join(),/quiet band/);
  await phone.close();
});

test('navigation detects a real cut, accepts smooth travel and requires immediate reduced motion',async t=>{
  const {page}=await fixture(t);
  await page.setContent('<nav><a href="#cost">Pricing</a><a href="/elsewhere#cost">Other</a></nav>'+
    '<main style="height:1500px"></main><footer id="cost">Prices</footer>');
  assert.deepEqual(await page.evaluate(anchorMotion),[{hash:'#cost',positions:2,problem:'instant jump'}]);
  await page.addStyleTag({content:'html{scroll-behavior:smooth}'});
  const [trip]=await page.evaluate(anchorMotion);
  assert.ok(trip.positions>2 && !trip.problem);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal((await page.evaluate(anchorMotion))[0].problem,'animated with reduced motion');
  await page.addStyleTag({content:'@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}'});
  assert.equal((await page.evaluate(anchorMotion))[0].problem,'');
  await page.evaluate(()=>document.querySelector('nav a').onclick=event=>event.preventDefault());
  assert.equal((await page.evaluate(anchorMotion))[0].problem,'Destination missed or covered');
});

test('motion above the viewport cannot pass, even within a marked scene',async t=>{
  const {page,dir}=await fixture(t);
  await page.setContent(`<style>body{margin:0}section{height:2000px}mark{background:linear-gradient(red,red) no-repeat}</style>
    <section data-qa-scene><mark>Too late</mark></section>
    <script>onscroll=()=>document.querySelector('mark').style.backgroundSize=Math.max(0,Math.min(100,(scrollY-400)/4))+'% 100%'</script>`);
  assert.match((await shortPhoneTiming(page)).join(),/Too late/);
  const scene=await captureScenes(page,dir,'d',{required:true});
  assert.ok(scene.tracks[0].forward>1);
  assert.match(scene.issues.join(),/outside the viewport/);
  await page.addStyleTag({content:'mark{position:sticky;top:24px}'});
  assert.deepEqual(await shortPhoneTiming(page),[]);
});

test('engine restores authored transforms and updates active scenes after preference and layout changes',async t=>{
  const {page}=await fixture(t);
  await page.setContent(`<style>body{margin:0}section{height:1800px}aside{position:fixed;top:0;transform:rotate(15deg)}</style>
    <section data-sc-stage><div data-sc-scene>First</div><div data-sc-scene>Second</div><span data-sc-step="1"></span></section>
    <aside data-magnetic>Test</aside><div data-parallax style="transform:rotate(11deg)"></div>`);
  await page.addScriptTag({path:join(import.meta.dirname,'../assets/atelier-engine.js')});
  const stage=page.locator('section');
  await page.waitForTimeout(300);
  const inline=page.locator('[data-parallax]');
  await page.evaluate(()=>scrollTo(0,1180));
  await page.waitForFunction(()=>document.querySelector('section').dataset.activeScene==='1');
  assert.match(await inline.evaluate(el=>el.style.transform),/translate3d.*matrix/);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>!document.documentElement.classList.contains('motion'));
  assert.equal(await stage.getAttribute('data-active-scene'),null);
  assert.equal(await page.locator('.is-active').count(),0);
  assert.equal(await stage.evaluate(el=>el.style.getPropertyValue('--scene-p')),'');
  assert.equal(await inline.evaluate(el=>el.style.transform),'rotate(11deg)');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>document.querySelector('section').dataset.activeScene==='1');
  await stage.evaluate(el=>el.style.height='3600px');
  await page.waitForFunction(()=>document.querySelector('section').dataset.activeScene==='0');
  assert.equal(await page.locator('.is-active').textContent(),'First');
  await page.locator('aside').hover();
  await page.waitForFunction(()=>document.querySelector('aside').style.transform.includes('matrix'));
  await page.mouse.move(400,500);
  assert.equal(await page.locator('aside').evaluate(el=>el.style.transform),'');
});

test('preference gate keeps dimensions separate, counts decisive votes and rejects incomplete ballots',()=>{
  const key={assignments:{}},votes={};
  for(const name of cases) {
    key.assignments[name]='B';
    votes[name]=Object.fromEntries(axes.map(axis=>[axis,'tie']));
  }
  assert.equal(score(key,votes).preferenceThreshold,false);
  for(const name of cases.slice(0,3)) votes[name].second=votes[name].visit=name===cases[0]?'A':'B';
  assert.equal(score(key,votes).preferenceThreshold,true);
  assert.equal(score(key,votes).reviewRequired,true);
  votes.service.motion=votes.service.final='B';
  assert.equal(score(key,votes).reviewRequired,false);
  votes.service.feeling='A';
  votes.local.feeling=votes.event.feeling='B';
  const mixed=score(key,votes);
  assert.equal(mixed.preferenceThreshold,true);
  assert.equal(mixed.reviewRequired,true);
  assert.deepEqual(mixed.firstLookLosses,[{case:'service',axis:'feeling'}]);
  assert.deepEqual(mixed.regressions,[]);
  votes.service.feeling='tie';
  const legacy=structuredClone(votes);
  for (const v of Object.values(legacy)) for (const a of ['feeling','artwork','originality']) delete v[a];
  assert.equal(score(key,legacy).firstLookComplete,false);
  assert.equal(score(key,legacy).reviewRequired,true);
  assert.throws(()=>score({...key,axes},legacy),/Incomplete/);
  votes.service.motion='A';
  assert.deepEqual(score(key,votes).regressions,['motion']);
  assert.equal(score(key,votes).reviewRequired,true);
  assert.equal(score(key,votes).preferenceThreshold,true);
  votes.service.phone='A';
  assert.equal(score(key,votes).preferenceThreshold,false);
  votes.local.phone='B';
  assert.equal(score(key,votes).preferenceThreshold,true);
  assert.deepEqual(score(key,votes).firstLookLosses,[{case:'service',axis:'phone'}]);
  votes.service.phone='B';
  votes.event.second='A';
  assert.equal(score(key,votes).preferenceThreshold,false);
  votes.event.motion=null;
  assert.throws(()=>score(key,votes),/Incomplete/);
});
