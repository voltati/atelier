#!/usr/bin/env node
// Compare only projects in the collection the caller selected. Never write history.
import { readFileSync, readdirSync, lstatSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

if (process.argv[2] === '--proofs') {
  const [, , , output, ...paths] = process.argv;
  if (!output || !output.endsWith('.png') || paths.length < 2)
    throw Error('Usage: ledger.mjs --proofs OUT.png PROOF_FOLDER PROOF_FOLDER ...');
  const { compositionSheet } = await import('./lib/composition.mjs');
  const visits = paths.map(dir => {
    const path = join(dir,'proof.json');
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > 8_000_000) throw Error('Expected proof.json at '+dir);
    const row = JSON.parse(readFileSync(path,'utf8')).views?.live;
    if (!row?.phone?.frames?.open?.composition || !row?.desktop?.frames?.open?.composition)
      throw Error('Missing composition data in '+path);
    return row;
  });
  writeFileSync(output,compositionSheet(visits),{flag:'wx'});
  console.log('One row per project in input order. Opening studies show phone, desktop and short phone. Full visits show phone and desktop pairs for opening, decision and ending.');
  process.exit(0);
}

const [collection, current] = process.argv.slice(2);
if (!collection || !current) {
  console.error('Usage: node scripts/ledger.mjs COLLECTION CURRENT_FOLDER_NAME');
  process.exit(2);
}
const read = file => lstatSync(file,{throwIfNoEntry:false})?.isFile() ? readFileSync(file,'utf8') : '';
const normalize = s => s.trim().replace(/\s+/g,' ').toLowerCase();
function traits(dir) {
  const values = new Set();
  const notes = read(join(dir,'DESIGN.md'));
  for (const [,key,value] of notes.matchAll(/^(Concept|Desktop|Mobile|Sequence|Type|Palette):[ \t]*(.+)$/gmi)) {
    if (value.trim()) values.add(normalize(key+': '+value));
  }
  const css = read(join(dir,'css/site.css')).replace(/\/\*[\s\S]*?\*\//g,'');
  for (const [,key,value] of css.matchAll(/(font-family|--ground|--accent)\s*:\s*([^;}]+)/gi)) {
    const v = normalize(value.split(key === 'font-family' ? ',' : ';')[0]).replace(/['"]/g,'');
    if (!/^(?:inherit|serif|sans-serif|monospace|system-ui|var\()/.test(v)) values.add(key+': '+v);
  }
  // Compare compositions even when the words or CSS token names change.
  const html=read(join(dir,'index.html')).replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
  const sections=[...html.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/gi)];
  const rhythm=sections.map(([,attrs,body])=>{
    if (/data-(?:qa-scene|sc-stage)/i.test(attrs+body)) return 'scene';
    if (/<(?:form|select|input)\b/i.test(body)) return 'input';
    if (/<(?:details|summary)\b/i.test(body)) return 'disclosure';
    if (/<(?:table|dl|ul|ol)\b/i.test(body)) return 'list';
    if (/<(?:picture|svg|video|img)\b/i.test(body)) return 'image';
    if (/<(?:button|a)\b/i.test(body)) return 'action';
    return 'text';
  });
  if(rhythm.length>=3 && new Set(rhythm).size>=2) values.add('section order: '+rhythm.join(' / '));
  for (const [,,value] of css.matchAll(/--(serif|sans|display|headline|body-font|font[-\w]*)\s*:\s*([^;}]+)/gi)){
    const face=normalize(value.split(',')[0]).replace(/['"]/g,'');
    if(/^[a-z][\w -]+$/.test(face) && !/^(?:inherit|serif|sans-serif|monospace|system-ui)$/.test(face))
      values.add('type family: '+face);
  }
  for(const [,selector,body] of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)){
    const title=/(?:\bh1\b|\.hero\b|\[data-headline\])/.test(selector);
    if(title && /text-align\s*:\s*center/i.test(body)) values.add('composition: centred opening type');
    if(/(?:\bbutton\b|\.btn\b|\.cta\b|nav\s+a\b|\[data-hero-cta\])/.test(selector)){
      const radius=body.match(/border-radius\s*:\s*([\d.]+)(px|rem|em|%)/i);
      if(!radius) continue;
      const n=Number(radius[1]);
      if(n>=(['em','rem'].includes(radius[2])?2:32)) values.add('control shape: deep rounding');
    }
  }
  return values;
}

const entries = new Map();
try {
  for (const entry of readdirSync(resolve(collection),{withFileTypes:true})) {
    if (!entry.isDirectory() || /^[._]/.test(entry.name) || entry.name === 'node_modules') continue;
    try { entries.set(entry.name,traits(join(collection,entry.name))); }
    catch { console.warn('WARN: cannot read design for '+entry.name); }
  }
} catch { console.warn('WARN: collection unavailable'); }
const selected = entries.get(current);
if (!selected?.size) console.log('No recorded design choices to compare.');
else {
  let matches = 0;
  for (const [name, values] of entries) {
    if (name === current) continue;
    const shared = [...values].filter(v=>selected.has(v));
    if (shared.length) {
      matches++;
      console.warn('WARN: matches '+name+' (advisory only): '+shared.join(' | '));
    }
  }
  console.log(matches+' similar projects. Reuse is allowed.');
}
