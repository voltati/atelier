import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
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
