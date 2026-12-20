import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {crc32} from 'node:zlib';
import {PNG} from 'pngjs';
import {compareOpenings, proof, staticFile} from './proof.mjs';
import {shortlist} from './shortlist.mjs';
import {launch} from './lib/pw.mjs';

function project(t) {
  const root = mkdtempSync(join(tmpdir(),'atelier-proof-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  return root;
}

const head = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
const style = '<style>body{margin:0} header,section,footer{box-sizing:border-box;height:100vh;padding:24px}button,a{display:inline-block;padding:16px}</style>';
const page = head + style + `
  <header><h1>Lift</h1><a href="#ticket" data-hero-cta>Choose a level</a></header>
  <section id="ticket" data-qa-flow>
    <button data-qa-action>Go up</button><h2 data-qa-result>Ground</h2>
  </section>
  <footer><h2>Ground floor</h2></footer>`;
const script = `
  document.querySelector('button').onclick=()=>{
    document.querySelector('[data-qa-result]').textContent='First';
    document.querySelector('footer h2').textContent='First floor';
  }`;

test('static origin resolves nested pages, denies traversal and linked files',t => {
  const root = project(t), site = join(root,'site');
  mkdirSync(join(site,'room 1'),{recursive:true});
  const index = join(site,'room 1','index.html');
  writeFileSync(index,'test');
  writeFileSync(join(root,'other'),'outside');
  symlinkSync(join(root,'other'),join(site,'leak'));
  assert.equal(staticFile(site,'/room%201/'),index);
  for (const path of ['/../other','/%2e%2e%2fother','/leak','/room%201/missing','/%xx'])
    assert.throws(() => staticFile(site,path));
});

test('proof rejects a linked ancestor before creating output folders',async t=>{
  const site=project(t), outside=project(t);
  writeFileSync(join(site,'index.html'),page);
  symlinkSync(outside,join(site,'_work'));
  await assert.rejects(proof(site),/linked proof directory/);
  assert.deepEqual(readdirSync(outside),[]);
});

test('a rival with a different scale can still repeat the same detached split',()=>{
  const desktop=n=>({split:{copy:n===630?'left':'right',visual:'img'},
    frames:{open:{composition:{width:1440,marks:{media:[[730,0,n,300]]}}}}});
  const a={desktop:desktop(630)}, b={desktop:desktop(510)};
  assert.match(compareOpenings(a,b)[0],/Both openings/);
  b.desktop.split=null;
  assert.deepEqual(compareOpenings(a,b),[]);
});

test('independent openings resolve the same asset path against different roots',async t=>{
  const site=project(t), rival=project(t);
  const html=head.replace('<meta charset="utf-8">','')+style+
    '<header><h1>£8 – </h1></header><script type="module" src="/open.mjs"></script>';
  for (const [root,title] of [[site,'Lift'],[rival,'Stairs']]) {
    writeFileSync(join(root,'index.html'),html);
    writeFileSync(join(root,'open.mjs'),`document.querySelector("h1").textContent+="${title}"`);
  }
  const {report}=await proof(site,{trial:rival,openings:true});
  assert.equal(report.trial,'site');
  for (const device of ['short','phone','desktop']) {
    assert.deepEqual(report.views.live[device].frames.open.headings,['£8 – Lift']);
    assert.deepEqual(report.views.rival[device].frames.open.headings,['£8 – Stairs']);
    assert.deepEqual(report.views.rival[device].errors,[]);
    assert.deepEqual(report.views.rival[device].openingIssues,[]);
    assert.match(report.views.rival[device].notes.join(), /Primary action unverified/);
  }
  assert.ok(report.comparison.every(line=>!line.includes('before voting')));
  assert.deepEqual(readdirSync(rival).sort(),['index.html','open.mjs']);
});

test('a blind shortlist carries only opening pixels, keeps a private key and refuses a partial field',async t=>{
  const site=project(t), rival=project(t), out=project(t);
  const marker=Buffer.from('PRIVATE-PROVENANCE');
  // A real ancillary PNG chunk, just before IEND.
  const text=Buffer.from('tEXtAuthor\0'+marker);
  const metadata=Buffer.alloc(text.length+8);
  metadata.writeUInt32BE(text.length-4,0);
  text.copy(metadata,4);
  metadata.writeUInt32BE(crc32(text),text.length+4);
  for (const [source,colour] of [[site,17],[rival,230]]) {
    writeFileSync(join(source,'choices.json'),'[]');
    writeFileSync(join(source,'desktop-end.png'),'discard this');
    for (const [name,width,height] of [['short',320,568],['phone',390,844],['desktop',1440,900]]) {
      const picture=new PNG({width,height});
      picture.data.fill(colour);
      const png=PNG.sync.write(picture);
      writeFileSync(join(source,name+'.png'),Buffer.concat([png.subarray(0,-12),metadata,png.subarray(-12)]));
    }
  }
  const {dir,blind}=await shortlist([site,rival],out);
  assert.deepEqual(readdirSync(blind).sort(),['A','B','READ-ME.md','glance.png']);
  const key=JSON.parse(readFileSync(join(dir,'key.json')));
  assert.deepEqual(Object.values(key).sort(),[site,rival].sort());
  for (const label of ['A','B']) {
    assert.deepEqual(readdirSync(join(blind,label)).sort(),['desktop.png','phone.png','short.png']);
    for (const name of ['desktop','phone','short']) {
      const bytes=readFileSync(join(blind,label,name+'.png'));
      assert.equal(bytes.includes(marker),false);
      assert.equal(PNG.sync.read(bytes).data[0],key[label]===site?17:230);
      assert.ok(readFileSync(join(key[label],name+'.png')).includes(marker));
    }
  }
  await assert.rejects(shortlist([site,site],out),/different opening/);
  await assert.rejects(shortlist([site],out),/Usage/);
  const missing=join(rival,'phone.png');
  rmSync(missing);
  symlinkSync(join(site,'phone.png'),missing);
  await assert.rejects(shortlist([site,rival],out),/invalid opening/);
  assert.equal(readdirSync(out).length,1);
});

test('opening studies avoid controls, preserve the actual rival and reject an invalid reference',async t=>{
  const site=project(t),trial=join(site,'edit.css');
  writeFileSync(join(site,'index.html'),page+'<script>'+script+'</script>');
  writeFileSync(trial,'header{background:#ffe000}');
  const first=await proof(site,{trial,openings:true});
  assert.equal(first.report.trial,'css');
  assert.equal(first.report.preservation,null);
  assert.equal(first.report.comparison.length,3);
  assert.ok(first.report.comparison.every(s=>s.includes('Same visible geometry')));
  const reference=join(first.dir,'rival');
  const original=readFileSync(join(reference,'phone.png'));
  assert.equal(first.report.openingsOnly,true);
  for (const views of Object.values(first.report.views)) {
    for (const view of Object.values(views)) assert.deepEqual(Object.keys(view.frames),['open']);
  }
  assert.ok(existsSync(join(first.dir,'openings.png')));
  const glance=PNG.sync.read(readFileSync(join(first.dir,'glance.png')));
  // Both sources appear in the same order, in colour and soft monochrome.
  // Sample inside each phone, desktop and short frame, away from text.
  const pixel=(x,y)=>[...glance.data.subarray(4*(y*glance.width+x),4*(y*glance.width+x)+3)];
  for (const x of [56,245,459]) {
    assert.deepEqual(pixel(x,150),[255,255,255]);
    assert.deepEqual(pixel(x,350),[255,224,0]);
    const [r,g,b]=pixel(x+507,350);
    assert.ok(r===g && r===b && r>100 && r<250);
  }
  const structure=PNG.sync.read(readFileSync(join(first.dir,'structure.png')));
  assert.deepEqual([structure.width,structure.height],[596,454]);
  writeFileSync(trial,'header{background:blue}');
  const next=await proof(site,{against:reference});
  assert.deepEqual(next.report.preservation.matches,{phone:false,desktop:false,short:false});
  assert.match(next.report.preservation.summary, /Inspect changed frames/);
  assert.equal(next.report.reference,'reference');
  assert.ok(existsSync(join(next.dir,'compare.html')));
  assert.deepEqual(readFileSync(join(next.dir,'reference/phone.png')),original);
  assert.deepEqual(readFileSync(join(reference,'phone.png')),original);
  assert.notDeepEqual(readFileSync(join(next.dir,'live/phone.png')),original);
  assert.ok(existsSync(join(next.dir,'openings.png')));
  const updated=PNG.sync.read(readFileSync(join(next.dir,'glance.png')));
  assert.equal(updated.height,glance.height);
  assert.equal(updated.width,glance.width);
  assert.deepEqual([...updated.data.subarray(4*(150*updated.width+56),4*(150*updated.width+56)+3)],[255,224,0]);
  assert.deepEqual(next.report.views.live.phone.frames.end.headings,['First floor']);
  await assert.rejects(proof(site,{against:site}),/Missing or invalid opening/);
  writeFileSync(join(site,'phone.png'),readFileSync(join(reference,'desktop.png')));
  await assert.rejects(proof(site,{against:site}),/Expected 390×844/);
});

test('opening comparison stays offline and aligns the preserved frames at every size',async t=>{
  const site=project(t), trial=join(site,'edit.css');
  writeFileSync(join(site,'index.html'),page);
  writeFileSync(trial,'header{color:navy}');
  const browser=await launch();
  t.after(()=>browser.close());
  const first=await proof(site,{browser,openings:true});
  assert.ok(!existsSync(join(first.dir,'compare.html')));
  writeFileSync(join(site,'index.html'),readFileSync(join(site,'index.html'),'utf8')+
    '<style>@media(max-width:350px){header{background:#ace!important}}</style>');
  const last=await proof(site,{browser,openings:true,trial,against:join(first.dir,'live')});
  assert.deepEqual(last.report.preservation.matches,{phone:true,desktop:true,short:false});
  assert.match(last.report.preservation.summary,/phone, desktop · Inspect changed frames on short/);
  const triple=PNG.sync.read(readFileSync(join(last.dir,'glance.png')));
  const single=PNG.sync.read(readFileSync(join(first.dir,'glance.png')));
  assert.equal(single.width,triple.width);
  assert.ok(triple.height>2.5*single.height);
  const tab=await browser.newPage();
  const requests=[];
  tab.on('request',req=>requests.push(req.url()));
  await tab.goto(pathToFileURL(join(last.dir,'compare.html')).href);
  assert.equal(await tab.inputValue('#source'),'reference');
  for (const [device,width,height] of [['short',320,568],['desktop',1440,900],['phone',390,844]]) {
    await tab.setViewportSize({width,height});
    await tab.selectOption('#device',device);
    await tab.selectOption('#source',device==='phone'?'rival':'reference');
    const [left,right]=await tab.evaluate(()=>Promise.all(['left','right'].map(async id=>{
      const el=document.getElementById(id);
      await el.decode();
      const r=el.getBoundingClientRect();
      return [r.x,r.y,r.width,r.height,el.naturalWidth,el.naturalHeight];
    })));
    assert.deepEqual(left,right);
    assert.deepEqual(left.slice(4),[width,height]);
    assert.ok(left[2]>0 && left[2]<=width);
    assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  assert.equal(await tab.getAttribute('#left','src'),'rival/phone.png');
  await tab.locator('#cut').press('Home');
  assert.equal(await tab.locator('#view').evaluate(el=>el.style.getPropertyValue('--cut')),'0%');
  await tab.locator('#cut').press('End');
  assert.equal(await tab.locator('#view').evaluate(el=>el.style.getPropertyValue('--cut')),'100%');
  assert.ok(requests.length && requests.every(r=>r.startsWith('file:')));
});

test('a marked primary choice starts in place and retains the correct phone view',async t=>{
  const site=project(t);
  writeFileSync(join(site,'index.html'),head+style+`
    <header data-qa-flow>
      <h1>Lift</h1>
      <button data-qa-action>Stay</button>
      <button data-qa-action data-hero-cta>Go up</button>
      <h2 data-qa-result>Ground</h2>
    </header>
    <section data-study-focus><h2>Lobby</h2></section>
    <footer><h2>Ground floor</h2></footer>
    <script>${script.replace("'button'","'[data-hero-cta]'")}</script>`);
  const trial=join(site,'rival.css');
  writeFileSync(trial,'button{display:none}');
  const {dir,report}=await proof(site,{trial});
  const {frames}=report.views.live.phone;
  assert.equal(frames.focus,undefined);
  assert.equal(frames.choice.y,0);
  assert.deepEqual(frames.choice.headings,['Lift','First']);
  assert.deepEqual(frames.end.headings,['First floor']);
  assert.equal(report.views.rival.phone.frames.choice,undefined);
  assert.ok(report.comparison.some(line=>line.includes('Inspect rival before voting')));
  assert.match(report.views.rival.phone.openingIssues.join(),/Missing or hidden/);
  assert.ok(existsSync(join(dir,'live-phone.png')));
  assert.ok(existsSync(join(dir,'rival-phone.png')));
  assert.ok(!existsSync(join(dir,'phone.png')));
});

test('a completed correction can retire its action without losing the visible result',async t=>{
  const site=project(t);
  writeFileSync(join(site,'index.html'),page+`
    <section data-qa-flow>
      <button data-qa-action>Another job</button><span data-qa-result>Pending</span>
    </section>
    <script>
      document.querySelector('button').onclick=e=>{
        e.target.closest('section').innerHTML='<h2 data-qa-result>Corrected</h2>';
      };
    </script>`);
  const {report}=await proof(site);
  for (const device of ['phone','desktop']) {
    const visit=report.views.live[device];
    assert.deepEqual(visit.frames.choice.headings,['Corrected']);
    assert.equal(visit.resultVisible,true);
  }
});

test('proof follows a real tap, carries the selection to the end and isolates trial CSS',async t => {
  const site = project(t), trial = join(site,'experiment.css');
  const source = page + '<script type="module" src="/code.mjs?id=5"></script>';
  writeFileSync(join(site,'index.html'),source);
  writeFileSync(join(site,'code.mjs'),script);
  writeFileSync(trial,'header{background:rgb(8 99 114)}');
  const {dir,report} = await proof(site,{trial});
  for (const variant of ['live','rival']) {
    const data = report.views[variant];
    for (const device of ['phone','desktop']) {
      const {frames,errors,resultVisible} = data[device];
      assert.deepEqual(errors,[]);
      assert.equal(frames.focus.y,data[device].height);
      assert.deepEqual(frames.focus.headings,['Ground']);
      assert.deepEqual(frames.choice.headings,['First']);
      assert.deepEqual(frames.end.headings,['First floor']);
      assert.equal(resultVisible,true);
    }
    const png = PNG.sync.read(readFileSync(join(dir,variant,'short.png')));
    assert.deepEqual([png.width,png.height],[320,568]);
    assert.deepEqual([...png.data.slice(0,3)],variant==='live'?[255,255,255]:[8,99,114]);
    for (const name of ['phone.png','desktop.png','short.png']) assert.ok(existsSync(join(dir,name)));
  }
  assert.equal(JSON.parse(readFileSync(join(dir,'proof.json'))).visualReview,'pending');
  const {marks} = report.views.live.phone.frames.open.composition;
  assert.ok(marks.display.length && marks.control.length);
  assert.deepEqual(report.views.live.phone.frames.open.composition,report.views.rival.phone.frames.open.composition);
  assert.ok(existsSync(join(dir,'structure.png')));
  assert.equal(readFileSync(join(site,'index.html'),'utf8'),source);
  assert.equal(existsSync(join(site,'.qa')),false);
});

test('live app keeps the entry URL, blocks writes and does not follow a non-section link',async t => {
  const site = project(t), requests=[];
  const server = createServer((req,res) => {
    requests.push(req.method+' '+req.url);
    res.setHeader('content-type','text/html');
    res.end(head + style + `<header><h1>Join</h1><a data-hero-cta href="/delete">Next</a></header>
      <section data-study-focus><h2 id="slug"></h2></section>
      <script>
        document.querySelector('h2').textContent=location.search+location.hash;
        fetch('/write',{method:'POST'}).catch(()=>{});
      </script>`);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => server.close());
  const url = 'http://127.0.0.1:'+server.address().port+'/list?q=7#read';
  const {report} = await proof(site,{url});
  assert.deepEqual(requests,['GET /list?q=7','GET /list?q=7','GET /list?q=7']);
  const {notes,frames} = report.views.live.phone;
  assert.equal(frames.focus.label,'Later view');
  assert.ok(frames.focus.headings.includes('?q=7#read'));
  assert.ok(notes.includes('Blocked method'));
  assert.ok(notes.some(s=>s.includes('No marked choice')));
  assert.equal(frames.choice,undefined);
  await assert.rejects(proof(site,{url:'https://example.org/'}),/local HTTP/);
});

test('proof refuses submit actions and never replaces earlier visual evidence',async t => {
  const site = project(t);
  writeFileSync(join(site,'index.html'),page.replace('<button data-qa-action>','<form><button data-qa-action>')
    .replace('</button>','</button></form>'));
  const out=resolve(site,'_work','proofs');
  mkdirSync(out,{recursive:true});
  mkdirSync(join(out,'original'));
  await assert.rejects(proof(site),/Unsafe/);
  assert.ok(readdirSync(out).includes('original'));
});
