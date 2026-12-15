import {parse} from 'acorn';
import {parse as parseHTML} from 'parse5';
import {simple, ancestor} from 'acorn-walk';
import {parseRobotsHeader, parseRobotsMeta, blocksProduction} from './lib/robots.mjs';
// Build the folder to upload: only the files the site really uses, nothing from the workshop.
// node publish.mjs <siteDir> [--out dist] [--preview https://preview.example.org] [--prod https://example.org] [--index] [--zip]
//   --preview  rewrite absolute links (canonical, og:image, sitemap, JSON-LD) from the production
//              origin to the preview origin, so WhatsApp previews and the sitemap work on the draft
//   --prod     production origin; default: read from <link rel="canonical"> in index.html
//   --index    let search engines index it (default: a draft, _headers sends X-Robots-Tag: noindex)
//   --zip      also write <siteDir>/<name>-site.zip with the files at the zip root
// Skipped: dot-folders, _folders (_v1, _work), img/src, *.md, *.sh, *.zip, *.json sidecars,
// captures/, node_modules/, and any file no page, stylesheet or script names (unused vendor/ too).
import { openSync, constants, readdirSync, lstatSync, realpathSync, readFileSync, writeFileSync, mkdirSync,
  mkdtempSync, renameSync, rmSync } from 'node:fs';
import { join, relative, dirname, basename, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

const [source, ...args] = process.argv.slice(2);
const flags = new Map();
while (args.length) {
  const key = args.shift();
  if (flags.has(key)) throw Error('Duplicate ' + key);
  if (['--zip','--index'].includes(key)) flags.set(key, true);
  else if (['--out','--preview','--prod','--assets'].includes(key) && args[0] && !args[0].startsWith('--'))
    flags.set(key, args.shift());
  else throw Error('Invalid option or missing value: ' + key);
}
if (!source || source.startsWith('-') || (flags.get('--out') ?? 'dist') !== 'dist')
  throw Error('Usage: publish.mjs SITE [--out dist] [--assets list.json] [--preview ORIGIN | --index] [--prod ORIGIN] [--zip]');
const site = resolve(source);
if (realpathSync(site) !== site || site === '/') throw Error('Use a real site directory');
const out = join(site, 'dist');
const owner = join(site, '.dist.sha256');
const zip = join(site, basename(site) + '-site.zip');
const exists = path => lstatSync(path, {throwIfNoEntry:false});
function regular(path) {
  const st = lstatSync(path);
  if (!st.isFile()) throw Error('Expected regular file: ' + path);
  return readFileSync(path);
}
function digest(dir) {
  const hash = createHash('sha256').update(site);
  function visit(path) {
    for (const name of readdirSync(path).sort()) {
      const file = join(path,name);
      hash.update(JSON.stringify(relative(dir,file)));
      if (lstatSync(file).isDirectory()) visit(file);
      else hash.update(createHash('sha256').update(regular(file)).digest());
    }
  }
  visit(dir);
  return hash.digest('hex');
}
function ownership() {
  const state = exists(owner) ? JSON.parse(regular(owner)) : {};
  if (exists(out) && (!lstatSync(out).isDirectory() || !state.build || state.build !== digest(out)))
    throw Error('Unowned or modified dist. Move it aside manually.');
  if ((flags.has('--zip') || state.zip) && exists(zip) && state.zip !== createHash('sha256').update(regular(zip)).digest('hex'))
    throw Error('Unowned or modified zip');
  return state;
}
// The inherited descriptor shares the directory lock until this process exits,
// including staging, ownership recheck, replacement and any rollback.
const siteFd = openSync(site, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
const lock = spawnSync('flock',['-w','30','3'],{stdio:['ignore','ignore','inherit',siteFd]});
if (lock.status !== 0) throw Error('Cannot lock site (busy or flock unavailable): '+site);
const state = ownership();
const files = [];
const siteDirs = new Set();
const SKIP_DIR = new Set(['node_modules', 'captures', 'dist', 'shots']);
const SKIP_FILE = /\.(md|sh|zip|py|log|psd|ai|sketch|fig)$|\.(webp|jpe?g|png|avif|gif)\.json$|^(package(-lock)?\.json|\.DS_Store)$/i;


(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const rel = relative(site, p);
    if (lstatSync(p).isSymbolicLink()) throw Error("Symlink: " + p);
    if (lstatSync(p).isDirectory()) {
      if (name.startsWith('.') || name.startsWith('_') || SKIP_DIR.has(name) || p === out || rel === join('img', 'src')) continue;
      siteDirs.add(rel);
      walk(p);
    } else if (!name.startsWith('.') && !name.startsWith('_') && !SKIP_FILE.test(name) || ['_headers','_redirects'].includes(rel)) files.push(rel);
  }
})(site);

// keep: every page, the root files hosts and crawlers ask for, and whatever the pages, their
// stylesheets and scripts reference. Dynamic resources are declared via --assets.
const ROOT_KEEP = /^(robots\.txt|sitemap\.xml|favicon\.(svg|ico|png)|apple-touch-icon\.png|site\.webmanifest|manifest\.json|_headers|_redirects|CNAME|og\.(jpe?g|png))$/i;

const read = f => regular(join(site,f)).toString();
function origin(value) {
  if (!value) return '';
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.href !== url.origin + '/') throw Error('Expected HTTP(S) origin');
  return url.origin;
}
const preview = origin(flags.get('--preview'));
const index = flags.has('--index');
if (index && preview) throw Error('Preview must be noindex');
const sources = Object.fromEntries(files.filter(f=>/\.(html|css|svg)$/i.test(f)).map(f=>[f,read(f)]));
const scans = JSON.parse(execFileSync('python3',[
  '-I','-B',join(import.meta.dirname,'lib','asset-refs.py')
],{input:JSON.stringify(sources),maxBuffer:64*1024*1024}));
const homeRefs = scans['index.html'];
if (!homeRefs) throw Error('Missing index.html');
const canonical = homeRefs.canonical && /^https?:\/\//i.test(homeRefs.canonical)
  ? new URL(homeRefs.canonical).origin : '';
const prod = origin(flags.get('--prod') || canonical);
if ((preview && !prod) || (canonical && canonical !== prod)) throw Error('Missing or inconsistent production origin. Check canonical and --prod');
const keep = new Set(files.filter(f => /\.html$/i.test(f) || ROOT_KEEP.test(f)));
const declared = new Set();
if (flags.has('--assets')) {
  const list = JSON.parse(regular(flags.get('--assets')));
  if (!Array.isArray(list)) throw Error('Expected JSON array of site-relative paths');
  for (const f of list) {
    if (!files.includes(f)) throw Error('Unknown asset: ' + f);
    declared.add(f);
    keep.add(f);
  }
}
const local = prod || 'https://local.invalid';
function replaceOrigin(text) {
  return text.replace(/(?:https?:)?(?:\\?\/){2}[^\s\\/"'<>?#),;]+/gi, host => {
    try {
      return new URL(host.replaceAll('\\/','/'),local).origin === prod
        ? host.includes('\\/') ? preview.replaceAll('/','\\/') : preview : host;
    } catch { return host; }
  });
}
const CSS_STRING = `(?:"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')`;
const CSS_TOKEN = new RegExp(
  `\\/\\*[\\s\\S]*?\\*\\/` +
  `|(@import\\s*)(${CSS_STRING})` +
  `|(\\burl\\(\\s*)(${CSS_STRING}|(?:\\\\.|[^)"'\\\\])*)(\\s*\\))` +
  `|((?:-webkit-)?image-set\\()` +
  `|([()])` +
  `|(${CSS_STRING})`,
  'gi'
);
function rewriteCss(value) {
  const contexts = [];
  return value.replace(CSS_TOKEN, (match, impPre, impStr, urlPre, urlVal, urlPost, setOpen, paren, str) => {
    if (setOpen) { contexts.push('set'); return match; }
    if (paren === '(') { contexts.push('paren'); return match; }
    if (paren === ')') { contexts.pop(); return match; }
    if (impStr) return impPre + replaceOrigin(impStr);
    if (urlVal !== undefined) return urlPre + replaceOrigin(urlVal) + urlPost;
    if (str && contexts.at(-1) === 'set') return replaceOrigin(str);
    return match;
  });
}
function rewriteStyleAttr(attrText) {
  const m = /^(\s*style\s*=\s*)(["']?)([\s\S]*)\2$/i.exec(attrText);
  if (!m) return rewriteCss(attrText);
  return m[1] + m[2] + rewriteCss(m[3]) + m[2];
}
function rewriteJson(text, file, strict) {
  if (!strict && !text.trim()) return text;
  let parsed;
  try { parsed = JSON.parse(text); }
  catch (error) {
    if (strict) throw Error(file + ': ' + error.message);
    return text;
  }
  let changed = false;
  function walkJson(val) {
    if (typeof val === 'string') {
      if (/^(?:https?:)?\/\//i.test(val)) {
        try {
          if (new URL(val, local).origin === prod) {
            const next = replaceOrigin(val);
            if (next !== val) { changed = true; return next; }
          }
        } catch {}
      }
      return val;
    }
    if (Array.isArray(val)) return val.map(walkJson);
    if (val && typeof val === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(val)) out[k] = walkJson(v);
      return out;
    }
    return val;
  }
  const next = walkJson(parsed);
  if (!changed) return text;
  const serialized = JSON.stringify(next);
  return strict ? serialized : serialized.replace(/<\//g, '<\\/');
}
function rewriteJs(text) {
  let tree;
  try { tree = parse(text, {ecmaVersion: 'latest', sourceType: 'module'}); }
  catch {
    try { tree = parse(text, {ecmaVersion: 'latest', sourceType: 'script'}); }
    catch { return text; }
  }
  const patches = [];
  simple(tree, {
    Literal(node) {
      if (typeof node.value !== 'string') return;
      const raw = text.slice(node.start, node.end);
      const quote = raw[0];
      const inner = raw.slice(1, -1);
      const nextInner = replaceOrigin(inner);
      if (nextInner !== inner) {
        patches.push({start: node.start, end: node.end, value: quote + nextInner + quote});
      } else {
        const nextVal = replaceOrigin(node.value);
        if (nextVal !== node.value) {
          patches.push({start: node.start, end: node.end, value: JSON.stringify(nextVal)});
        }
      }
    },
    TemplateLiteral(node) {
      for (const q of node.quasis) {
        const raw = text.slice(q.start, q.end);
        const next = replaceOrigin(raw);
        if (next !== raw) patches.push({start: q.start, end: q.end, value: next});
      }
    }
  });
  for (const {start, end, value} of patches.sort((a, b) => b.start - a.start))
    text = text.slice(0, start) + value + text.slice(end);
  return text;
}
// Apply edits to original source ranges so formatting and prose survive a preview.
function rewrite(file,text) {
  if (!preview) return text;
  if (/\.css$/i.test(file)) return rewriteCss(text);
  if (/\.m?js$/i.test(file)) return rewriteJs(text);
  if (/\.(?:json|webmanifest)$/i.test(file)) return rewriteJson(text, file, true);
  if (!/\.(?:html|svg)$/i.test(file)) return replaceOrigin(text);
  const patches=[];
  function edit(location,transform) {
    if(!location) return;
    const {startOffset:start,endOffset:end}=location;
    const original=text.slice(start,end), value=transform(original);
    if(value!==original) patches.push({start,end,value});
  }
  function visit(node) {
    for(const [name,location] of Object.entries(node.sourceCodeLocation?.attrs||{})) {
      if(name==='style') edit(location,rewriteStyleAttr);
      else if(/^(?:href|src|srcset|imagesrcset|poster|action|formaction|xlink:href|data(?:-.+)?)$/.test(name) ||
          name==='content' && node.tagName==='meta') edit(location,replaceOrigin);
    }
    for(const child of node.childNodes||[]) {
      if(child.nodeName==='#text' && node.tagName==='style') {
        edit(child.sourceCodeLocation,rewriteCss);
      } else if(child.nodeName==='#text' && node.tagName==='script' && !node.attrs?.some(a=>a.name==='src')) {
        const type=(node.attrs?.find(a=>a.name==='type')?.value||'').split(';')[0].trim().toLowerCase();
        if(type==='application/ld+json') edit(child.sourceCodeLocation,v=>rewriteJson(v,file,false));
        else if(['','module','text/javascript','application/javascript'].includes(type)) edit(child.sourceCodeLocation,rewriteJs);
      } else {
        visit(child);
      }
    }
    if(node.content) visit(node.content);
  }
  visit(parseHTML(text,{sourceCodeLocationInfo:true}));
  for(const {start,end,value} of patches.sort((a,b)=>b.start-a.start))
    text=text.slice(0,start)+value+text.slice(end);
  return text;
}
const available = new Set(files);
const stagedText = new Map();
const work = [], visited = new Set();
function enqueue(file, doc) {
  keep.add(file);
  const key = JSON.stringify([file,doc]);
  if (!visited.has(key)) {
    visited.add(key);
    work.push([file,doc]);
  }
}
for (const file of keep) enqueue(file,local+'/'+file);

function dependency(file, ref, base, doc, required=true, nav=false) {
  ref = ref.trim();
  if (!ref || /^[#?]/.test(ref)) return;
  let path;
  try {
    const url = new URL(ref,base);
    if (url.origin !== local && url.origin !== preview) return;
    path = decodeURIComponent(url.pathname.slice(1).replace(/%(?![\da-f]{2})/gi,'%25'));
  } catch {
    if (!required) return;
    throw Error('Invalid URL in '+file+': '+ref);
  }
  if (nav) {
    if (path.endsWith('/') || !path) path += 'index.html';
    if (!available.has(path) && available.has(path+'/index.html')) path += '/index.html';
  }
  if (available.has(path) && !keep.has(path)) console.log(required?'Dependency':'Inferred',file,'->',path);
  if (available.has(path)) enqueue(path,/\.m?js$/i.test(path) ? doc : local+'/'+path);
  else if (required) throw Error('Missing local asset in '+file+': '+ref);
}

const ASSET_EXT = /\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|otf|mp4|webm|mp3|wav|ogg|pdf|json|css|m?js|webmanifest|xml)$/i;
const ASSET_PREFIX = /^(?:\.{0,2}\/)?[^\s/\\:?#"'<>|=,;+*](?:[^\r\n/\\:?#"'<>|=,;+*]*[^\s/\\:?#"'<>|=,;+*])?\//;
const DOM_CONSTRUCTORS = new Set(['Image', 'Audio', 'HTMLImageElement', 'HTMLMediaElement', 'HTMLAudioElement', 'HTMLVideoElement']);
const DOM_FACTORIES = new Set(['createElement', 'createElementNS', 'querySelector', 'getElementById', 'closest', 'cloneNode']);

function isAssetSink(node, ancestors) {
  let child = node;
  for (let i = ancestors.length - 2; i >= 0; i--) {
    const parent = ancestors[i];
    if (parent.type === 'ConditionalExpression' && (parent.consequent === child || parent.alternate === child)) {
      child = parent;
      continue;
    }
    if (parent.type === 'LogicalExpression' && (parent.left === child || parent.right === child)) {
      child = parent;
      continue;
    }
    if (parent.type === 'AssignmentExpression' && parent.right === child &&
        parent.left.type === 'MemberExpression' && !parent.left.computed &&
        ['src', 'poster', 'href', 'srcset'].includes(parent.left.property?.name)) {
      return true;
    }
    if (parent.type === 'CallExpression') {
      const callee = parent.callee;
      if (callee.type === 'MemberExpression' && !callee.computed &&
          callee.property?.name === 'setAttribute' && parent.arguments[1] === child &&
          parent.arguments[0]?.type === 'Literal' && typeof parent.arguments[0].value === 'string' &&
          /^(?:src|srcset|poster|href)$/i.test(parent.arguments[0].value)) {
        return true;
      }
      if (parent.arguments[0] === child && (
          (callee.type === 'Identifier' && callee.name === 'fetch') ||
          (callee.type === 'MemberExpression' && !callee.computed && callee.property?.name === 'fetch'))) {
        return true;
      }
    }
    if (parent.type === 'NewExpression' && parent.arguments[0] === child) {
      const callee = parent.callee;
      if ((callee.type === 'Identifier' && callee.name === 'URL') ||
          (callee.type === 'MemberExpression' && !callee.computed && callee.property?.name === 'URL')) {
        return true;
      }
    }
    if (parent.type === 'ImportExpression' && parent.source === child) {
      return true;
    }
    return false;
  }
  return false;
}

function isDomReceiver(obj) {
  if (!obj) return false;
  if (obj.type === 'ThisExpression') return true;
  if (obj.type === 'NewExpression') {
    const callee = obj.callee;
    if (callee.type === 'Identifier' && DOM_CONSTRUCTORS.has(callee.name)) return true;
    if (callee.type === 'MemberExpression' && !callee.computed && DOM_CONSTRUCTORS.has(callee.property?.name)) return true;
  }
  if (obj.type === 'CallExpression') {
    const callee = obj.callee;
    if (callee.type === 'MemberExpression' && !callee.computed && DOM_FACTORIES.has(callee.property?.name)) return true;
    if (callee.type === 'Identifier' && DOM_FACTORIES.has(callee.name)) return true;
  }
  return false;
}

function flattenPlus(node, parts = []) {
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    flattenPlus(node.left, parts);
    flattenPlus(node.right, parts);
  } else {
    parts.push(node);
  }
  return parts;
}

function staticString(node) {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked ?? '';
  return null;
}

function script(file, body, base, doc) {
  let tree;
  try { tree=parse(body,{ecmaVersion:'latest',sourceType:'module'}); }
  catch {
    try { tree=parse(body,{ecmaVersion:'latest',sourceType:'script'}); }
    catch (error) { throw Error(file+': '+error.message); }
  }
  function moduleRef({source}) {
    if (!source) return;
    if (typeof source.value !== 'string') throw Error('Unverified dynamic import in '+file);
    if (/^(?:\.{0,2}\/|https?:)/.test(source.value)) dependency(file,source.value,base,doc);
  }
  function family(prefix, suffix='', inSink=false) {
    if (!ASSET_PREFIX.test(prefix)) return;
    let url;
    try { url = new URL(prefix, doc); } catch { return; }
    if (url.origin !== local && url.origin !== preview) return;
    const start = decodeURIComponent(url.pathname.slice(1).replace(/%(?![\da-f]{2})/gi, '%25'));
    const cleanSuffix = suffix.replace(/[?#].*$/, '');
    const dir = start.slice(0, start.lastIndexOf('/'));
    if (!inSink && !ASSET_EXT.test(cleanSuffix) && !ASSET_EXT.test(start) && !siteDirs.has(dir)) return;
    if (![...declared].some(f => f.startsWith(start) && f.endsWith(cleanSuffix)))
      throw Error('Declare dynamic '+prefix+' resources in '+file+' with --assets');
  }
  ancestor(tree,{
    ImportDeclaration:moduleRef, ImportExpression:moduleRef,
    ExportNamedDeclaration:moduleRef, ExportAllDeclaration:moduleRef,
    TemplateLiteral(node, _state, ancestors) {
      if (!node.expressions.length) return;
      const parent = ancestors.at(-2);
      if (parent?.type === 'BinaryExpression' && parent.operator === '+') return;
      family(node.quasis[0].value.cooked || '', node.quasis.at(-1).value.cooked || '', isAssetSink(node, ancestors));
    },
    BinaryExpression(node, _state, ancestors) {
      if (node.operator !== '+') return;
      const parent = ancestors.at(-2);
      if (parent?.type === 'BinaryExpression' && parent.operator === '+') return;
      const parts = flattenPlus(node);
      let i = 0, prefix = '';
      while (i < parts.length) {
        const s = staticString(parts[i]);
        if (s === null) break;
        prefix += s;
        i++;
      }
      if (i === parts.length) return;
      if (parts[i].type === 'TemplateLiteral') prefix += parts[i].quasis[0].value.cooked ?? '';
      let j = parts.length - 1, suffix = '';
      while (j > i) {
        const s = staticString(parts[j]);
        if (s === null) break;
        suffix = s + suffix;
        j--;
      }
      if (j >= i && parts[j].type === 'TemplateLiteral') suffix = (parts[j].quasis.at(-1).value.cooked ?? '') + suffix;
      if (prefix) family(prefix, suffix, isAssetSink(node, ancestors));
    },
    Literal({value}) {
      if (typeof value==='string' && /\.(?:png|webp|gif|avif|jpe?g|svg|woff2?|mp4|webm|json)(?:[?#]|$)/i.test(value))
        dependency(file,value,doc,doc,false);
    },
    AssignmentExpression({left,right}) {
      if (left.type !== 'MemberExpression' || left.computed) return;
      if (!['src','poster'].includes(left.property?.name)) return;
      if (right.type !== 'Literal' || typeof right.value !== 'string') return;
      const looksAsset = right.value.includes('/') || /\.[a-z0-9]{1,12}(?:[?#]|$)/i.test(right.value);
      if (looksAsset || isDomReceiver(left.object)) dependency(file,right.value,doc,doc);
    }
  });
}
const isPlainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
for (const [file,originDoc] of work) {
  if (!/\.(html|css|m?js|webmanifest|json|svg|txt|xml)$/i.test(file)) continue;
  const body = sources[file] ?? read(file);
  const base = local+'/'+file;
  if (Object.hasOwn(scans,file)) {
    const info = scans[file];
    const doc = new URL(info.base ?? '',base).href;
    for (const ref of info.refs) dependency(file,ref,doc,doc,true,false);
    for (const ref of info.nav_refs ?? []) dependency(file,ref,doc,doc,true,true);
    for (const ref of info.optional) dependency(file,ref,doc,doc,false,false);
    for (const code of info.scripts) script(file,code,doc,doc);
  } else if (/\.m?js$/i.test(file)) script(file,body,base,originDoc);
  else if (/webmanifest$|manifest\.json$/i.test(file)) {
    let manifest;
    try { manifest=JSON.parse(body); }
    catch (error) { throw Error(file+': '+error.message); }
    if (!isPlainObject(manifest)) throw Error('Invalid manifest '+file+': expected JSON object');
    const images=(group,prefix)=>{
      for (const key of ['icons','screenshots']) {
        const list = group[key];
        if (list === undefined) continue;
        if (!Array.isArray(list)) throw Error('Invalid manifest '+file+' '+prefix+key+': expected array');
        for (const [i,image] of list.entries()) {
          const itemPath = file+' '+prefix+key+'['+i+']';
          if (!isPlainObject(image)) throw Error('Invalid manifest '+itemPath+': expected object');
          const field = itemPath+'.src';
          if (typeof image.src !== 'string' || !image.src.trim()) throw Error('Missing '+field);
          dependency(field,image.src,base,base);
        }
      }
    };
    images(manifest,'');
    if (manifest.shortcuts !== undefined) {
      if (!Array.isArray(manifest.shortcuts)) throw Error('Invalid manifest '+file+' shortcuts: expected array');
      for (const [i,shortcut] of manifest.shortcuts.entries()) {
        if (!isPlainObject(shortcut)) throw Error('Invalid manifest '+file+' shortcuts['+i+']: expected object');
        images(shortcut,'shortcuts['+i+'].');
      }
    }
  }
  stagedText.set(file,Buffer.from(rewrite(file,body)));
}
const block = '# BEGIN publisher draft\n/*\n  X-Robots-Tag: noindex\n# END publisher draft\n';
let headers = keep.has('_headers') ? read('_headers').replaceAll(block,'') : '';
let scope = '';
let applies = true;
for (const line of headers.split(/\r?\n/)) {
  if (!line.trim() || line.trim().startsWith('#')) continue;
  const rule = /^(?:(https?:\/\/[^/]+))?(\/.*)?$/i.exec(line.trim());
  if (rule) {
    const target = index ? prod : preview;
    // Without a known target, treat host-specific restrictions conservatively.
    applies = !rule[1] || !target || rule[1].includes('*') || new URL(rule[1]).origin === target;
    scope = rule[2] || '/';
  }
  if (!applies) continue;
  if (!index && /^\s*!\s*x-robots-tag/i.test(line)) throw Error('Draft robots override');
  const robotsHeader = /^\s*x-robots-tag\s*:(.*)$/i.exec(line);
  if (index && ['','/','/*','/index','/index.html'].includes(scope) && robotsHeader && blocksProduction(parseRobotsHeader(robotsHeader[1])))
    throw Error('Production noindex at ' + scope);
}
if (index && homeRefs.robots.some(value => blocksProduction(parseRobotsMeta('robots', value))))
  throw Error('Production homepage meta noindex');
if (!index) headers = headers.trimEnd() + (headers.trim() ? '\n' : '') + block;
if (headers) keep.add('_headers');

const temp = mkdtempSync(join(site,'.publish-'));
const stage = join(temp,'build');
const rollback = [];
let preserve = false;
try {
  mkdirSync(stage);
  for (const file of keep) {
    const path = join(stage,file);
    mkdirSync(dirname(path),{recursive:true});
    const bytes = file === '_headers' ? Buffer.from(headers) :
      stagedText.get(file) ?? regular(join(site,file));
    writeFileSync(path, bytes);
    if (!regular(path).equals(bytes)) throw Error('Copy failed: ' + file);
  }
  if (!regular(join(stage,'index.html')).length) throw Error('Empty index');
  state.build = digest(stage);
  const changes = [[stage,out]];
  if (flags.has('--zip') || (state.zip && exists(zip))) {
    const archive = join(temp,'site.zip');
    execFileSync('python3',['-I','-B','-c','import shutil,sys; shutil.make_archive(sys.argv[1][:-4],"zip",sys.argv[2])',archive,stage]);
    state.zip = createHash('sha256').update(regular(archive)).digest('hex');
    changes.push([archive,zip]);
  }
  writeFileSync(join(temp,'owner'), JSON.stringify(state));
  changes.push([join(temp,'owner'),owner]);
  ownership();
  for (const [from,to] of changes) {
    const old = join(temp,'old-' + basename(to));
    if (exists(to)) {
      renameSync(to,old);
      rollback.push(() => renameSync(old,to));
    }
    renameSync(from,to);
    rollback.push(() => renameSync(to,from));
  }
} catch (error) {
  preserve = true;
  while (rollback.length) rollback.pop()();
  preserve = false;
  throw error;
} finally {
  if (!preserve) rmSync(temp,{recursive:true});
}
console.log(keep.size, 'files in', out, index ? 'production' : 'noindex draft');
