import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { launch } from './lib/pw.mjs';
import { interfaceDetails, editPrompts, lostLabel } from './lib/interface-details.mjs';
import { interfaceProof, sharedChoices } from './lib/interface-proof.mjs';
import { pairOrder, sharedFrame } from './lib/hero-pairs.mjs';
import { compareOpening } from './lib/visual-review.mjs';
import { overview, sequence, stops } from './lib/sequence.mjs';

function workspace(t) {
  const dir=mkdtempSync(join(tmpdir(),'atelier page '));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

function render(dir, name, html) {
  const file=join(dir,name+'.html');
  writeFileSync(file,html);
  const stdout=execFileSync(process.execPath,[join(import.meta.dirname,'render-board.mjs'),file],
    {cwd:dir,encoding:'utf8',stdio:'pipe'});
  return JSON.parse(readFileSync(stdout.match(/Redlines written -> (.+)/)[1]));
}

function size(file) {
  const png=readFileSync(file);
  return [png.readUInt32BE(16),png.readUInt32BE(20)];
}

const start='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<title>Studies</title><style>html{scroll-behavior:smooth}body{margin:0}article,header,section{display:flow-root}'+
  'header{height:100svh;background:purple;color:white}button{padding:18px}'+
  'section{height:650px;background:orange}footer{height:250px}'+
  '@media(max-width:500px){section{height:860px}}</style>';

const study=(name,title,content='Evidence')=>'<article data-sequence="'+name+'"><header><h1>'+title+
  '</h1><p data-hero-detail>An introduction</p><button data-hero-cta>Explore</button></header>'+
  '<section data-study-focus><p>'+content+'</p></section><footer>Exit</footer></article>';

function checkCritique(data, names, small) {
  const parent=dirname(data.comparison);
  const pairs=pairOrder(Object.keys(data.critiqueKey));
  assert.equal(data.pairs.length,pairs.length*2);
  assert.deepEqual(readdirSync(join(parent,'pairs')).sort(),data.pairs.map(f=>f.split('/').at(-1)).sort());
  for(const name of data.pairs){
    const [w,h]=size(join(parent,name));
    assert.ok(w>440 && h>300 && w<1150 && h<560);
  }
  const root=join(parent,'critique');
  assert.deepEqual(Object.values(data.critiqueKey).sort(),names);
  assert.deepEqual(readdirSync(root).sort(),Object.keys(data.critiqueKey).sort());
  for (const [label,name] of Object.entries(data.critiqueKey)) {
    assert.match(label,/^0[1-3]$/);
    const views={phone:'concept-'+name+'-mobile.png', desktop:'concept-'+name+'.png',
      ...(small ? {short:name+'-m-short.png',laptop:name+'-d-short.png'} : {})};
    if(data.studies)views.short=name+'-m-short.png';
    if (data.studies) for(const [device,code] of [['phone','m'],['desktop','d']]) {
      views[device+'-reduced']=name+'-'+code+'-reduced.png';
      for(const phase of ['page','focus','end'])
        views[device+'-'+phase]=name+'-'+code+(phase==='page'?'':'-'+phase)+'.png';
    }
    const expected=Object.keys(views).map(k=>k+'.png');
    if (data.studies && name==='a') for(const [device,code] of [['phone','m'],['desktop','d']]) {
      const row=data.studies[name+'-'+code];
      assert.deepEqual(row.scenes.issues,[]);
      assert.equal(row.scenes.tracks.length,1);
      assert.equal(row.reducedScenes.tracks.length,1);
      for(const set of [row.scenes,row.reducedScenes])for(const src of set.files){
        const copy=src.replace(name+'-'+code,device).replace('.html','-play.html');
        expected.push(copy);
        assert.deepEqual(readFileSync(join(root,label,copy)),readFileSync(join(parent,src)));
      }
    }
    assert.deepEqual(readdirSync(join(root,label)).sort(),expected.sort());
    for (const [view,file] of Object.entries(views)) {
      assert.deepEqual(readFileSync(join(root,label,view+'.png')),readFileSync(join(parent,file)));
    }
  }
}

test('scroll samples cover short pages, overlap and include the actual end within a budget',()=>{
  assert.deepEqual(stops(500,844),[0]);
  assert.deepEqual(stops(845,844),[0,1]);
  const full=stops(8978,844);
  assert.equal(full[0],0);
  assert.equal(full.at(-1),8978-844);
  assert.ok(full.every((v,i)=>!i || v>full[i-1] && v-full[i-1]<=676));
  const long=stops(100000,900);
  assert.equal(long.length,24);
  assert.equal(long.at(-1),99100);
});

test('free roughs capture the full sheet without qualifying as opening pairs',t=>{
  const dir=workspace(t);
  const proof=render(dir,'roughs',start+'<div style="height:1190px">Caffè · À bientôt</div>'+
    '<script>document.documentElement.dataset.direction=document.querySelector("div").textContent</script>');
  assert.equal(proof.direction,'Caffè · À bientôt');
  assert.deepEqual(size(proof.roughs.png),[1440,1190]);
  assert.equal(proof.roughs.width,1440);
  assert.equal(proof.roughs.height,1190);
  assert.match(proof.roughs.sha256,/^[a-f0-9]{64}$/);
  assert.deepEqual(proof.artboards,{});
  assert.equal(proof.critiqueKey,undefined);
  assert.equal(proof.comparison,undefined);
  assert.throws(()=>render(dir,'sketchboard',start+'Free studies'),err=>/Expected exactly once/.test(err.stderr));
});

test('responsive directions produce six openings and isolated full pages, including the view beyond the fold',t=>{
  const dir=workspace(t);
  const first=study('a','North').replace('data-study-focus','data-study-focus data-qa-scene');
  const animated=`<style>@media(prefers-reduced-motion:no-preference){
    [data-qa-scene]::after{content:"unfold";display:block;transform:translateY(var(--shift,0px))}
    }</style><script>onscroll=()=>document.querySelector('[data-qa-scene]').style.setProperty('--shift',scrollY/25+'px')</script>`;
  const data=render(dir,'directions',start+first+study('b','East')+study('c','South','Last')+animated);
  assert.equal(Object.keys(data.artboards).length,6);
  assert.equal(Object.keys(data.studies).length,6);
  checkCritique(data,['a','b','c'],false);
  assert.equal(data.laterPairs.length,12);
  assert.ok(size(data.glance)[1]>600);
  assert.deepEqual(data.journeys,['phone-journeys.png','desktop-journeys.png']);
  for(const name of data.journeys){
    const [w,h]=size(join(dirname(data.comparison),name));
    assert.ok(w>750 && h>900);
  }
  assert.equal(data.interfaceProofs.length,4);
  assert.match(data.interfaceNotes.join(),/main controls share/);
  assert.ok(data.studies['a-m'].interface.roles.title.family);
  for(const name of data.interfaceProofs)assert.ok(size(join(dirname(data.comparison),name))[0]>900);
  for(const path of data.laterPairs) assert.ok(size(join(dirname(data.comparison),path))[1]>300);
  assert.equal(data.skillVersion,JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version);
  assert.equal(data.skill,'atelier-'+data.skillVersion.split('.')[0]);
  assert.equal(data.artboards['concept-c'].firstScreen.headline,'South');
  assert.match(data.reviewNotes.join(),/All three titles and actions/);
  assert.equal(sharedFrame(data.artboards,'desktop'),true);
  data.artboards['concept-c'].firstScreen.action.box[0]+=300;
  assert.equal(sharedFrame(data.artboards,'desktop'),false);
  assert.equal(sharedFrame(data.artboards,'phone'),true);
  assert.deepEqual(size(data.artboards['concept-a-mobile'].png),[390,844]);
  assert.deepEqual(size(data.artboards['concept-b'].png),[1440,900]);
  assert.deepEqual(size(data.studies['b-m'].png),[390,1954]);
  assert.deepEqual(size(data.studies['a-d'].png),[1440,1800]);
  assert.deepEqual(size(data.studies['c-d'].focus.png),[1440,900]);
  assert.equal(data.studies['c-m'].reduced,true);
  assert.ok(data.studies['a-m'].focus.y>0);
  assert.match(data.reviewNotes.join(),/same focus frame/);
  assert.ok(size(data.continuations)[1]<size(data.pageComparison)[1]);
  assert.ok(existsSync(data.comparison) && existsSync(data.focusComparison));
});

test('concept critique accepts two or three opening pairs and keeps short screens at their real sizes',t=>{
  const dir=workspace(t);
  const challenge=readFileSync(join(import.meta.dirname,'../references/kite/heroes.html'),'utf8');
  const duel=render(dir,'heroes',challenge);
  assert.deepEqual(size(duel.comparison),[1016,960]);
  checkCritique(duel,['a','b'],true);
  assert.equal(size(duel.phoneLineup)[0],824);
  assert.ok(existsSync(duel.desktopLineup));
  assert.deepEqual(size(duel.compact['a-m'].png),[320,568]);
  assert.deepEqual(size(duel.compact['b-d'].png),[1280,720]);
  assert.equal(duel.artboards['concept-b'].firstScreen.headline,'Up in the air');
  assert.equal(Object.keys(duel.artboards).length,4);
  assert.equal(duel.pageComparison,undefined);
  assert.ok(existsSync(duel.shortComparison));
  assert.ok(size(duel.glance)[1]>400);
  const first=study('a','<em>East</em>').replace('<h1>','<small>ORIENTATION</small><h1>');
  const initial=render(dir,'heroes',start+first+study('b','North')+study('c','West'));
  for (const [view,w,h] of [['a-m',390,844],['a-d',1440,900]]) {
    const {file,frames}=initial.typeStudies[view], parent=dirname(initial.comparison);
    assert.ok(existsSync(join(parent,file)));
    assert.equal(frames.length,4);
    for(const frame of frames) assert.deepEqual(size(join(parent,frame)),[w,h]);
    const images=frames.map(frame=>readFileSync(join(parent,frame)).toString('base64'));
    assert.equal(new Set(images).size,4);
  }
  checkCritique(initial,['a','b','c'],true);
  assert.ok(size(initial.glance)[1]>size(duel.glance)[1]);
  assert.equal(Object.keys(initial.artboards).length,6);
  assert.deepEqual(size(initial.comparison),[1016,1430]);
  assert.ok(existsSync(duel.comparison));
  assert.throws(()=>render(dir,'heroes',start+study('b','No alternatives')),err=>/heroes.html needs/.test(err.stderr));
});

test('a single-screen challenge preserves the winner without duplicate votes',t=>{
  const dir=workspace(t);
  const two=start+study('a','East')+study('b','North');
  const challenger=view=>study('c','West').replace('<article','<article data-challenge="'+view+'"');
  for (const view of ['desktop','phone']) {
    const data=render(dir,'heroes',two+challenger(view));
    assert.deepEqual(data.challenge,{view,base:'a',variant:'c'});
    assert.equal(data.glance,undefined);
    for (const [format,suffix,short] of [['desktop','','-d'],['phone','-mobile','-m']]) {
      const fixed=format!==view;
      assert.equal(data.pairs.filter(f=>f.startsWith('pairs/'+format)).length,fixed?1:3);
      for (const [records,prefix,end] of [[data.artboards,'concept-',suffix],[data.compact,'',short]]) {
        const prior=records[prefix+'a'+end],trial=records[prefix+'c'+end];
        assert.equal(prior.sha256===trial.sha256,fixed);
        assert.equal(trial.inheritedFrom,fixed?'a':undefined);
        assert.ok(existsSync(trial.png) && trial.png!==prior.png);
      }
    }
  }
  assert.throws(()=>render(dir,'heroes',two+challenger('bad')),err=>/Use data-challenge/.test(err.stderr));
  assert.throws(()=>render(dir,'heroes',two+challenger('desktop').replace('West','East')),err=>/identical rendering/.test(err.stderr));
});

test('a visual edit can isolate a single responsive view, with no fabricated continuation',t=>{
  const dir=workspace(t);
  const data=render(dir,'sequence',start+'<article data-sequence="one"><p data-study-focus>Only view</p></article>');
  assert.equal(data.continuations,undefined);
  assert.equal(data.critiqueKey,undefined);
  assert.deepEqual(size(data.artboards['one-m'].png),[390,844]);
  assert.equal(data.artboards['one-d'].focus.y,0);
  assert.ok(existsSync(data.comparison));
});

test('bad names, missing focus and unqualified responsive openings cannot produce a successful study',t=>{
  const dir=workspace(t);
  for (const [name,markup,reason] of [
    ['sequence',study('../escape','A'),/unique data-sequence/],
    ['sequence',study('a','A')+study('a','B'),/unique data-sequence/],
    ['sequence',study('a','A').replace('data-study-focus',''),/one visible decision/],
    ['sequence',study('a','A').replace('<footer>','<footer data-study-focus>'),/one visible decision/],
    ['directions',study('a','A'),/three sibling/],
    ['directions',study('a','A')+study('b','A')+study('c','C').replace('data-hero-cta',''),/identical rendering/]
  ]) {
    assert.throws(()=>render(dir,name,start+markup),error=>{
      assert.match(error.stderr,reason);
      if (reason.source==='identical rendering') {
        assert.match(error.stderr,/Missing or hidden \[data-hero-cta\]/);
        const run=dirname(error.stdout.match(/Rendered concept-a .* -> (.+)/)[1]);
        assert.equal(existsSync(join(run,'comparison.png')),false);
        assert.equal(existsSync(join(run,'redlines.json')),false);
      }
      return true;
    });
  }
});

test('a clean overview returns to the origin and leaves sticky layers, skip link and smooth CSS untouched',async t=>{
  const dir=workspace(t), browser=await launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,reducedMotion:'reduce'});
  await page.setContent(start+'<a href="#end" style="position:absolute;left:-600px">Skip</a>'+
    '<nav style="position:sticky;top:0;background:teal;height:100px">Menu</nav>'+
    '<main style="height:2400px">Gallery</main><footer id="end">End</footer>');
  const before=await page.screenshot({fullPage:true});
  await page.evaluate(()=>scrollTo({top:1630,behavior:'instant'}));
  const file=join(dir,'flat.png');
  const info=await overview(page,file);
  assert.equal(info.reduced,true);
  assert.equal(info.top,0);
  assert.equal(info.left,0);
  assert.equal(info.viewportHeight,844);
  assert.ok(before.equals(readFileSync(file)));
  assert.deepEqual(await page.evaluate(()=>[
    getComputedStyle(document.documentElement).scrollBehavior,
    getComputedStyle(document.querySelector('nav')).position,
    document.activeElement.tagName]),['smooth','sticky','BODY']);
});

test('ordered frames surface a narrow crop, long section and unrelated route as review notes',async t=>{
  const dir=workspace(t), browser=await launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const svg=encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="blue"/></svg>');
  const image='<img style="width:300px;height:60px;object-fit:cover" src="data:image/svg+xml,'+svg+'">';
  await page.setContent(start+'<main><a href="#visit" data-hero-cta>Visit</a>'+
    '<section style="height:2650px"><h2>All works</h2>'+image+'<div hidden>'+image+'</div>'+
    '<button data-qa-flow>Swap</button></section></main><footer id="visit">Visit</footer>');
  const run=await sequence(page,dir,'m');
  assert.equal(run.frames[0].y,0);
  assert.equal(run.frames[0].crops.length,1);
  assert.equal(run.frames[0].crops[0].retained,20);
  assert.deepEqual(run.frames[0].headings,['All works']);
  assert.ok(run.frames.every(f=>existsSync(join(dir,f.file))));
  assert.ok(existsSync(join(dir,run.contact)));
  assert.equal(run.frames.at(-1).y+844,run.frames.at(-1).height);
  assert.equal(run.notes.filter(x=>x.includes('crop retains')).length,1);
  assert.match(run.notes.join(),/outside the tested flow/);
  assert.match(run.notes.join(),/All works spans/);
  assert.equal(await page.evaluate(()=>scrollY),0);
});

test('artwork removal preserves layout and finds shared type and controls through aliases and minor edits',async t=>{
  const dir=workspace(t);
  const browser=await launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.setContent(start+'<h1>Different names</h1><a style="background:blue;border-radius:4px" data-hero-cta>Book now <svg width="12" height="12"></svg></a><svg width="380" height="300"><rect width="380" height="300" fill="red"/></svg>');
  await overview(page,join(dir,'a.png'));
  const box=()=>page.locator('a').boundingBox();
  const before=await box();
  const proof=await interfaceProof(page,dir,'a');
  assert.equal(proof.removed,1);
  assert.ok(proof.roles.title.renderedFamily);
  assert.ok(proof.roles.action.trailingMark);
  assert.deepEqual(await box(),before);
  assert.equal(await page.locator('body>svg').evaluate(el=>getComputedStyle(el).opacity),'1');
  assert.notDeepEqual(readFileSync(join(dir,'a-interface.png')),await page.screenshot());
  const rival=structuredClone(proof);
  rival.roles.title.family='Alias';
  Object.assign(rival.roles.action,{trailingMark:false,radius:'6px',border:'solid'});
  const other=structuredClone(proof);
  other.roles.title.renderedFamily='Unrelated';
  const notes=sharedChoices([other,rival,proof]).join();
  assert.match(notes,/Display family/);
  assert.match(notes,/main controls share/);
  other.roles.action.radius='999px';
  assert.doesNotMatch(sharedChoices([other,rival,proof]).join(),/main controls share/);
});

test('interface prompts describe visible controls and broad grounds without vetoing an opening',async t=>{
  const browser=await launch({headless:true});
  t.after(()=>browser.close());
  const p=await browser.newPage({viewport:{width:390,height:844}});
  await p.setContent(start+'<style>body{background:#ffefd1}.round{border-radius:999px;background:red;width:190px;height:48px}</style>'+
    '<button class="round" data-hero-cta>Pick a time</button><button class="round" hidden>Closed</button>'+
    '<div style="width:48px" class="round">X</div><div style="margin-top:1000px" class="round">Later</div>');
  const info=await p.evaluate(interfaceDetails);
  assert.deepEqual(info.pills,[{primary:true,label:'Pick a time'}]);
  assert.equal(info.warmGround,'#ffefd1');
  const notes=editPrompts({'a.png':info,'b.png':info});
  assert.equal(notes.length,2);
  assert.match(notes.join(),/Pick a time/);
  assert.match(notes.join(),/occur together/);
  const split=editPrompts({a:{...info,pills:[]},b:{...info,warmGround:null}});
  assert.doesNotMatch(split.join(),/occur together/);
  await p.addStyleTag({content:'body{background:white}.round{border-radius:3px}aside{background:#ffefd1;height:100px}'});
  await p.evaluate(()=>document.body.prepend(document.createElement('aside')));
  assert.deepEqual(editPrompts({next:await p.evaluate(interfaceDetails)}),[]);
  await p.addStyleTag({content:'body{background:oklch(96% 0.03 85)}'});
  assert.ok((await p.evaluate(interfaceDetails)).warmGround);
});

test('the earlier opening sits beside the live one at equal CSS scale outside blind evidence',async t=>{
  const dir=workspace(t);
  const browser=await launch({headless:true});
  t.after(()=>browser.close());
  const src=join(dir,'prior'), current=join(dir,'evidence');
  mkdirSync(src);mkdirSync(current);
  for (const [view,file,width,height] of [['phone','mhero',390,844],['desktop','dhero',1440,900]]) {
    const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:2});
    await p.setContent('<h1>Reference</h1>');
    await p.screenshot({path:join(src,view+'.png')});
    await p.setContent('<h1>Live</h1>');
    await p.screenshot({path:join(current,file+'.png'),scale:'css'});
    await p.close();
  }
  copyFileSync(join(src,'phone.png'),join(src,'phone-focus.png'));
  copyFileSync(join(src,'desktop.png'),join(src,'desktop-end.png'));
  copyFileSync(join(current,'mhero.png'),join(current,'m-focus.png'));
  copyFileSync(join(current,'dhero.png'),join(current,'d-end.png'));
  copyFileSync(join(current,'mhero.png'),join(current,'m-scene-1-reveal.png'));
  const warnings=[];
  assert.deepEqual(await compareOpening(browser,src,dir,warnings),['phone.png','desktop.png','phone-focus.png','desktop-end.png']);
  assert.match(warnings.join(),/Missing reference phone-scene-1-reveal/);
  rmSync(join(current,'m-scene-1-reveal.png'));
  assert.deepEqual(readdirSync(current).sort(),['d-end.png','dhero.png','m-focus.png','mhero.png']);
  assert.equal(size(join(dir,'opening-review','phone.png'))[0],824);
  assert.equal(size(join(dir,'opening-review','desktop.png'))[0],2924);
  copyFileSync(join(src,'phone.png'),join(src,'short.png'));
  await assert.rejects(()=>compareOpening(browser,src,dir),/320×568/);
  await assert.rejects(()=>compareOpening(browser,join(dir,'no-such-proof'),dir),/numbered critique/);
});

test('a changing action can lose its label on hover or after touch',async t=>{
  const browser=await launch({headless:true});
  t.after(()=>browser.close());
  for (const touch of [false,true]) {
    const p=await browser.newPage({isMobile:touch,hasTouch:touch});
    await p.setContent('<style>button{color:navy;background:white}button:hover,button[aria-pressed=true]{background:navy}</style>'+
      '<button onclick="this.setAttribute(\'aria-pressed\',\'true\')"><span>See both</span></button>');
    const control=p.locator('button');
    assert.equal(await control.evaluateAll(lostLabel),undefined);
    if (touch) await control.tap();
    else await control.hover();
    assert.equal(await control.evaluateAll(lostLabel),'See both');
    await control.evaluate(el=>el.style.background='linear-gradient(red, navy)');
    assert.equal(await control.evaluate(lostLabel),undefined);
    await control.evaluate(el=>el.style.background='white');
    assert.equal(await control.evaluateAll(lostLabel),undefined);
    await control.evaluate(el=>el.remove());
    assert.equal(await control.evaluateAll(lostLabel),undefined);
    await p.close();
  }
});

test('a set of three compares every unordered pair exactly once with equal left and right exposure',()=>{
  const keys=['01','02','03'], pairs=pairOrder(keys);
  for(const side of [0,1]) assert.deepEqual(pairs.map(r=>r[side]).sort(),keys);
  assert.deepEqual(pairs.map(r=>[...r].sort().join()).sort(),['01,02','01,03','02,03']);
  assert.deepEqual(pairOrder(['02','01']),[['02','01']]);
  assert.throws(()=>pairOrder(['01']),/two or three/);
});

test('a repairable opening stays visible for critique without passing the technical review',t=>{
  const dir=workspace(t);
  const html=start+study('a','East')+study('b','North').replace('data-hero-cta','');
  assert.throws(()=>render(dir,'heroes',html),error=>{
    assert.match(error.stderr,/Missing or hidden/);
    const run=dirname(error.stdout.match(/Rendered concept-a .* -> (.+)/)[1]);
    const file=JSON.parse(readFileSync(join(run,'repair.json')));
    assert.equal(file.passed,false);
    assert.deepEqual(Object.values(file.critiqueKey).sort(),['a','b']);
    assert.ok(existsSync(join(run,'repair-pairs','phone-1.png')));
    assert.ok(existsSync(join(run,'repair-pairs','desktop-1.png')));
    for (const name of ['comparison.png','redlines.json','pairs']) assert.equal(existsSync(join(run,name)),false);
    return true;
  });
});

test('colour studies compare the same frame, leave compact views intact and stay outside voting',t=>{
  const dir=workspace(t);
  const html=start+study('a','East')+study('b','North');
  const normal=render(dir,'heroes',html);
  const alt=render(dir,'heroes',html+'<style media="not all" data-palette="a">header{background:#ffde40;color:#141418}</style>');
  assert.deepEqual(Object.keys(alt.colourStudies).sort(),['a-d','a-m']);
  for (const [k,v] of Object.entries(alt.colourStudies)) {
    const board='concept-a'+(k==='a-m'?'-mobile':'');
    const folder=dirname(alt.artboards[board].png);
    assert.deepEqual(size(join(folder,v.sample)),[v.width,v.height]);
    assert.ok(size(join(folder,v.file))[1]>500);
    assert.equal(v.changedLayout,false);
    assert.equal(v.identical,false);
    assert.equal(normal.artboards[board].sha256,alt.artboards[board].sha256);
    assert.equal(normal.compact[k].sha256,alt.compact[k].sha256);
  }
  assert.equal(alt.pairs.length,2);
  assert.equal(normal.colourStudies,undefined);
  assert.deepEqual(Object.keys(alt.critiqueKey),['01','02']);
});

test('colour comparisons flag reflow or no visual change without rejecting the opening',t=>{
  const doc=start+study('a','East')+study('b','North')+
    '<style media="not all" data-palette="a">@media(min-width:800px){h1{padding-top:18px}}</style>';
  const result=render(workspace(t),'heroes',doc);
  assert.ok(result.colourStudies['a-d'].changedLayout);
  assert.ok(result.colourStudies['a-m'].identical);
  assert.match(result.reviewNotes.join(),/layout moved/);
  assert.match(result.reviewNotes.join(),/no visible colour change/);
});

test('control proof follows the same pixels on a 2x phone without replaying the choice', async t=>{
  const dir=workspace(t);
  const browser=await launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1">
  <style>body{margin:0}button{position:absolute;top:380px;left:160px;width:70px;height:48px;background:blue;border:0}
    button[aria-pressed=true]{background:red}output{position:absolute;top:460px;left:120px;width:150px;height:60px}</style>
  <div data-qa-flow><button data-qa-action aria-label="Toggle" aria-pressed="false"></button>
  <output data-artifact-target>Off</output></div>`);
  await page.evaluate(()=>{
    let count=0;
    document.querySelector('button').onclick=e=>{
      document.body.dataset.count=String(++count);
      e.currentTarget.setAttribute('aria-pressed',String(count%2===1));
      document.querySelector('output').textContent=count%2?'On':'Off';
    };
  });
  const {exercise}=await import('./lib/interaction.mjs');
  await exercise(page,dir,'mobile');
  assert.equal(await page.locator('body').getAttribute('data-count'),'2');
  const file=join(dir,'control-mobile.png');
  assert.deepEqual(size(file),[1348,172]);
  const colours=await page.evaluate(async src=>{
    const im=new Image();
    im.src=src;
    await im.decode();
    const canvas=document.createElement('canvas');
    canvas.width=im.width; canvas.height=im.height;
    const c=canvas.getContext('2d');
    c.drawImage(im,0,0);
    return [0,1,2,3,4].map(i=>[...c.getImageData(138+i*268,101,1,1).data].slice(0,3));
  },'data:image/png;base64,'+readFileSync(file).toString('base64'));
  const blue=[0,0,255],red=[255,0,0];
  assert.deepEqual(colours,[blue,red,red,red,blue]);
});

test('opening notes distinguish a shared type decision from repeated viewports',async t=>{
  const browser=await launch();
  t.after(()=>browser.close());
  const p=await browser.newPage({viewport:{width:390,height:844}});
  await p.setContent(start+'<style>small{text-transform:uppercase}h1{font:42px Georgia}span{font-style:italic}</style>'+
    '<small>Spring programme</small><h1>Concerts <span>in May</span></h1><h1 hidden>Hidden</h1>');
  const sample=await p.evaluate(interfaceDetails);
  assert.equal(sample.headings.length,1);
  assert.equal(sample.headings[0].italic,true);
  assert.equal(sample.headings[0].kicker,'SPRING PROGRAMME');
  const pair={'concept-a':sample,'concept-b':sample,'concept-a-mobile':sample};
  assert.equal(editPrompts(pair).length,2);
  assert.equal(editPrompts({...pair,'concept-c':sample}).length,3);
  const different=structuredClone(sample);
  different.headings[0].renderedFamily='Distinct face behind the same CSS alias';
  assert.equal(editPrompts({...pair,'concept-c':different}).length,2);
  await p.addStyleTag({content:'small{display:none}span{font-style:normal}h1{font-weight:700}'});
  const edited=await p.evaluate(interfaceDetails);
  assert.equal(editPrompts({...pair,'concept-c':edited}).length,2);
  assert.deepEqual(editPrompts({live:edited}),[]);
});
