#!/usr/bin/env node
// Assemble a blind first-impression review from real, frozen opening frames.
// Never visit the contenders, execute their code or copy their other files.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { openingSizes, readOpening } from './lib/hero-pairs.mjs';
import { validateOptions } from './lib/options.mjs';
import { anonymousReview } from './lib/review-run.mjs';

export async function shortlist(sources, out, {browser:shared}={}) {
  if (sources.length<2 || sources.length>6 || !out)
    throw Error('Usage: shortlist.mjs PROOF/live PROOF/rival [OTHER/live …] --out PRIVATE_DIR');
  return anonymousReview('shortlist', sources, out, shared, ({blind, key}) => {
    for (const [label,source] of Object.entries(key)) {
      for (const device of Object.keys(openingSizes)) {
        const {pixels} = readOpening(source,device);
        writeFileSync(join(blind,label,device+'.png'),PNG.sync.write(pixels));
      }
    }
  });
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const args=validateOptions(process.argv.slice(2),['--out'],[],{maxPositionals:6});
  const {blind}=await shortlist(args.positionals,args.values['--out']);
  console.log('For the reviewer · '+blind);
  console.log('Share only this folder. Keep the adjacent key.json private until the vote is in.');
}
