// Exercise the real CLIs serially. All network fixtures bind to loopback.
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const dir=mkdtempSync(join(tmpdir(),'atelier-captures-'));
const run=(script,...args)=>promisify(execFile)(process.execPath,
  [join(import.meta.dirname,'../scripts',script+'.mjs'),...args],{cwd:dir,timeout:90000});
const hits=[];
const server=createServer((req,res)=>{
  hits.push(req.url);
  res.writeHead(req.url==='/error'?500:200,{'Content-Type':'text/html'});
  res.end(`<dialog open><button>Accept all</button><button>Reject all</button></dialog>
    <button>Accept offer</button><script>onclick=()=>fetch('/clicked')</script>`);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const meta='<meta name="viewport" content="width=device-width, initial-scale=1">';
try {
  if(!process.argv.includes('--boards-only')) {
  const prefix=origin+'/'+'same'.repeat(12);
  await run('inspect-ref','--out',dir,prefix+'1',prefix+'2',origin+'/error');
  const results=JSON.parse(readFileSync(join(dir,'index.json')));
  assert.equal(results.length,3);
  assert.ok(!hits.includes('/clicked'));
  for(const entry of results.slice(0,2)) assert.ok(entry.obstructed && existsSync(entry.heroPath));
  assert.notEqual(results[0].heroPath,results[1].heroPath);
  assert.ok(results[2].blocked && !results[2].heroPath && results[2].status===500);
  await assert.rejects(run('inspect-ref','--out',dir,origin+'/error'),e=>e.code===1 && /Captured 0/.test(e.stdout));
  console.log('2, 46, 47 consent, collisions, HTTP failures');
  }
  writeFileSync(join(dir,'roughs.html'),meta+'<img src="'+origin+'/pixel"><p>Fixture</p>');
  await assert.rejects(run('render-board','roughs.html'),/external or non-read/);
  assert.ok(!hits.includes('/pixel'));
  console.log('43 second origin blocked before request');
  const spec=['spec-hero','spec-artifact','spec-mobile','spec-mobile-flow'].map(name=>{
    const mobile=name.includes('mobile');
    return '<article data-artboard="'+name+'" '+(mobile?'data-viewport="390x844"':'')+' style="height:'+(mobile?844:900)+'px;display:flow-root"><h1>Same</h1><button data-hero-cta>Visit</button></article>';
  }).join('');
  writeFileSync(join(dir,'spec-board.html'),meta+'<link rel="stylesheet" href="style.css">'+spec);
  const css=join(dir,'style.css');
  writeFileSync(css,'body{color:navy}');
  await assert.rejects(run('render-board','spec-board.html'),/spec-artifact: identical rendering to spec-hero/);
  console.log('40 identical spec panels rejected');
  const capture=run('render-board','spec-board.html');
  capture.child.stdout.on('data',data=>{
    if(data.toString().includes('Rendered spec-hero')) writeFileSync(css,'body{color:red}');
  });
  await assert.rejects(capture,/Source changed during capture/);
  console.log('42 mutation of shared CSS detected');
  writeFileSync(join(dir,'directions.html'),meta+['a','b','c'].map(name=>
    '<article data-sequence="'+name+'" style="display:flow-root;min-height:1800px"><h1 data-study-focus>Title '+name+'</h1><button data-hero-cta>Click</button></article>').join(''));
  await assert.rejects(run('render-board','directions.html'),/study focus must be below the opening/);
  console.log('39 opening marker rejected');
} finally {
  server.close();
  rmSync(dir,{recursive:true,force:true});
}
