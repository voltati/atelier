// Only directories stamped by finishEvidence are eligible. Older evidence stays intact.
import {lstatSync,readFileSync,readdirSync,realpathSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';

const [site,flag,...extra]=process.argv.slice(2);
if (!site || extra.length || (flag && flag!=='--apply'))
  throw Error('Usage: node scripts/retention.mjs SITE [--apply]');
const root=resolve(site,'.qa');
if (realpathSync(root)!==root) throw Error('Refusing linked evidence directory');

function size(path) {
  const stat=lstatSync(path);
  if (!stat.isDirectory()) return stat.size;
  return readdirSync(path).reduce((sum,file)=>sum+size(join(path,file)),0);
}
function eligible(path,name) {
  if (!/^run-[A-Za-z0-9]{6}(-previous)?$/.test(name)) return false;
  try {
    const file=join(path,'evidence','manifest.json');
    if(realpathSync(file)!==file) return false;
    const run=JSON.parse(readFileSync(file,'utf8'));
    return run.retention==='atelier-qa-v1' && !run.pinned && !run.winner &&
      run.passed===name.endsWith('-previous') && Array.isArray(run.files) &&
      ![path,join(path,'evidence')].some(dir=>readdirSync(dir).includes('.pin'));
  } catch { return false; }
}
let total=0, reclaim=0;
for(const name of readdirSync(root).sort()) {
  const path=join(root,name), bytes=size(path);
  total+=bytes;
  if (!eligible(path,name)) continue;
  reclaim+=bytes;
  console.log(flag?'Removing':'Would remove',path,bytes,'bytes');
  if(flag) rmSync(path,{recursive:true});
}
console.log(total,'bytes before cleanup,',reclaim,flag?'bytes removed':'bytes eligible (dry run)');
