// Some CLI checks have no module entry point. Run only the indicated local
// source ranges to avoid starting the whole release pipeline for each fixture.
// The boundary assertions deliberately break if the CLI structure changes.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
export function section(file,start,end) {
  const text=readFileSync(new URL('../scripts/'+file+'.mjs',import.meta.url),'utf8');
  const i=text.indexOf(start),j=end ? text.indexOf(end,i+start.length) : text.length;
  assert.ok(i>=0 && j>i,'Missing check in '+file+' at '+start);
  return text.slice(i,j);
}
export function localCheck(source,bindings={}) {
  const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
  return new AsyncFunction(...Object.keys(bindings),'"use strict";\n'+source)(...Object.values(bindings));
}
