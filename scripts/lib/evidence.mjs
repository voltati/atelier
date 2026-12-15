import { lstatSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function assertViewport(page, [width,height], label) {
  const actual = await page.evaluate(()=>[innerWidth,innerHeight]);
  if (actual[0] !== width || actual[1] !== height)
    throw Error(label+': CSS viewport '+actual.join('x')+' expected '+width+'x'+height+'. Check viewport meta and overflow');
}

export function finishEvidence(runDir, latest, manifest) {
  const dir = join(runDir,'evidence');
  manifest.retention = 'atelier-qa-v1';
  for (const file of manifest.files) {
    if (!statSync(join(dir,file)).size) throw Error('Empty '+file);
  }
  writeFileSync(join(dir,'manifest.json'), JSON.stringify(manifest,null,2));
  if (!manifest.passed) return runDir;

  const previous = runDir+'-previous';
  const replace = lstatSync(latest,{throwIfNoEntry:false});
  if (replace) renameSync(latest,previous);
  try { renameSync(runDir,latest); }
  catch (error) {
    if (replace) renameSync(previous,latest);
    throw error;
  }
  return latest;
}
