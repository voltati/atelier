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
  rmSync(root,{recursive:true});
  assert.equal(run().status,0);
});
