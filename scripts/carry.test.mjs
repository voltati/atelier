import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './lib/pw.mjs';

const source = readFileSync(new URL('../assets/carry.mjs',import.meta.url),'utf8');

test('an absent layer is safe to refresh and dispose', async () => {
  const {carry}=await import('../assets/carry.mjs');
  const stop=carry(null,null);
  stop.refresh();
  stop();
});

async function fixture(t) {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:390,height:600}});
  await page.setContent(`<!doctype html><style>
    body{margin:0;height:2200px}
    div{position:absolute}
    #subject{top:160px;left:8%;width:160px;height:120px;pointer-events:none}
    #destination{top:1300px;right:5%;width:80px;height:90px}
    #via{top:650px;left:12%;width:40px;height:40px}
    #inside{transform:rotate(12deg);background:salmon;inset:0}
    button{position:absolute;top:1250px;right:5%}
    </style>
    <div id="subject" style="--carry:0.125; transform-origin:10% 20%"><div id="inside"></div></div>
    <div id="via"></div><div id="destination"></div><button>Choose</button>`);
  await page.addScriptTag({type:'module',content:source+`
    window.dispose=carry(document.querySelector('#subject'),document.querySelector('#destination'),
      {via:document.querySelector('#via')});
    document.querySelector('button').onclick=()=>window.chosen=true;`});
  await page.waitForFunction(()=>window.dispose);
  return page;
}

async function observe(page,y) {
  return page.evaluate(async top=>{
    if (top!==undefined) scrollTo({top,behavior:'instant'});
    for (let i=0;i<5;i++) await new Promise(resolve=>requestAnimationFrame(resolve));
    const box=id=>{
      const el=document.getElementById(id);
      const {x,y,width,height}=el.getBoundingClientRect();
      return {x:x+width/2,y:y+height/2+scrollY,width,height};
    };
    const el=document.getElementById('subject');
    return {from:box('subject'),to:box('destination'),via:box('via'),p:+el.style.getPropertyValue('--carry'),
      origin:el.style.transformOrigin, translate:el.style.translate, width:document.documentElement.scrollWidth,
      inside:getComputedStyle(document.getElementById('inside')).transform};
  },y);
}

const close = (a,b) => assert.ok(Math.abs(a-b)<1,a+' should be within one pixel of '+b);

test('carry fits a real destination, steers around controls, reverses and remeasures on reflow',async t=>{
  const page=await fixture(t);
  const first=await observe(page,0);
  assert.equal(first.p,0);
  const mid=await observe(page,540);
  close(mid.from.x,mid.via.x);
  assert.ok(mid.p>.49 && mid.p<.51);
  assert.equal(mid.inside,first.inside);
  const end=await observe(page,1200);
  assert.equal(end.p,1);
  close(end.from.x,end.to.x);
  close(end.from.y,end.to.y);
  close(end.from.width,80);
  close(end.from.height,60);
  await page.getByRole('button').click();
  assert.equal(await page.evaluate(()=>window.chosen),true);
  assert.deepEqual((await observe(page,540)).from,mid.from);
  await page.setViewportSize({width:1024,height:720});
  await page.evaluate(()=>document.getElementById('destination').style.width='100px');
  const resized=await observe(page,1250);
  close(resized.from.x,resized.to.x);
  close(resized.from.y,resized.to.y);
  close(resized.from.width,100);
  assert.equal(resized.width,1024);
  await page.setViewportSize({width:390,height:600});
  assert.deepEqual((await observe(page,0)).from,first.from);
});

test('reduced motion, hidden endpoints and teardown leave original artwork in place',async t=>{
  const page=await fixture(t);
  const initial=await observe(page,0);
  await observe(page,800);
  await page.emulateMedia({reducedMotion:'reduce'});
  const reduced=await observe(page,950);
  assert.equal(reduced.translate,'');
  assert.equal(reduced.p,.125);
  assert.equal(reduced.origin,'10% 20%');
  assert.deepEqual(reduced.from,initial.from);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const active=await observe(page,950);
  assert.ok(active.p>.8);
  await page.evaluate(()=>document.getElementById('destination').hidden=true);
  assert.equal((await observe(page,950)).translate,'');
  await page.evaluate(()=>document.getElementById('destination').hidden=false);
  assert.deepEqual((await observe(page,950)).from,active.from);
  await page.evaluate(()=>{window.dispose();window.dispose()});
  const stopped=await observe(page,300);
  assert.equal(stopped.translate,'');
  assert.deepEqual(stopped.from,initial.from);
  assert.equal(stopped.p,.125);
});
