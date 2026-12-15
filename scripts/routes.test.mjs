import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join} from 'node:path';

test('local routes preserve queries, share fragment requests and bound redirects and concurrency',async t=>{
  const log=[];
  let active=0,peak=0,draft=false;
  const server=createServer((req,res)=>{
    const url=req.url;
    log.push(url);
    res.setHeader('Content-Type','text/html; charset=utf-8');
    const redirect=location=>{res.writeHead(302,{location});res.end();};
    if(url==='/start') return res.end(`<link rel=icon href="data:,">
      <a href="#caf%C3%A9">Here</a><p id="café"></p><a href="#%">Percent</a><i id="%"></i>
      <a href="/detail?id=4#a">A</a><a href="/detail?id=4#b">B</a>
      <a href="/redirect">Redirect</a>
      ${Array.from({length:20},(_,i)=>'<a href="/slow/'+i+'">Delayed</a>').join('')}`);
    if(url.startsWith('/slow/')){
      peak=Math.max(peak,++active);
      return setTimeout(()=>{active--;res.end('ok');},45);
    }
    if(url==='/redirect') {res.writeHead(301,{location:'/detail?id=5'});return res.end();}
    if(url==='/stall') return;
    if(url.startsWith('/detail?')) return res.end('<div id=a></div><div id=b></div>');
    if(url==='/bad') return res.end('<link rel=icon href="data:,"><a href="/stall">Timeout</a><a href="/loop">Loop</a><a href="/detail?id=4#absent">Missing</a>');
    if(url==='/loop') return redirect('/loop');
    if(draft) res.setHeader('X-Robots-Tag','none');
    if(url==='/') return res.end('Home');
    if(url==='/robots.txt') return res.end('<meta name=robots content=noindex>');
    if(url==='/moved') return redirect('/start');
    res.writeHead(404);res.end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const run=(script,...args)=>promisify(execFile)(process.execPath,[join(import.meta.dirname,script+'.mjs'),...args],{timeout:45000});
  await run('navigation',base+'/start');
  assert.equal(log.filter(path=>path==='/detail?id=4').length,1);
  assert.ok(log.includes('/detail?id=5'));
  assert.ok(peak>1 && peak<=4);
  await assert.rejects(run('navigation',base+'/bad'),error=>
    error.stderr.includes('Missing target') && error.stderr.includes('Unexpected redirect') && /stall.*timeout/i.test(error.stderr));
  await assert.rejects(run('navigation',base+'/moved'),/ERR_FAILED|reached/);
  await assert.rejects(run('check-robots',base,'production'),/robots directive/);
  draft=true;
  await run('check-robots',base,'draft');
});
