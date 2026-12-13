import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { finishEvidence } from './lib/evidence.mjs';

function temp(t) {
  const dir=mkdtempSync(join(tmpdir(),'qa-fixture-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('contrast distinguishes opaque and translucent tokens',t=>{
  const dir=temp(t);
  const css = join(dir,'main.css'), theme=join(dir,'theme.css');
  const cli=join(import.meta.dirname,'contrast.mjs');
  writeFileSync(css,':root{--ground:#fff;--ink:#000}');
  function check(ink) {
    writeFileSync(theme,'.theme{--ink:'+ink+'}');
    return JSON.parse(execFileSync(process.execPath,[cli,'--css',css,'--css',theme,'--json']));
  }
  for(const color of ['#0000','#00000000','#0008','#000000cc']) {
    const report=check(color);
    assert.deepEqual(report.missing,['.theme unresolved --ink']);
    assert(!report.pairs.some(p=>p.scope==='.theme'));
  }
  for(const color of ['#000f','#000000FF']) {
    const report=check(color);
    assert.deepEqual(report.missing,[]);
    assert.equal(report.pairs.find(p=>p.scope==='.theme').ratio,21);
  }
  assert.match(check('var(--ground)').coreFails[0],/1.00:1/);
});

for (const build of [false,true]) test('preserve last successful '+(build?'build':'source')+' evidence after another gate fails', t=>{
  const dir=temp(t),latest=join(dir,build?'build-latest':'qa-latest');
  const run=(label,passed)=>{
    const path=join(dir,label);
    mkdirSync(join(path,'evidence'),{recursive:true});
    writeFileSync(join(path,'evidence','frame.png'),label);
    return finishEvidence(path,latest,{files:['frame.png'],build,passed});
  };
  const frame=()=>readFileSync(join(latest,'evidence','frame.png'),'utf8');
  assert.equal(run('first',true),latest);
  const diagnostic=run('failed',false);
  assert.equal(diagnostic,join(dir,'failed'));
  assert.equal(JSON.parse(readFileSync(join(diagnostic,'evidence','manifest.json'))).passed,false);
  assert.equal(frame(),'first');
  assert.equal(run('second',true),latest);
  assert.equal(frame(),'second');
});

test('label associations accept literal unquoted IDs and still catch missing names', t=>{
  const dir=temp(t);
  writeFileSync(join(dir,'index.html'),`<html lang="it"><body><main>
    <label for=when>Data</label><input id=when type=date>
    <input id='person[0]'><label for = "person[0]">Nome</label>
    <label>Note<textarea></textarea></label>
    <select aria-label='Sede'></select><input type=hidden>
    <input id=unlabelled data-id=when>
    <input id='person0'><input id=When>
    <input id=empty aria-label="">
    </main></body></html>`);
  // This minimal fragment also trips unrelated page checks.
  assert.throws(()=>execFileSync(process.execPath,[join(import.meta.dirname,'design-lint.mjs'),'--dir',dir,'--json'],{stdio:'pipe'}),err=>{
    const issues=JSON.parse(err.stdout).fails.filter(s=>s.startsWith('Form control'));
    assert.deepEqual(issues.map(s=>s.split(' ')[2]),['#unlabelled','#person0','#When','#empty']);
    return true;
  });
});
