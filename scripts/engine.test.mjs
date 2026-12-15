import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {launch} from './lib/pw.mjs';

test('engine preserves labels and dialog inputs and keeps Copy separate from submit',async t=>{
  const browser=await launch();
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent(`<div class=mbar></div><dialog style="padding:80px"><input value="draft"></dialog>
    <form data-wa-form data-wa-phone=123><button data-wa-copy><span>Copy</span></button><button>Send</button></form>
    <button data-split-hover><strong>Original</strong></button>
    <div data-drift="-16">Drift</div><div style="height:2000px"></div>`);
  await page.evaluate(()=>{
    window.opens=0;
    window.open=()=>window.opens++;
    window.writes=0;
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{
      if(++window.writes===3) throw Error('Denied');
    }}});
  });
  await page.addScriptTag({path:join(import.meta.dirname,'../assets/atelier-engine.js')});
  const copy=page.locator('[data-wa-copy]');
  await copy.click();
  await copy.click();
  assert.equal(await copy.innerText(),'Copied');
  await copy.click();
  assert.equal(await copy.innerText(),'Copy failed');
  assert.deepEqual(await page.evaluate(()=>[writes,opens]),[3,0]);
  await page.getByText('Send').click();
  assert.equal(await page.evaluate(()=>opens),1);
  await copy.locator('span').waitFor({timeout:4000});
  assert.equal(await page.locator('[data-split-hover] strong').innerText(),'Original');
  const dialog=page.locator('dialog');
  await dialog.evaluate(el=>el.showModal());
  await page.locator('.mbar.is-hidden').waitFor({state:'attached'});
  await dialog.click({position:{x:12,y:12}});
  assert.equal(await dialog.locator('input').inputValue(),'draft');
  assert.ok(await dialog.isVisible());
  await page.mouse.click(10,10);
  assert.ok(!await dialog.isVisible());
  const drift=page.locator('[data-drift]');
  const start=await drift.evaluate(el=>el.style.transform);
  await page.evaluate(()=>scrollTo(0,150));
  await page.waitForFunction(old=>document.querySelector('[data-drift]').style.transform!==old,start,{timeout:3000});
});

test('QA checks later flows, rejects unreachable controls and blocks writes',async t=>{
  const {exercise}=await import('./lib/interaction.mjs');
  const {protect}=await import('./lib/safe-action.mjs');
  const {mkdtempSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const dir=mkdtempSync(join(tmpdir(),'atelier-controls-'));
  t.after(()=>rmSync(dir,{recursive:true}));
  const browser=await launch();
  t.after(()=>browser.close());
  const page=await browser.newPage();
  let writes=0;
  await page.context().route('**/*',route=>{
    if(route.request().method()==='POST') writes++;
    return route.fulfill({contentType:'text/html',body:'<main></main>'});
  });
  await protect(page);
  await page.goto('http://127.0.0.1:12345/');
  await page.evaluate(()=>fetch('/write',{method:'POST'}).catch(()=>{}));
  assert.equal(writes,0);
  await page.setContent(`<section data-qa-flow>
    <button aria-pressed=false onclick="this.ariaPressed=this.ariaPressed==='true'?'false':'true';this.nextElementSibling.textContent=this.ariaPressed">Toggle</button>
    <p data-qa-result>false</p></section>
    <section data-qa-flow><button>Broken</button><p data-qa-result>Still</p></section>`);
  await assert.rejects(exercise(page,dir,'mouse'),/unchanged/);
  assert.equal(await page.locator('button').first().getAttribute('aria-pressed'),'false');
  await page.setContent('<section data-qa-flow><button tabindex="-1">Skipped</button><p data-qa-result>Before</p></section>');
  await assert.rejects(exercise(page,dir,'keyboard'),/unreachable/);
});

test('data-split-hover preserves element children and listeners while wrapping direct text nodes',async t=>{
  const browser=await launch();
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent(`
    <button id="icon-btn" data-split-hover><svg class="ico" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg> Explore</button>
    <button id="strong-btn" data-split-hover><strong>Original</strong></button>
    <button id="span-btn" data-split-hover><span class="badge">New</span> Launch</button>
  `);
  await page.evaluate(()=>{
    window.__refs={
      svg:document.querySelector('#icon-btn svg'),
      strong:document.querySelector('#strong-btn strong'),
      span:document.querySelector('#span-btn span'),
    };
    window.__clicks={svg:0,strong:0,span:0};
    window.__refs.svg.addEventListener('click',()=>window.__clicks.svg++);
    window.__refs.strong.addEventListener('click',()=>window.__clicks.strong++);
    window.__refs.span.addEventListener('click',()=>window.__clicks.span++);
  });
  await page.addScriptTag({path:join(import.meta.dirname,'../assets/atelier-engine.js')});

  const result=await page.evaluate(()=>{
    const iconBtn=document.querySelector('#icon-btn');
    const strongBtn=document.querySelector('#strong-btn');
    const spanBtn=document.querySelector('#span-btn');
    window.__refs.svg.dispatchEvent(new MouseEvent('click'));
    window.__refs.strong.dispatchEvent(new MouseEvent('click'));
    window.__refs.span.dispatchEvent(new MouseEvent('click'));
    return {
      svgSame:iconBtn.querySelector('svg')===window.__refs.svg,
      iconShA:iconBtn.querySelector('.sh-wrap .sh-a')?.textContent,
      iconShB:iconBtn.querySelector('.sh-wrap .sh-b')?.textContent,
      iconShBHidden:iconBtn.querySelector('.sh-wrap .sh-b')?.getAttribute('aria-hidden'),
      iconLeadSpace:iconBtn.childNodes[1]?.nodeType===Node.TEXT_NODE ? iconBtn.childNodes[1].nodeValue : null,
      strongSame:strongBtn.querySelector('strong')===window.__refs.strong,
      strongText:strongBtn.querySelector('strong')?.textContent,
      strongWraps:strongBtn.querySelectorAll('.sh-wrap').length,
      spanSame:spanBtn.querySelector('span.badge')===window.__refs.span,
      spanShA:spanBtn.querySelector('.sh-wrap .sh-a')?.textContent,
      clicks:window.__clicks,
    };
  });

  assert.equal(result.svgSame,true);
  assert.equal(result.iconShA,'Explore');
  assert.equal(result.iconShB,'Explore');
  assert.equal(result.iconShBHidden,'true');
  assert.equal(result.iconLeadSpace,' ');
  assert.equal(result.strongSame,true);
  assert.equal(result.strongText,'Original');
  assert.equal(result.strongWraps,0);
  assert.equal(result.spanSame,true);
  assert.equal(result.spanShA,'Launch');
  assert.deepEqual(result.clicks,{svg:1,strong:1,span:1});
});
