#!/usr/bin/env node
// WCAG 2.2 AA/AAA contrast checker for hex, rgb(), and OKLCH colors + CSS token matrix.
// Resolves CSS var(--alias) chains and checks both semantic (--ink/--ground) and luminance-inferred
// brand-named tokens (e.g. Italian --lacca, --asfalto, --ossa).
// Usage:
//   node contrast.mjs "#170F12/#FF78B4" "#FFFDF8/#170F12"
//   node contrast.mjs --pair "oklch(0.22 0.04 12)" "oklch(0.97 0.015 350)" [--json]
//   node contrast.mjs --css SITE/css/site.css [--json]
import postcss from 'postcss';
import { readFileSync } from 'node:fs';

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c) {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * (clamped ** (1 / 2.4)) - 0.055;
}

function oklchToSrgb(L, C, Hdeg) {
  const h = (Hdeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;

  const rl = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gl = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  const inGamut = rl >= -0.002 && rl <= 1.002 && gl >= -0.002 && gl <= 1.002 && bl >= -0.002 && bl <= 1.002;
  return { r: linearToSrgb(rl), g: linearToSrgb(gl), b: linearToSrgb(bl), inGamut };
}

export function parseColor(str) {
  const s = String(str || '').trim();
  const hex = s.match(/^#((?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8}))$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join('');
    if (h.length === 8 && h.slice(6).toLowerCase() !== 'ff')
      throw Error('Translucent color requires a known background: '+s);
    return { r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255, inGamut: true };
  }
  const rgb = s.match(/^rgba?\(([^()]*)\)$/i);
  if (rgb) {
    const parts=rgb[1].trim();
    const [channels,alpha,...extra]=parts.split('/');
    const values=parts.includes(',') ? parts.split(',').map(x=>x.trim()) : channels.trim().split(/\s+/);
    if (!parts.includes(',')) {
      if(values.length!==3) throw Error('Invalid RGB: '+s);
      if(alpha!==undefined) values.push(alpha.trim());
    }
    if (extra.length || ![3,4].includes(values.length) || !values.every(x=>/^[+-]?(?:\d*\.)?\d+%?$/.test(x) && Number.isFinite(parseFloat(x))))
      throw Error('Invalid RGB: '+s);
    const [r,g,b,a=1]=values.map((v,i)=>parseFloat(v)/(v.endsWith('%')?100:i===3?1:255));
    const clamp=v=>Math.max(0,Math.min(1,v));
    if (clamp(a)<1) throw Error('Translucent color requires a known background: '+s);
    return {r:clamp(r),g:clamp(g),b:clamp(b),inGamut:[r,g,b].every(v=>v>=0 && v<=1)};
  }
  const ok = s.match(/^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?(?:\s*\/\s*([+-]?(?:\d*\.)?\d+%?))?\s*\)$/i);
  if (ok) {
    if (ok[4] !== undefined) {
      const a = parseFloat(ok[4]) / (ok[4].endsWith('%') ? 100 : 1);
      if (Math.max(0, Math.min(1, a)) < 1) throw Error('Translucent color requires a known background: ' + s);
    }
    const L = ok[1].endsWith('%') ? parseFloat(ok[1]) / 100 : parseFloat(ok[1]);
    return oklchToSrgb(L, parseFloat(ok[2]), parseFloat(ok[3]));
  }
  throw new Error(`Unsupported solid color syntax: ${str}`);
}

export function luminance({ r, g, b }) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(c1, c2) {
  const l1 = luminance(c1);
  const l2 = luminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function toHex({ r, g, b }) {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function badge(r) {
  return r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large only' : 'FAIL';
}

const argv = process.argv.slice(2);
// --check makes non-AA pairs, missing tokens and gamut errors fatal.
const check=argv.includes('--check');
const asJson = argv.includes('--json');

if (argv.includes('--pair')) {
  const idx = argv.indexOf('--pair');
  const fgRaw = argv[idx + 1];
  const bgRaw = argv[idx + 2];
  if (!fgRaw || !bgRaw) { console.error('usage: contrast.mjs --pair "<fg>" "<bg>" [--json]'); process.exit(1); }
  const fg = parseColor(fgRaw);
  const bg = parseColor(bgRaw);
  const ratio = contrastRatio(fg, bg);
  if (check && (ratio<4.5 || !fg.inGamut || !bg.inGamut)) process.exitCode=1;
  const out = {
    fg: fgRaw, fgHex: toHex(fg), fgInGamut: fg.inGamut,
    bg: bgRaw, bgHex: toHex(bg), bgInGamut: bg.inGamut,
    ratio: +ratio.toFixed(2), aaNormal: ratio >= 4.5, aaLarge: ratio >= 3.0, aaaNormal: ratio >= 7.0,
    verdict: badge(ratio),
  };
  if (asJson) console.log(JSON.stringify(out, null, 2));
  else console.log(`${fgRaw} (${out.fgHex}) on ${bgRaw} (${out.bgHex}): ${out.ratio.toFixed(2)}:1 [${out.verdict}]`);
} else if (argv.includes('--css')) {
  const idx = argv.indexOf('--css');
  const file = argv[idx + 1];
  if (!file) { console.error('usage: contrast.mjs --css <site.css> [--json]'); process.exit(1); }
  const files = argv.flatMap((x,i)=>x==='--css' ? [argv[i+1]] : []);
  const base = {}, scopes = new Map(), missing = [];
  const roots = new Map();
  for (const path of files) {
    const css=postcss.parse(readFileSync(path,'utf8'),{from:path});
    css.walkRules(rule=>{
      const atConditions=[], parentSelectors=[];
      for(let node=rule.parent;node && node.type!=='root';node=node.parent) {
        if (node.type==='atrule') {
          if (node.name.toLowerCase()==='layer') continue;
          atConditions.unshift('@'+node.name+' '+node.params);
        } else if (node.selector) {
          parentSelectors.unshift(node.selector);
        }
      }
      for(const selector of rule.selectors) {
        const selectorPath=[...parentSelectors,selector].join(' ');
        const scope=[...atConditions,selectorPath].join(' ');
        const isRoot=atConditions.length===0 && /^(:root|html)$/.test(selectorPath);
        if (isRoot) {
          const defs=roots.get(selectorPath) ?? {};
          for(const decl of rule.nodes) {
            if(decl.type==='decl' && decl.prop.startsWith('--')) defs[decl.prop]=decl.value;
          }
          if(Object.keys(defs).length) roots.set(selectorPath,defs);
        } else {
          const entry=scopes.get(scope) ?? {atConditions,selectorPath,defs:{}};
          for(const decl of rule.nodes) {
            if(decl.type==='decl' && decl.prop.startsWith('--')) entry.defs[decl.prop]=decl.value;
          }
          if(Object.keys(entry.defs).length) scopes.set(scope,entry);
        }
      }
    });
  }
  Object.assign(base,roots.get('html'),roots.get(':root'));
  if (argv.includes('--require-root')) for (const key of ['--ink','--ground'])
    if (!(key in base)) missing.push('Missing root '+key);
  const result = {file,files,tokens:[],pairs:[],outOfGamut:[],coreFails:[],missing};
  const CORE_TOKENS = new Set(['--ink','--ground','--paper','--surface','--muted','--ink-muted']);
  const CYCLE = Symbol('cycle');
  const referencedBy = (defs, seedKeys) => {
    const needed = new Set(seedKeys);
    const queue = [...needed];
    while (queue.length) {
      const k = queue.pop();
      const val = defs[k];
      if (typeof val !== 'string') continue;
      for (const m of val.matchAll(/var\(\s*(--[\w-]+)/gi)) {
        if (!needed.has(m[1])) {
          needed.add(m[1]);
          queue.push(m[1]);
        }
      }
    }
    return needed;
  };
  let baseColorKeys = new Set();
  for (const [scope,entry] of [['base',{atConditions:[],selectorPath:'',defs:{}}],...scopes]) {
  const {atConditions,selectorPath,defs:overrides}=entry;
  const rawDefs = {...base};
  if (atConditions.length>0 && selectorPath!==':root' && selectorPath!=='html') {
    const condPrefix=atConditions.join(' ');
    Object.assign(
      rawDefs,
      scopes.get(condPrefix+' html')?.defs,
      scopes.get(condPrefix+' :root')?.defs,
      scopes.get(selectorPath)?.defs,
    );
  }
  Object.assign(rawDefs,overrides);
  const resolveVal = (name, seen = new Set()) => {
    if (seen.has(name)) return CYCLE;
    if (!(name in rawDefs)) return null;
    seen.add(name);
    const val = rawDefs[name];
    function resolveExpression(value) {
      const match=value.trim().match(/^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/i);
      if (!match) return value.trim();
      const resolved=resolveVal(match[1],new Set(seen));
      if (resolved===CYCLE) return CYCLE;
      if (resolved!==null) return resolved;
      return match[2]?resolveExpression(match[2]):null;
    }
    return resolveExpression(val);
  };
  const vars = {};
  for (const name of Object.keys(rawDefs)) {
    const val = resolveVal(name);
    if (!val || val===CYCLE) continue;
    try {
      const parsed=parseColor(val);
      vars[name]={raw:rawDefs[name],resolved:val,hex:toHex(parsed),parsed,lum:luminance(parsed)};
    } catch { /* Semantic tokens are reported below. */ }
  }
  if (scope==='base') {
    baseColorKeys=new Set(Object.keys(vars));
  } else {
    const seedKeys=new Set([
      ...Object.keys(vars),
      ...baseColorKeys,
      ...[...CORE_TOKENS].filter(k=>k in rawDefs),
    ]);
    const relevant=referencedBy(rawDefs,seedKeys);
    if (!Object.keys(overrides).some(k=>relevant.has(k))) continue;
  }
  const fgPat = /(?:^|-)(ink|fg|text|muted|error|success|warning|gold|accent|testo|inchiostro)(?:-|$)/i;
  const bgPat = /(?:^|-)(ground|bg|surface|paper|card|paint|band|door|blush|pink|yellow|mint|lilac|cream|dark|deep|accent|sfondo|carta|fondo)(?:-|$)/i;
  const keys = Object.keys(vars);
  let fgs = keys.filter((k) => fgPat.test(k));
  let bgs = keys.filter((k) => bgPat.test(k));
  // Fallback for Italian/brand-only token palettes: pair lightest/darkest extremes when semantic names aren't present
  if (!fgs.length || !bgs.length) {
    const sorted = [...keys].sort((a, b) => vars[a].lum - vars[b].lum);
    if (sorted.length >= 2) {
      if (!bgs.length) bgs = sorted.slice(0, 2).concat(sorted.slice(-2));
      if (!fgs.length) fgs = sorted.slice(0, 2).concat(sorted.slice(-2));
    }
  }
  const pairs = [];
  const seenPair = new Set();
  for (const bgKey of bgs) {
    for (const fgKey of fgs) {
      if (fgKey === bgKey) continue;
      const pk = `${fgKey}|${bgKey}`;
      if (seenPair.has(pk)) continue;
      seenPair.add(pk);
      const r = contrastRatio(vars[fgKey].parsed, vars[bgKey].parsed);
      pairs.push({
        fg: fgKey, bg: bgKey,
        fgHex: vars[fgKey].hex, bgHex: vars[bgKey].hex,
        ratio: +r.toFixed(2), verdict: badge(r),
      });
    }
  }
  // Core semantic pairs that MUST pass WCAG AA (>= 4.5:1) when both exist
  const coreChecks = [
    ['--ink', '--ground'],
    ['--ink', '--surface'],
    ['--ink', '--paper'],
    ['--ink-muted', '--ground'],
    ['--muted', '--ground'],
  ];
  const coreFails = [];
  for (const [fgK, bgK] of coreChecks) {
    if (vars[fgK] && vars[bgK]) {
      const r = contrastRatio(vars[fgK].parsed, vars[bgK].parsed);
      if (r < 4.5) coreFails.push(`${fgK} (${vars[fgK].hex}) on ${bgK} (${vars[bgK].hex}) = ${r.toFixed(2)}:1 < 4.5`);
    }
  }
  const outOfGamut = keys.filter((k) => !vars[k].parsed.inGamut);
  for (const key of Object.keys(rawDefs)) {
    if (['--ink','--ground','--paper','--surface','--muted','--ink-muted'].includes(key) && !vars[key])
      missing.push(scope+' unresolved '+key);
  }
  result.tokens.push(...keys.map(k=>({scope,name:k,raw:vars[k].raw,resolved:vars[k].resolved,hex:vars[k].hex,inGamut:vars[k].parsed.inGamut})));
  result.pairs.push(...pairs.map(pair=>({...pair,scope})));
  for (const key of ['coreFails','outOfGamut']) result[key].push(...(key==='coreFails'?coreFails:outOfGamut).map(msg=>scope+' '+msg));
  }
  if (!result.pairs.length) missing.push('No color pairs covered');
  if (check && (missing.length || result.coreFails.length || result.outOfGamut.length)) process.exitCode=1;
  if (asJson) console.log(JSON.stringify(result,null,2));
  else {
    for (const p of result.pairs) console.log(p.scope,p.fg,p.bg,p.ratio,p.verdict);
    for (const msg of [...result.coreFails,...result.outOfGamut,...missing]) console.error(msg);
  }
} else {
  const pos = argv.filter((a) => !a.startsWith('--'));
  if (!pos.length) {
    console.log('Usage:\n  contrast.mjs "#170F12/#FF78B4" ...\n  contrast.mjs --pair "<fg>" "<bg>" [--json]\n  contrast.mjs --css css/site.css [--json]');
    process.exit(1);
  }
  const findPairSlash = (str) => {
    let depth = 0;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === '(') depth++;
      else if (str[i] === ')') depth = Math.max(0, depth - 1);
      else if (str[i] === '/' && depth === 0) return i;
    }
    return -1;
  };
  const results = [];
  for (const p of pos) {
    const slash = findPairSlash(p);
    if (slash < 0) { console.error(`expected fg/bg pair: ${p}`); process.exit(1); }
    const a = p.slice(0, slash).trim();
    const b = p.slice(slash + 1).trim();
    const fg = parseColor(a);
    const bg = parseColor(b);
    const r = contrastRatio(fg, bg);
    if (check && (r < 4.5 || !fg.inGamut || !bg.inGamut)) process.exitCode = 1;
    const v = badge(r);
    results.push({ fg: a, bg: b, fgInGamut: fg.inGamut, bgInGamut: bg.inGamut, ratio: +r.toFixed(2), verdict: v });
    if (!asJson) console.log(`${a} on ${b}: ${r.toFixed(2)} ${v}`);
  }
  if (asJson) console.log(JSON.stringify(results, null, 2));
}
