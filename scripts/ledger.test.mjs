import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('similarity warns only, excludes self and ignores unrelated work', t=>{
  const root=mkdtempSync(join(tmpdir(),'design-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const run=()=>spawnSync(process.execPath,[join(import.meta.dirname,'ledger.mjs'),root,'current'],{encoding:'utf8'});
  for (const [slug,idea] of [['current','Gatefold'],['unrelated','Index'],['earlier','GATEFOLD']]) {
    mkdirSync(join(root,slug));
    writeFileSync(join(root,slug,'DESIGN.md'),'Concept: '+idea);
  }
  const {status,stderr}=run();
  assert.equal(status,0);
  assert.match(stderr,/WARN: matches earlier .*gatefold/);
  assert.doesNotMatch(stderr,/current|unrelated/);
  for(const slug of ['current','earlier']) {
    mkdirSync(join(root,slug,'css'));
    writeFileSync(join(root,slug,'css/site.css'),slug==='current' ?
      ':root{--display:"Futura",sans-serif}.cta{border-radius:72px}' :
      ':root{--font-main:futura}button{border-radius:4rem}');
    writeFileSync(join(root,slug,'index.html'),
      '<section><img></section><section><ul>'+slug+'</ul></section><section><button></button></section>');
  }
  const structural=run();
  assert.match(structural.stderr,/section order: image . list . action/);
  assert.match(structural.stderr,/type family: futura/);
  assert.match(structural.stderr,/control shape: deep rounding/);
  rmSync(root,{recursive:true});
  assert.equal(run().status,0);
});

test('composition comparison preserves input order and hides words and branding', t=>{
  const root=mkdtempSync(join(tmpdir(),'layouts-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const file=join(root,'shapes.png');
  const ledger=(...dirs)=>spawnSync(process.execPath,[join(import.meta.dirname,'ledger.mjs'),
    '--proofs',file,...dirs],{encoding:'utf8'});
  const folders = ['first','second'].map((name,i)=>{
    const folder=join(root,name);
    mkdirSync(folder);
    const marks={display:[[i*50,0,50,100]],control:[],media:[],copy:[]};
    const open={headings:['Secret client'],composition:{width:100,height:100,marks}};
    const detail={frames:{open}};
    writeFileSync(join(folder,'proof.json'),JSON.stringify({views:{live:{phone:detail,desktop:detail}}}));
    return folder;
  });
  const result=ledger(...folders);
  assert.equal(result.status,0,result.stderr);
  assert.doesNotMatch(result.stdout,/Secret client/);
  const png=PNG.sync.read(readFileSync(file));
  const pixel=(x,y)=>png.data.readUInt32BE((y*png.width+x)*4);
  assert.equal(pixel(20,20),pixel(92,246));
  assert.notEqual(pixel(20,20),pixel(20,246));
  assert.notEqual(ledger(...folders).status,0,'never overwrite a prior comparison');
  rmSync(file);
  writeFileSync(join(folders[0],'proof.json'),'{}');
  assert.notEqual(ledger(...folders).status,0);
});
