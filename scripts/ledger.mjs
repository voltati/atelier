#!/usr/bin/env node
// Compare only projects in the collection the caller selected. Never write history.
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';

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
