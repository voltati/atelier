import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {scanImpeccable} from './lib/impeccable.mjs';

test('Impeccable separates primary findings, advisory results and failed scans',()=>{
  const url='http://127.0.0.1:1234/',env={IMPECCABLE_BIN:'/custom/engine'};
  const issue=JSON.stringify([{antipattern:'heading'}]);
  const scan=(status,stdout)=>scanImpeccable(url,'.',(bin,args)=>{
    assert.equal(bin,resolve(env.IMPECCABLE_BIN));
    if (args[0]==='engine-probe') return {status:0,stdout:'impeccable-engine 0.1.24'};
    assert.equal(args.at(-1),url);
    return args.includes('390x844')?{status,stdout}:{status:0,stdout:issue};
  },env);
  assert.equal(scan(0,'[]').status,'clear');
  const result=scan(2,issue);
  assert.equal(result.status,'findings');
  assert.equal(result.scans[0].findings.length,1);
  assert.equal(result.scans[1].status,'findings');
  for(const [code,out] of [[1,'[]'],[0,'oops'],[2,'[]'],[null,'']])
    assert.equal(scan(code,out).status,'error');
  const missing=()=>({status:null});
  assert.equal(scanImpeccable(url,'.',missing,{}).status,'unavailable');
  assert.equal(scanImpeccable(url,'.',missing,env).status,'error');
});
