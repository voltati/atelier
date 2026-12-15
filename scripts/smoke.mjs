// End-to-end exercise against a temporary project outside the skill directory.
import assert from 'node:assert/strict';
import { skillVersion } from './lib/version.mjs';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'atelier site '));
const write = (name, content) => writeFileSync(join(dir,name), content);
const run = (name,...args) => execFileSync(process.execPath,[join(import.meta.dirname,name+'.mjs'),...args],{cwd:dir,stdio:'inherit'});
try {
  mkdirSync(join(dir,'css'));
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:,"><title>Field recordings</title><link rel="canonical" href="https://example.org/">
  <link rel="stylesheet" href="css/site.css"></head>
  <body><a href="#main" class="skip">Skip to content</a><main id="main">
  <section><h1>Field recordings</h1><p data-hero-detail>An archive of sounds from the harbour.</p>
  <a data-hero-cta href="#recordings">Browse recordings</a></section>
  <section id="recordings" data-study-focus><h2>Harbour</h2><p>Rope on a winch. Pier 4.</p></section>
  </main><footer>Archive</footer></body></html>`;
  write('index.html',page);
  write('404.html',page.replace('Field recordings','Page missing').replace('css/site.css','/css/site.css'));
  write('css/site.css',`:root{--ground:#fff;--ink:#121212}
  body{margin:0;background:var(--ground);color:var(--ink);font:18px/1.5 sans-serif}
  section,footer{padding:7vw}section{min-height:75svh}h1{font-size:clamp(2rem,8vw,9rem);line-height:1}
  a{display:inline-flex;align-items:center;padding:12px;background:#121212;color:white}
  .skip:not(:focus){position:absolute;left:-1000px}
  :focus-visible{outline:3px solid #933} @media(hover:hover) and (pointer:fine){a:hover{background:#841330}}
  @media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`);
  run('studio-qa','--dir',dir);
  write('index.html',page.replace('<p>Rope on a winch. Pier 4.</p>', `<div data-qa-flow>
    <details><summary data-qa-action style="padding:16px;cursor:pointer">Pier 4</summary>
    <p data-artifact-target>Rope on a winch.</p></details></div>`));
  run('publish',dir,'--preview','https://preview.example.org');
  run('studio-qa','--dir',dir,'--build','--draft','--against',join(dir,'.qa/qa-latest/evidence'));
  for (const view of ['phone','desktop','short','laptop','phone-focus','desktop-focus','phone-end','desktop-end']) {
    assert.ok(readFileSync(join(dir,'.qa/build-latest/opening-review',view+'.png')).length>1000);
  }
  for (const [phase, flow] of [['qa',false],['build',true]]) {
    const read = name => JSON.parse(readFileSync(join(dir,'.qa',phase+'-latest','evidence',name)));
    const manifest=read('manifest.json'), metrics=read('metrics.json');
    for (const input of ['mouse','mobile','keyboard'])
      assert.equal(manifest.files.includes('control-'+input+'.png'),flow);
    assert.equal(manifest.passed,true);
    assert.equal(manifest.skillVersion,skillVersion);
    assert.equal(manifest.skill,'atelier-'+manifest.skillVersion.split('.')[0]);
    assert.equal(metrics.skillVersion,skillVersion);
    for(const phase of ['rest','mid','active','return'])assert.ok(manifest.files.includes('hover-'+phase+'.png'));
    const report=JSON.parse(readFileSync(join(dir,'.qa',phase+'-latest','impeccable.json')));
    assert.ok(['clear','findings','unavailable'].includes(report.status));
    if (report.status!=='unavailable') assert.deepEqual(report.scans.map(s=>s.viewport),['1440x900','390x844']);
    assert.ok(!manifest.files.includes('impeccable.json'));
    assert.equal(manifest.visualReview,'pending');
    assert.equal(manifest.overviewMode,'reduced-motion');
    assert.equal(metrics.artifact.found,flow);
    for (const file of ['page-pair.png','landscape.png','continuations.png','m-interface.png','d-details.png'])
      assert.ok(manifest.files.includes(file));
    for (const device of ['m','d']) {
      const strip=metrics.sequences[device];
      assert.ok(manifest.files.includes(strip.contact));
      assert.ok(strip.frames.length>=2 && strip.frames.every(f=>manifest.files.includes(f.file)));
      assert.equal(metrics.overviews[device].top,0);
      assert.equal(metrics.overviews[device].reduced,true);
    }
  }
  // A script-rendered route. No index file, CSS tree or Atelier CTA marker.
  const app=join(dir,'running project');
  mkdirSync(app);
  const server=createServer((req,res)=>{
    if(req.url!=='/visit?lang=en') { res.writeHead(404); res.end(); return; }
    const route=page.replace('<link rel="stylesheet" href="css/site.css">',
      '<style>'+readFileSync(join(dir,'css/site.css'),'utf8')+'</style>')
      .replace(' data-hero-cta','').replace(' data-study-focus',' data-study-focus data-qa-scene')
      .replace('</body>', `<script>
        const title=document.querySelector('h2');
        title.textContent='Evening at the harbour';
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
          onscroll=()=>title.style.transform='translateY('+scrollY/25+'px)';
      </script></body>`);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    res.end(route);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const url='http://127.0.0.1:'+server.address().port+'/visit?lang=en';
    const result=await promisify(execFile)(process.execPath,[
      join(import.meta.dirname,'studio-qa.mjs'),'--url',url,'--draft','--require-scene'
    ],{cwd:app}).catch(error=>{console.error(error.stdout);throw error});
    assert.match(result.stdout,/SKIPPED · static design lint/);
    const evidence=join(app,'.qa/qa-latest/evidence');
    const manifest=JSON.parse(readFileSync(join(evidence,'manifest.json')));
    assert.equal(manifest.preview,true);
    assert.ok(manifest.passed && manifest.requireScene);
    for(const device of ['d','m'])assert.ok(manifest.files.includes(device+'-reduced.png'));
    for(const view of ['m','d']) for(const ext of ['.html','-reduced.png','-reveal.png','-active.png'])
      assert.ok(manifest.files.includes(view+'-scene-1'+ext));
  } finally {server.close();}
} finally { rmSync(dir,{recursive:true,force:true}); }
