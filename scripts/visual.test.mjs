import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { firstScreen } from './lib/first-screen.mjs';
import { exercise } from './lib/interaction.mjs';
import { launch } from './lib/pw.mjs';
import { workflow } from './lib/version.mjs';

const here = import.meta.dirname;
function temp(t) {
  const d = mkdtempSync(join(tmpdir(), 'atelier-visual-'));
  t.after(() => rmSync(d, { recursive:true, force:true }));
  return d;
}

test('first screen catches short-phone clipping, hidden details and blocked controls', async t => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
  const audit = async css => {
    await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1">'+
      '<style>button{padding:16px} h1{font-size:30px} '+css+'</style><section><h1>Legatoria</h1>'+
      '<p data-hero-detail>Riparazioni a Pisa</p><button data-hero-cta>Orari</button></section>');
    return page.locator('html').evaluate(firstScreen);
  };
  assert.deepEqual((await audit('')).issues,[]);
  for (const css of ['section{overflow:hidden;height:55px}', 'button{position:absolute;top:570px}',
    'button{pointer-events:none}', 'p{display:none}', 'section{overflow:clip} h1{white-space:nowrap;font-size:137px}']) {
    assert.ok((await audit(css)).issues.length,css);
  }
  const overlap = await audit('p{position:absolute;top:17px}');
  assert.match(overlap.warnings.join(),/Check overlap/);
  const covered = await audit('aside{position:fixed;inset:0;background:white}');
  assert.deepEqual(covered.issues,[]);
  await page.evaluate(()=>document.body.appendChild(document.createElement('aside')));
  const result = await page.locator('html').evaluate(firstScreen);
  assert.match(result.issues.join(), /obstructed/);
  assert.match(result.warnings.join(), /hero detail may be covered/);
});

test('keyboard comparison starts before focus activates a photo preview', async t => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({reducedMotion:'reduce'});
  await page.setContent('<section data-qa-flow><button data-qa-reset>Prima</button>'+
    '<button data-qa-action>Dopo</button><div data-artifact-target>Prima</div></section>');
  await page.evaluate(() => {
    for (const button of document.querySelectorAll('button'))
      button.onfocus = () => document.querySelector('div').innerText = button.innerText;
  });
  const dir = temp(t);
  await exercise(page,dir,'keyboard');
  assert.equal(await page.locator('div').innerText(),'Prima');
  assert.ok(readFileSync(join(dir,'keyboard-artifact-return.png')).length);
});

test('a detached photo, its mirror and a CSS poster stack are vetoed independently', async t => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  async function check(visual, style='', board=false) {
    await page.setContent('<style>body{margin:0} h1{position:absolute;inset:110px 0 auto;font-size:140px;margin:0 40px}'+
      'button{position:absolute;top:615px;left:45px;padding:20px} .art{position:absolute;top:125px;right:60px;width:42%;height:650px;margin:0}'+
      style+'</style><section><h1>Legatoria</h1><p style="position:absolute;top:400px;left:45px">Libri a Pisa</p>'+
      '<button data-hero-cta>Vedi il lavoro</button>'+visual+'</section>');
    return page.locator('section').evaluate(firstScreen,{board});
  }
  const image = '<img class="art" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E">';
  const photo = await check(image);
  assert.match(photo.issues.join(), /Generic split hero/);
  assert.equal(photo.split.copy, 'left');
  await page.locator('h1').evaluate(el => {
    el.style.width = '500px';
    el.setAttribute('aria-label','Legatoria');
    el.innerHTML = '<svg width="430" height="100" aria-hidden="true"></svg>';
  });
  const outlined = await page.locator('section').evaluate(firstScreen);
  assert.equal(outlined.headline,'Legatoria');
  assert.equal(outlined.split.copy,'left');
  const mirror = await check('<svg class="art"></svg>',
    'h1{text-align:right}button{left:auto;right:45px}.art{right:auto;left:0}',true);
  assert.equal(mirror.split.copy,'right');
  const stack = await check('<div class="art"><div class="sheet">Stampa</div></div>',
    '.art{width:30%;right:12%;transform:rotate(12deg)}.sheet{height:100%;background:ivory}'+
    '.sheet::before{content:"";position:absolute;inset:0;background:repeating-radial-gradient(red,blue 10px)}');
  assert.match(stack.issues.join(), /Generic split hero/);
  assert.equal((await check('<div class="art" data-hero-media></div>')).split.copy,'left');
  for (const style of ['.art{inset:0;width:100%;height:100%;z-index:-1}', '.art{top:740px}',
    '.art{display:none}', '.art{opacity:0}', '.art{width:110px;height:110px}', 'h1{text-align:center}']) {
    assert.equal((await check(image,style)).split,null,style);
  }
  await page.setViewportSize({width:390,height:844});
  assert.equal((await check(image,'h1{font-size:48px}.art{top:218px;width:76%;height:300px}')).split,null);
});

test('board comparison requires three pairs without generic splits, duplicates or wrong sizes', t => {
  const dir = temp(t);
  const file = join(dir,'sketchboard.html');
  function render(broken,split=false) {
    const boards = ['a','b','c'].flatMap(c=>[false,true].map(m=>{
      const name = 'concept-'+c+(m?'-mobile':'');
      const width = m?390:1440, height = broken && c==='c'?300:m?844:900;
      return '<section data-artboard="'+name+'" '+(m?'data-viewport="390x844"':'')+
        ' style="display:flow-root;overflow:clip;width:'+width+'px;height:'+height+'px"><h1>'+(broken?'A':c)+
        '</h1><button data-hero-cta>Orari</button>'+
        (split && name==='concept-a' ? '<figure style="position:absolute;inset:0 0 0 50%;background:blue"></figure>' : '')+
        '</section>';
    }));
    writeFileSync(file,'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+boards.join(''));
    return execFileSync(process.execPath,[join(here,'render-board.mjs'),file],{encoding:'utf8',stdio:'pipe'});
  }
  const manifest = JSON.parse(readFileSync(render(false).match(/Redlines written -> (.+)/)[1]));
  assert.equal(manifest.skill,workflow);
  assert.equal(Object.keys(manifest.artboards).length,6);
  assert.ok(readFileSync(manifest.comparison).length > 100);
  assert.throws(()=>render(false,true),error=> {
    assert.match(error.stderr,/concept-a: Generic split hero/);
    const run = error.stdout.match(/Rendered concept-a .* -> (.+)\/concept-a.png/)[1];
    assert.ok(existsSync(join(run,'concept-b.png')));
    assert.ok(!existsSync(join(run,'comparison.png')));
    assert.ok(!existsSync(join(run,'redlines.json')));
    return true;
  });
  assert.throws(()=>render(true),error=> {
    assert.match(error.stderr,/identical rendering/);
    assert.match(error.stderr,/expected a 390x844 board/);
    return true;
  });
});
