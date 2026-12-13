import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const S=join(import.meta.dirname,'..');
const {launch}=await import(S+'/scripts/lib/pw.mjs');
const {assertViewport}=await import(S+'/scripts/lib/evidence.mjs');
const {exercise}=await import(S+'/scripts/lib/interaction.mjs');
const b=await launch();
const evidence=mkdtempSync(join(tmpdir(),'atelier-mobile-'));
try {
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
await p.setContent('<main>Missing viewport</main>');
await assert.rejects(assertViewport(p,[390,844],'fixture'),/CSS viewport/);
const src=c=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect fill="'+c+'" width="50" height="50"/></svg>');
await p.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><div data-hover-stage><img data-stage-img><span data-stage-caption></span>'+['red','blue','red','fail'].map((c,i)=>'<button data-hover-src="'+(c==='fail'?'data:image/png,invalid':src(c))+'" data-hover-alt="'+i+'" data-hover-caption="'+i+'">'+i+'</button>').join('')+'</div>');
await assertViewport(p,[390,844],'fixture');
await p.addScriptTag({path:S+'/assets/atelier-engine.js'});
for(const [list,expected] of [[[0],0],[[1,0],0],[[2],2],[[3],2]]){
 await p.evaluate(ids=>ids.forEach(i=>document.querySelectorAll('button')[i].click()),list);
 await p.waitForTimeout(300);
 assert.deepEqual(await p.evaluate(()=>[document.querySelector('img').getAttribute('src'),document.querySelector('img').alt,document.querySelector('span').textContent,document.querySelector('.is-active')?.textContent]),[src('red'),...Array(3).fill(String(expected))]);
}
console.log('gallery pass');
for(const rule of ['display:none','opacity:0','transform:translateX(500px)','transform:translateY(900px)','']) {
 await p.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><section data-artifact><button onclick="this.nextElementSibling.innerText=this.nextElementSibling.innerText===\'A\'?\'B\':\'A\'">test</button><div data-artifact-target style="height:100px;'+rule+'">A</div></section>');
 if(rule) await assert.rejects(exercise(p,evidence,'mobile')); else await exercise(p,evidence,'mobile');
}
console.log('touch pass');
} finally { await b.close(); rmSync(evidence,{recursive:true}); }
