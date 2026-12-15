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
import { createServer } from 'node:http';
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

  test('R5: dynamic asset family filtering, suffix enforcement, spaces and computed member safety',t=>{
    const {site,write,read,run}=fixture(t);
    mkdirSync(join(site,'my photos'));
    write('my photos/pic-1.png','photo1');
    write('img/missing-other.txt','wrong-ext');
    write('img/missing-1.png','right-ext');
    write('hero.png','hero');
    write('img/a.jpg','a-jpg');
    write('index.html','<script src="js/safe.js"></script>');
    write('js/safe.js',[
      'const ext="png", subtype="plain", h=9, id=1, src="k";',
      'const mime = `image/${ext}`;',
      'const textType = "text/" + subtype;',
      'const ratio = "16/" + h;',
      'const endpoint = `/api/items/${id}`;',
      'const cache = {}; cache[src] = "foo";',
      'const obj = {}; obj.src = "local";',
      'new Image().src = "hero.png";',
      'const el = {}; el.src = "img/a.jpg";',
    ].join('\n'));
    run();
    assert.equal(read('hero.png'),'hero');
    assert.equal(read('img/a.jpg'),'a-jpg');

    // Non-asset string on a DOM receiver still fails as missing asset.
    write('js/safe.js','document.createElement("img").src = "local";');
    assert.throws(()=>run(),/Missing local asset/);

    // Flattened + chain enforces trailing suffix.
    write('js/safe.js','let id = 1; new Image().src = "img/missing-" + id + ".png";');
    const assets=join(site,'.assets.json');
    write('.assets.json','["img/missing-other.txt"]');
    assert.throws(()=>run('--assets',assets),/--assets/);
    write('.assets.json','["img/missing-1.png"]');
    run('--assets',assets);
    assert.equal(read('img/missing-1.png'),'right-ext');

    // Space-containing directory resolves with decoded pathname.
    write('js/safe.js','let id = 1; const a = `my photos/pic-${id}.png`; const b = "my photos/pic-" + id + ".png";');
    write('.assets.json','["my photos/pic-1.png"]');
    run('--assets',assets);
    assert.equal(read('my photos/pic-1.png'),'photo1');
  });

  test('R6: preview rewrites CSS @import url(), image-set(), srcset commas, JSON-LD escapes and preserves JS comments',t=>{
    const {write,read,run}=fixture(t);
    write('a.css','body{color:red}');
    write('img/a.png','a');
    write('img/b.png','b');
    write('css/style.css',[
      '@import url("https://prod.invalid/a.css");',
      '.hero{background:image-set("https://prod.invalid/img/a.png" 1x, url("https://prod.invalid/img/b.png") 2x)}',
      '/* url("https://prod.invalid/img/a.png") */',
    ].join('\n'));
    const jsCode=[
      'const id = 1;',
      'const a = "x"//prod.invalid/comment',
      '// "https://prod.invalid/"',
      '/* "https://prod.invalid/" */',
      'const api = "https://prod.invalid/api";',
      'const item = `https://prod.invalid/items/${id}`;',
    ].join('\n');
    write('js/app.js',jsCode);
    write('site.webmanifest','{"start_url":"https:\\u002f\\u002fprod.invalid\\u002f","icons":[{"src":"img/a.png"}]}');
    write('index.html',[
      '<link rel="canonical" href="https://prod.invalid/">',
      '<link rel="stylesheet" href="css/style.css">',
      '<link rel="manifest" href="site.webmanifest">',
      '<img srcset="https://prod.invalid,https://prod.invalid/img/b.png 2x">',
      '<div data-urls="https://prod.invalid, https://prod.invalid/img/b.png 2x" style=\'background:image-set("https://prod.invalid/img/a.png" 1x)\'></div>',
      '<script type="Application/LD+JSON; charset=utf-8">{"url":"https:\\u002f\\u002fprod.invalid\\u002fpost"}</script>',
      '<script>const a = "x"//prod.invalid/comment\n// "https://prod.invalid/"\nconst u = "https://prod.invalid/u";</script>',
      '<script src="js/app.js"></script>',
    ].join('\n'));

    run('--preview','https://draft.invalid');
    const outCss = read('css/style.css');
    assert.match(outCss,/@import url\("https:\/\/draft\.invalid\/a\.css"\);/);
    assert.match(outCss,/image-set\("https:\/\/draft\.invalid\/img\/a\.png" 1x, url\("https:\/\/draft\.invalid\/img\/b\.png"\) 2x\)/);
    assert.match(outCss,/\/\* url\("https:\/\/prod\.invalid\/img\/a\.png"\) \*\//);

    const outHtml = read('index.html');
    assert.ok(outHtml.includes('srcset="https://draft.invalid,https://draft.invalid/img/b.png 2x"'));
    assert.ok(outHtml.includes('data-urls="https://draft.invalid, https://draft.invalid/img/b.png 2x"'));
    assert.ok(outHtml.includes('style=\'background:image-set("https://draft.invalid/img/a.png" 1x)\''));
    assert.ok(outHtml.includes('{"url":"https://draft.invalid/post"}'));
    assert.ok(outHtml.includes('const a = "x"//prod.invalid/comment'));
    assert.ok(outHtml.includes('// "https://prod.invalid/"'));
    assert.ok(outHtml.includes('const u = "https://draft.invalid/u";'));

    const outJs = read('js/app.js');
    assert.ok(outJs.includes('const a = "x"//prod.invalid/comment'));
    assert.ok(outJs.includes('// "https://prod.invalid/"'));
    assert.ok(outJs.includes('/* "https://prod.invalid/" */'));
    assert.ok(outJs.includes('const api = "https://draft.invalid/api";'));
    assert.ok(outJs.includes('const item = `https://draft.invalid/items/${id}`;'));

    const outManifest = JSON.parse(read('site.webmanifest'));
    assert.equal(outManifest.start_url,'https://draft.invalid/');
  });

  test('R7: spec-aware robots parsing in check-robots.mjs and publish.mjs --index',async t=>{
    const {write,run}=fixture(t);
    const checkRobots = join(import.meta.dirname,'check-robots.mjs');
    const exec = promisify(execFile);
    let headerVal = '';
    let htmlBody = '<html><head></head><body>ok</body></html>';
    const server = createServer((req,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8');
      if (headerVal) res.setHeader('X-Robots-Tag',headerVal);
      res.end(htmlBody);
    });
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
    t.after(()=>server.close());
    const origin = 'http://127.0.0.1:' + server.address().port;
    const runCheck = mode => exec(process.execPath,[checkRobots,origin,mode],{timeout:15000});

    // Draft requires unscoped noindex/none
    headerVal = 'max-image-preview:none';
    await assert.rejects(runCheck('draft'),/robots directive/);
    headerVal = 'otherbot: noindex';
    await assert.rejects(runCheck('draft'),/robots directive/);
    headerVal = 'googlebot: noindex';
    await assert.rejects(runCheck('draft'),/robots directive/);
    headerVal = 'noindex';
    await runCheck('draft');
    headerVal = 'none';
    await runCheck('draft');

    // Production allows max-image-preview:none (header & meta) and unrelated bot noindex
    headerVal = 'max-image-preview:none';
    htmlBody = '<html><head><meta name="robots" content="max-image-preview:none"></head><body>ok</body></html>';
    await runCheck('production');
    headerVal = 'otherbot: noindex';
    htmlBody = '<html><head></head><body>ok</body></html>';
    await runCheck('production');

    // Production rejects unscoped or major-crawler noindex/none
    headerVal = 'noindex';
    await assert.rejects(runCheck('production'),/robots directive/);
    headerVal = 'none';
    await assert.rejects(runCheck('production'),/robots directive/);
    headerVal = 'googlebot: noindex';
    await assert.rejects(runCheck('production'),/robots directive/);
    headerVal = 'max-image-preview:none, bingbot: none';
    await assert.rejects(runCheck('production'),/robots directive/);
    headerVal = '';
    htmlBody = '<html><head><meta name="googlebot" content="noindex"></head><body>ok</body></html>';
    await assert.rejects(runCheck('production'),/robots directive/);

    // publish.mjs --index behavior
    write('index.html','<link rel="canonical" href="https://prod.invalid/"><meta name="robots" content="max-image-preview:none">');
    write('_headers','/*\n  X-Robots-Tag: max-image-preview:none\n');
    run('--index');
    write('_headers','/*\n  X-Robots-Tag: otherbot: noindex\n');
    run('--index');
    write('_headers','/*\n  X-Robots-Tag: googlebot: noindex\n');
    assert.throws(()=>run('--index'),/Production noindex/);
    write('_headers','/*\n  X-Robots-Tag: none\n');
    assert.throws(()=>run('--index'),/Production noindex/);
    write('_headers','');
    write('index.html','<link rel="canonical" href="https://prod.invalid/"><meta name="googlebot" content="noindex">');
    assert.throws(()=>run('--index'),/Production homepage meta noindex/);
  });

  test('R8: template isolation, script src body ignore, href query/hash, uppercase meta, resource vs nav refs and manifest validation',t=>{
    const {site,write,read,run}=fixture(t);
    mkdirSync(join(site,'en'));
    write('en/index.html','English');
    write('js/app.js','export const ok = 1;');
    write('img/og-upper.png','og-upper');
    write('img/tw.png','tw');
    write('index.html',[
      '<link rel="canonical" href="https://prod.invalid/">',
      '<template><meta name="robots" content="noindex"><base href="/bad/"><link rel="stylesheet" href="/missing.css"><script>not valid js {{{</script></template>',
      '<script src="js/app.js">not valid js {{{</script>',
      '<a href="/about#v1.2">About</a><a href="/contact?v=1.0">Contact</a>',
      '<link rel="alternate" hreflang="en" href="/en/">',
      '<meta PROPERTY="OG:IMAGE" content="img/og-upper.png">',
      '<meta property="unrelated" name="TWITTER:IMAGE" content="img/tw.png">',
    ].join('\n'));
    run('--index');
    assert.equal(read('img/og-upper.png'),'og-upper');
    assert.equal(read('img/tw.png'),'tw');
    assert.equal(read('js/app.js'),'export const ok = 1;');

    // Resource links must NOT resolve directories to index.html
    write('index.html','<link rel="stylesheet" href="/">');
    assert.throws(()=>run(),/Missing local asset/);
    write('index.html','<link rel="icon" href="/en/">');
    assert.throws(()=>run(),/Missing local asset/);

    // Invalid manifest structures fail with clear manifest error (not TypeError)
    write('index.html','<link rel="manifest" href="site.webmanifest">');
    for (const [body, pattern] of [
      ['null', /Invalid manifest site\.webmanifest/],
      ['123', /Invalid manifest site\.webmanifest/],
      ['{"icons":{}}', /Invalid manifest site\.webmanifest icons/],
      ['{"shortcuts":[null]}', /Invalid manifest site\.webmanifest shortcuts\[0\]/],
    ]) {
      write('site.webmanifest', body);
      assert.throws(()=>run(), error => {
        const stderr = String(error.stderr || error.message || '');
        assert.match(stderr, pattern);
        assert.doesNotMatch(stderr, /TypeError/);
        return true;
      });
    }
  });
}
