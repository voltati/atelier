// Anonymous studies and frozen shortlists use the same opening format.
// Keep the source map out of the reviewer packet, including on failure.
import { randomInt } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { glanceSheet } from './hero-pairs.mjs';
import { launch } from './pw.mjs';

export function reviewDirectory(out, kind) {
  const parent = resolve(out);
  let ancestor = parent;
  while (!lstatSync(ancestor, {throwIfNoEntry:false})) ancestor = dirname(ancestor);
  if (realpathSync(ancestor) !== ancestor) throw Error('Refusing linked ' + kind + ' directory');
  mkdirSync(parent, {recursive:true});
  if (realpathSync(parent) !== parent) throw Error('Refusing linked ' + kind + ' directory');
  return mkdtempSync(join(parent, kind + '-'));
}

const instructions = kind => `# Which direction deserves another day?

Open only glance.png. Record your immediate favourite, how each image feels and what you remember. Ties and neither are valid.

Now open each letter’s short, desktop and phone images in full colour. Judge hero across both formats, feeling, artwork and originality with equal weight. Where is the decisive encounter between two elements? Does it survive a short phone? Where do your choices differ up close? Are you comparing actual ideas or different levels of finish?

${kind === 'studies' ? `If a study lacks the defining detail needed to judge its premise, hold the vote. Keep your first impression. Name the letter, screen and missing detail, then request a fresh anonymous comparison after repair. A restrained design can be fully resolved.

Otherwise, pick` : 'Pick'} a direction to develop. Say what gives it force and the strongest reason to reject it. Distinguish a fixable crop or awkward control from a familiar premise. Give the most promising loss one concrete experiment that could change the decision. Save these choices before seeing later views, facts, timing or implementation.
`;

export async function anonymousReview(kind, sources, out, shared, draw) {
  const order = sources.map(p => realpathSync(p));
  if (new Set(order).size !== order.length) throw Error('Use different opening folders');
  for (let i=order.length-1; i>0; i--) {
    const j = randomInt(i+1);
    [order[i],order[j]] = [order[j],order[i]];
  }
  const key = Object.fromEntries(order.map((path,i) => ['ABCDEF'[i], path]));
  const dir = reviewDirectory(out, kind);
  const blind = join(dir,'blind');
  try {
    mkdirSync(blind);
    for (const label of Object.keys(key)) mkdirSync(join(blind,label));
    const browser = shared ?? await launch();
    try {
      await draw({dir, blind, browser, key});
      await glanceSheet(browser, blind, Object.keys(key));
    } finally { if (!shared) await browser.close(); }
    writeFileSync(join(blind,'READ-ME.md'), instructions(kind));
    writeFileSync(join(dir,'key.json'), JSON.stringify(key,null,2)+'\n', {mode:0o600});
    return {dir, blind};
  } catch (error) {
    // A partial lineup could quietly omit the strongest candidate.
    rmSync(dir, {recursive:true, force:true});
    throw error;
  }
}
