// Use an installed engine. Never download a binary during site QA.
import {spawnSync} from 'node:child_process';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';

export function scanImpeccable(url, cwd, run=spawnSync, env=process.env) {
  const name=process.platform==='win32'?'impeccable.exe':'impeccable';
  const home=resolve(env.IMPECCABLE_HOME || join(homedir(),'.impeccable'));
  const candidates=env.IMPECCABLE_BIN ? [resolve(env.IMPECCABLE_BIN)] :
    [join(home,'bin',name),join(home,'bin','0.1.24',name),name];
  const options={encoding:'utf8',timeout:3000,env:{...env,IMPECCABLE_LAUNCHER_PROBE:'1'}};
  let engine;
  for (const bin of candidates) {
    const probe=run(bin,['engine-probe'],options);
    if (probe.status===0 && /^impeccable-engine\s+\S+/.test(probe.stdout)) {
      engine={bin,version:probe.stdout.trim().split(/\s+/)[1]};
      break;
    }
  }
  if (!engine) return {status:env.IMPECCABLE_BIN?'error':'unavailable',scans:[]};
  const scans=['1440x900','390x844'].map(viewport=>{
    const scan=run(engine.bin,['detect','--json','--viewport',viewport,url],
      {cwd,env,encoding:'utf8',timeout:60000,maxBuffer:12*1024*1024});
    if ([0,2].includes(scan.status)) {
      try {
        const findings=JSON.parse(scan.stdout);
        if (Array.isArray(findings) && findings.every(f=>typeof f?.antipattern==='string') &&
            (scan.status===0 || findings.length)) {
          return {viewport,status:scan.status===2?'findings':'clear',findings};
        }
      } catch { /* malformed output is an incomplete scan */ }
    }
    const reason=scan.error?.message || scan.stderr?.trim() || 'Unexpected detector output';
    return {viewport,status:'error',reason:reason.slice(0,400)};
  });
  const status=['error','findings'].find(s=>scans.some(scan=>scan.status===s)) || 'clear';
  return {version:engine.version,status,scans};
}
