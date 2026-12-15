import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync, readFileSync, renameSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
test('publisher',t=>{
  const dir=mkdtempSync(join(tmpdir(),'publish-test-'));
  t.after(()=>rmSync(dir,{recursive:true}));
  const site=join(dir,'site'), out=join(site,'dist'), sibling=join(dir,'other');
  const run=(...opts)=>execFileSync(process.execPath,[join(import.meta.dirname,'publish.mjs'),site,...opts],{stdio:'pipe'});
  const write=(f,v)=>writeFileSync(join(site,f),v);
  const read=f=>readFileSync(join(out,f),'utf8');
  mkdirSync(site); mkdirSync(sibling);
  write('../other/sentinel','safe');
  const html='<link rel="canonical" href="https://prod.invalid/"><link href="a.css">';
  write('index.html',html);
  for(const path of ['.','..',sibling,'../other','img','/']) assert.throws(()=>run('--out',path));
  symlinkSync(sibling,out); assert.throws(()=>run()); renameSync(out,join(dir,'link'));
  mkdirSync(out);write('dist/unrelated','safe');assert.throws(()=>run());
  assert.equal(read('unrelated'),'safe');renameSync(out,join(dir,'unowned'));
  mkdirSync(join(site,'css'));write('a.css','@import "css/b.css";');
  write('css/b.css','@import "c.css";');write('css/c.css','@import "b.css"; .a{background:url(needed.png)}');
  write('css/needed.png','yes');write('needed.png','wrong');
  write('extra.png','dynamic');write('.assets.json','["extra.png"]');
  write('_headers','/private/*\n  X-Robots-Tag: noindex\n');
  run('--assets',join(site,'.assets.json'),'--preview','https://preview.invalid');
  assert.match(read('_headers'),/\n\/\*\n  X-Robots-Tag: noindex/);
  assert.match(read('index.html'),/preview.invalid/);
  assert.equal(read('css/needed.png'),'yes'); assert.equal(read('extra.png'),'dynamic');
  assert(!existsSync(join(out,'needed.png')));
  run('--index','--zip');assert.equal(read('_headers'),'/private/*\n  X-Robots-Tag: noindex\n');
  write('.failure.cjs',`const fs=require('node:fs'), write=fs.writeFileSync;
    fs.writeFileSync=(path,...args)=>{if(String(path).endsWith('/build/index.html'))throw Error('simulated disk failure');return write(path,...args)};
    require('node:module').syncBuiltinESMExports();`);
  assert.throws(()=>execFileSync(process.execPath,['--require',join(site,'.failure.cjs'),join(import.meta.dirname,'publish.mjs'),site],{stdio:'pipe'}), /simulated disk failure/);
  assert.equal(read('index.html'),html);
  assert.equal(read('_headers'),'/private/*\n  X-Robots-Tag: noindex\n');
  write('_headers','/*\n  X-Robots-Tag: noindex');assert.throws(()=>run('--index'));
  write('index.html','');assert.throws(()=>run());assert.equal(read('index.html'),html);
  write('index.html',html);write('dist/manual','safe');assert.throws(()=>run());
  assert.equal(read('manual'),'safe');assert.equal(readFileSync(join(sibling,'sentinel'),'utf8'),'safe');
  assert.equal(readFileSync(join(site,'index.html'),'utf8'),html);
});

import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';

{
  const script=join(import.meta.dirname,'publish.mjs');
  function fixture(t) {
    const site=mkdtempSync(join(tmpdir(),'publish-fixture-'));
    t.after(()=>rmSync(site,{recursive:true,force:true}));
    for(const dir of ['img','css','js','fonts']) mkdirSync(join(site,dir));
    const write=(f,v)=>writeFileSync(join(site,f),v);
    const read=f=>readFileSync(join(site,'dist',f),'utf8');
    const run=(...opts)=>execFileSync(process.execPath,[script,site,...opts],{cwd:site,stdio:'pipe'});
    return {site,write,read,run};
  }

  test('HTML, CSS and explicit dynamic dependencies',t=>{
    const {site,write,read,run}=fixture(t);
    write('index.html',[
      '<link rel=stylesheet href=css/main.css><img src=img/a.png?x=1>',
      '<img srcset="img/b.png 1x, img/c.png 2x"><div style="background:url(img/d.png)"></div>',
      '<style>aside{background:url(img/e.png)}</style><button data-hover-src=img/f.png></button>',
      '<script src=js/main.js></script><!-- <img src=img/not-real.jpg> -->'
    ].join(''));
    write('js/main.js','const cover = "img/g.png"; const next = `img/${name}.png`;');
    write('css/main.css','/* url(missing.png) */ @import "second.css";');
    write('css/second.css','a{background:image-set("../img/h.png" 1x, url("../img/hero (2).png") 2x)}');
    for(const id of ['a','b','c','d','e','f','g','h','hero (2)','chosen','unused']) write('img/'+id+'.png',id);
    write('fonts/unused.woff2','unused');
    const assets=join(site,'.assets.json');
    assert.throws(()=>run(),/--assets/);
    write('.assets.json','[]');
    assert.throws(()=>run('--assets',assets),/--assets/);
    write('.assets.json','["img/chosen.png"]');
    run('--assets',assets);
    for(const id of ['a','b','c','d','e','f','g','h','hero (2)','chosen']) assert.equal(read('img/'+id+'.png'),id);
    for(const f of ['img/unused.png','fonts/unused.woff2']) assert(!existsSync(join(site,'dist',f)));
    const previous=read('index.html');
    write('index.html','<img src=img/missing.png>');
    assert.throws(()=>run(),/Missing local asset/);
    assert.equal(read('index.html'),previous);
  });

  test('normalized preview origins and host-scoped noindex',t=>{
    const {write,read,run}=fixture(t);
    const prod='https://EXAMPLE.invalid:443';
    const draft='https://draft.invalid';
    const html='<link rel=canonical href='+prod+'/><meta property="og:image" content="'+prod+'/og.jpg">'+
      '<script type="application/ld+json">{"url":"'+prod+'/"}</script><a href="https://example.invalid.other/">Other</a>';
    const prose='<p>Visit https://example.invalid/</p><script>/* //example.invalid/ */</script>';
    write('index.html',html+prose);
    write('og.jpg','og');
    write('sitemap.xml','<loc>'+prod+'/</loc>');
    const headers=draft+'/*\n  X-Robots-Tag: noindex\n';
    write('_headers',headers);
    run('--preview',draft);
    assert.equal(read('index.html'),html.replaceAll(prod,draft)+prose);
    assert.equal(read('sitemap.xml'),'<loc>'+draft+'/</loc>');
    run('--index');
    assert.equal(read('_headers'),headers);
    assert.equal(read('index.html'),html+prose);
    write('_headers',prod+'/*\n  X-Robots-Tag: noindex\n');
    assert.throws(()=>run('--index'),/Production noindex/);
    assert.equal(read('_headers'),headers);
  });

  test('base paths, alternate routes, escaped references, social and manifest assets',t=>{
    const {site,write,read,run}=fixture(t);
    mkdirSync(join(site,'en'));
    write('en/index.html','English');
    write('index.html',String.raw`
      <!-- <meta name="robots" content="noindex"> -->
      <link rel=canonical href="https://prod.invalid/">
      <base href="/img/"><link rel=preconnect href="/">
      <link rel=alternate hreflang=en href="/en/">
      <link rel=manifest href="app.webmanifest">
      <meta property="og:image:secure_url" content="https://prod.invalid/img/social.png">
      <style>body{background:url(hero\20 image.png)}</style>
      <script type="application/ld+json">{"url":"https:\/\/prod.invalid\/en"}</script>
      <script>const text="report.pdf", optional="bad%crop.png"</script>
      <a href="download.pdf">Download</a>`);
    for (const f of ['hero image.png','social.png','report.pdf','download.pdf']) write('img/'+f,f);
    write('img/app.webmanifest','{"icons":[{"src":"icon.png"}]}');
    assert.throws(()=>run(),/icons\[0\].src/);
    write('img/icon.png','icon');
    run('--index');
    run('--preview','https://draft.invalid');
    for (const f of ['hero image.png','social.png','icon.png','download.pdf']) assert.ok(read('img/'+f));
    assert.ok(!existsSync(join(site,'dist/img/report.pdf')));
    assert.ok(!read('index.html').includes('prod.invalid'));
  });

  test('concurrent builds serialize folder, archive and ownership',async t=>{
    const {site,write,read,run}=fixture(t);
    write('index.html','<link rel="canonical" href="https://prod.invalid/">');
    // Pause after the first folder replacement, before the ZIP and owner are committed.
    write('.pause.cjs',`
      const fs=require('node:fs'),rename=fs.renameSync;
      fs.renameSync=(from,to)=>{
        rename(from,to);
        if (!to.endsWith('/dist')) return;
        fs.writeFileSync('.ready','1');
        const end=Date.now()+10000;
        while(!fs.existsSync('.release') && Date.now()<end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,20);
      };
      require('node:module').syncBuiltinESMExports();
    `);
    const exec=promisify(execFile);
    const first=exec(process.execPath,['--require',join(site,'.pause.cjs'),script,site,'--index','--zip'],{cwd:site});
    let second;
    try {
      for(let i=0;i<200 && !existsSync(join(site,'.ready'));i++) await delay(25);
      assert(existsSync(join(site,'.ready')));
      assert.equal(spawnSync('flock',['-n',site,'true']).status,1);
      second=exec(process.execPath,[script,site,'--preview','https://draft.invalid','--zip'],{cwd:site});
    } finally {
      write('.release','1');
      await Promise.all([first,second]);
    }
    assert.match(read('index.html'),/draft.invalid/);
    const zip=join(site,site.split('/').at(-1)+'-site.zip');
    assert.equal(execFileSync('python3',['-I','-B','-c','import zipfile,sys; print(zipfile.ZipFile(sys.argv[1]).read("index.html").decode(),end="")',zip],{encoding:'utf8'}),read('index.html'));
    run('--index','--zip'); // both digests must match
  });
}
