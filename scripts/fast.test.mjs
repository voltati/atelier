import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {validateStudies} from './lib/studies.mjs';
import {validateOptions} from './lib/options.mjs';
import {finishEvidence} from './lib/evidence.mjs';

test('study ordering, naming and CLI validation without launching Chromium',()=>{
  validateStudies(['a','b','c'],true,false);
  validateStudies(['a','b'],false,true);
  for(const ids of [[],['a','a'],['a','c','b'],['A','b','c']])
    assert.throws(()=>validateStudies(ids,true,false));
  for(const args of [['--strct'],['--dir'],['--dir','a','b'],['--strict','--strict']])
    assert.throws(()=>validateOptions(args,['--dir'],['--strict']));
});

test('retention previews changes and preserves latest, pinned and unknown runs',t=>{
  const site=mkdtempSync(join(tmpdir(),'retention-'));
  t.after(()=>rmSync(site,{recursive:true}));
  const root=join(site,'.qa'),latest=join(root,'qa-latest');
  mkdirSync(root);
  function run(passed) {
    const dir=mkdtempSync(join(root,'run-'));
    mkdirSync(join(dir,'evidence'));
    finishEvidence(dir,latest,{files:[],passed});
    return dir;
  }
  run(true);
  const old=run(true)+'-previous',failed=run(false),pinned=run(false);
  writeFileSync(join(pinned,'.pin'),'');
  const unknown=mkdtempSync(join(root,'run-'));
  const prune=(...args)=>execFileSync(process.execPath,[join(import.meta.dirname,'retention.mjs'),site,...args]);
  prune();
  assert.ok(existsSync(old) && existsSync(failed));
  prune('--apply');
  assert.ok(!existsSync(old) && !existsSync(failed));
  for(const dir of [pinned,latest,unknown]) assert.ok(existsSync(dir));
});

test('font requests share bytes and preserve ranges and styles in Next',t=>{
  const dir=mkdtempSync(join(tmpdir(),'atelier-font-'));
  t.after(()=>rmSync(dir,{recursive:true}));
  const mock=join(dir,'mock.mjs');
  writeFileSync(mock,`
    let loaded=false;
    globalThis.fetch=async url=>{
      if(url.includes('googleapis')) return new Response([400,700,400].map((w,i)=>
        '@font-face{font-weight:'+w+';font-style:'+(i===2?'italic':'normal')+';src:url(https://example.invalid/a.woff2)}').join(''));
      if(loaded) throw Error('Repeated download');
      loaded=true;
      return new Response('wOF2fixture');
    };
  `);
  const result=execFileSync(process.execPath,['--import',mock,join(import.meta.dirname,'font.mjs'),'google','Demo','400,700','--next'],{cwd:dir,encoding:'utf8'});
  assert.match(result,/weight: '400 700', style: 'normal'/);
  assert.match(result,/weight: '400', style: 'italic'/);
});

test('responsive alpha, OG crop, invalid options, palette and paged triage',t=>{
  const dir=mkdtempSync(join(tmpdir(),'atelier-photo-'));
  t.after(()=>rmSync(dir,{recursive:true}));
  const py=(...args)=>execFileSync('python3',args,{cwd:dir,stdio:'pipe'});
  const run=(file,...args)=>py(join(import.meta.dirname,file+'.py'),...args);
  py('-c',`from PIL import Image
import os
os.mkdir("photos")
im=Image.new("RGBA",(60,30),(255,0,0,0))
im.paste((0,50,180,255),(30,0,60,30))
for i in range(81): im.save("photos/%s.png"%i)
open("photos/bad.png","wb").write(b"bad")`);
  const photo='photos/0.png';
  run('prep-images',photo,'hero','--widths','30');
  run('prep-images',photo,'og.jpg','--og','--focus','1,0.5');
  py('-c',`from PIL import Image
assert Image.open("hero-30.webp").getpixel((0,0))[3]==0
assert Image.open("og.jpg").size==(1200,630)`);
  for(const args of [['--ratio','3:0'],['--widths',''],['--quality','101'],['--og','--widths','12']])
    assert.throws(()=>run('prep-images',photo,'invalid',...args));
  run('triage-photos','photos','--out','report');
  assert.ok(existsSync(join(dir,'report/contact-sheet-2.jpg')));
  run('palette',photo,'--crop',photo+'=0,0,0.5,1','--crop',photo+'=0.5,0,0.5,1','--out','report');
  py('-c',`import json
rows=json.load(open("report/triage.json"))
assert len(rows)==82 and sum(row["verdict"]=="ERROR" for row in rows)==1
palette=json.load(open("report/palette.json"))
assert len(palette["photos"])==2 and all(len(c["from"])==1 for c in palette["merged"])`);
});

test('root contrast, nested fallbacks, hidden scopes and malformed colour input',t=>{
  const dir=mkdtempSync(join(tmpdir(),'atelier-colour-'));
  t.after(()=>rmSync(dir,{recursive:true}));
  const css=join(dir,'site.css');
  const run=source=>{
    writeFileSync(css,source);
    return execFileSync(process.execPath,[join(import.meta.dirname,'contrast.mjs'),'--check','--require-root','--css',css,'--json'],{stdio:'pipe'});
  };
  run(':root{--ink:var(--absent,var(--also-absent,#000));--ground:#fff}');
  for(const source of [
    ':root{--text:#000;--accent:#fff}',
    ':root{--ink:#fff;--ground:#fff}body{--ink:#000}',
    ':root{--ink:#000;--ground:#fff}@media print{:root{--ink:#fff}}',
    ':root{--ink:var(--other);--other:var(--ink);--ground:#fff}',
    ':root{--ink:rgb(255 255 255 / 0);--ground:#fff}'
  ]) assert.throws(()=>run(source));
});
