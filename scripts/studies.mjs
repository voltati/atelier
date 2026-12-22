#!/usr/bin/env node
// Render independent local studies. The first and second reviews use the
// same anonymous letters and the same browser visit, with no second render.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { captureViews, compareOpenings, staticFile } from './proof.mjs';
import { compositionSheet } from './lib/composition.mjs';
import { openingSizes } from './lib/hero-pairs.mjs';
import { validateOptions } from './lib/options.mjs';
import { anonymousReview } from './lib/review-run.mjs';
import { sheet } from './lib/sequence.mjs';
import { skillVersion, workflow } from './lib/version.mjs';

async function laterReview(browser, dir, views) {
  // Always align a decision with a decision and an ending with an ending.
  // A later view without a marked action is explicitly labelled as such.
  const rows = Object.entries(views).flatMap(([label, study]) =>
    ['phone','desktop'].flatMap(device => {
      const frames = study[device].frames;
      const decision = frames.choice ?? frames.focus;
      return [decision, frames.end].map(frame => ({
        file:join(label,frame.file), label:label+' · '+frame.label,
        width:openingSizes[device][0]*280/openingSizes[device][1]
      }));
    }));
  await sheet(browser, dir, 'visits.png', rows, 4, 1);
  writeFileSync(join(dir,'READ-ME.md'), `# Second review

Use the same letters as the opening vote. Start at visits.png. Each row shows phone and desktop at the decision and the end. Inspect the individual files, including any intermediate steps. Which of these later screens would you recognise without the opening? Where did the idea disappear?

An “After choice” frame follows a marked local action. A link or later view alone leaves the choice unverified. Try the actual sites before judging behaviour. Keep the first vote intact. Describe the smallest repair that would bring the best interaction to the strongest opening.
`);
}

export async function studies(sources, out, {browser:shared, visits=false}={}) {
  if (sources.length<2 || sources.length>3 || !out)
    throw Error('Usage: studies.mjs STUDY_A STUDY_B [STUDY_C] --out PRIVATE_DIR [--visits]');
  for (const source of sources) staticFile(realpathSync(source), '/');
  const views = {}, comparison = [], errors = [];
  const report = {skill:workflow, skillVersion, visualReview:'pending', openingsOnly:!visits, views, comparison, errors};
  const run = await anonymousReview('studies', sources, out, shared, async ({dir, blind, browser, key}) => {
    const later = join(dir,'later');
    if (visits) mkdirSync(later);
    for (const [label,root] of Object.entries(key)) {
      const after = join(later,label);
      if (visits) mkdirSync(after);
      const view = await captureViews(browser, {root}, join(blind,label), {openings:!visits, later:after});
      for (const [device,data] of Object.entries(view)) {
        for (const error of data.errors) errors.push(label+' · '+device+' · '+error);
      }
      for (const [other,previous] of Object.entries(views)) {
        comparison.push(...compareOpenings(previous,view,[other,label]).map(note => other+' / '+label+' · '+note));
      }
      views[label] = view;
    }
    writeFileSync(join(dir,'structure.png'), compositionSheet(Object.values(views)));
    writeFileSync(join(dir,'studies.json'), JSON.stringify(report,null,2)+'\n');
    if (visits) await laterReview(browser, later, views);
  });
  return {...run, report};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = validateOptions(process.argv.slice(2),['--out'],['--visits'],{maxPositionals:3});
  const visits = args.flags.has('--visits');
  const {dir,blind,report} = await studies(args.positionals, args.values['--out'], {visits});
  console.log('Study set · '+dir);
  if (report.errors.length) {
    for (const error of report.errors) console.error(error);
    console.error('Inspect the affected frames and correct capture errors before voting.');
    process.exitCode = 1;
  } else {
    console.log('First impression · '+blind);
    console.log('Read blind/READ-ME.md before voting. If a defining detail is missing, repair the study and rerun the comparison.');
    if (visits) console.log('After the opening verdict · '+join(dir,'later'));
    console.log('Keep key.json, structure.png and studies.json private. Visual judgment is pending.');
  }
}
