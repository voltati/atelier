// Keep the review isolated from source names, implementation and the maker's
// explanation. The caller saves the key outside this directory in its manifest.
import { randomInt } from 'node:crypto';
import { constants, copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function critique(dir, names, views) {
  const shuffled = [...names];
  for (let i=shuffled.length-1;i>0;i--) {
    const j=randomInt(i+1);
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  const key={};
  for (const [index,name] of shuffled.entries()) {
    const label=String(index+1).padStart(2,'0');
    const folder=join(dir,'critique',label);
    mkdirSync(folder,{recursive:true});
    for (const [view,source] of Object.entries(views(name))) {
      // Copy on write when supported. Review edits cannot change the originals.
      copyFileSync(join(dir,source),join(folder,view+(source.endsWith('.html')?'.html':'.png')),constants.COPYFILE_FICLONE);
    }
    key[label]=name;
  }
  return key;
}
