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
  if (flags.has('--zip') && exists(zip) && state.zip !== createHash('sha256').update(regular(zip)).digest('hex'))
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
const SKIP_DIR = new Set(['node_modules', 'captures', 'dist', 'shots']);
const SKIP_FILE = /\.(md|sh|zip|mjs|py|log|psd|ai|sketch|fig)$|\.(webp|jpe?g|png|avif|gif)\.json$|^(package(-lock)?\.json|\.DS_Store)$/i;


(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const rel = relative(site, p);
    if (lstatSync(p).isSymbolicLink()) throw Error("Symlink: " + p);
    if (lstatSync(p).isDirectory()) {
      if (name.startsWith('.') || name.startsWith('_') || SKIP_DIR.has(name) || p === out || rel === join('img', 'src')) continue;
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
const scan = (file,body) => JSON.parse(execFileSync('python3',[
  '-I','-B',join(import.meta.dirname,'lib','asset-refs.py'), /\.css$/i.test(file) ? 'css' : 'html'
],{input:body,maxBuffer:32*1024*1024}));
const home = read('index.html');
const homeRefs = scan('index.html',home);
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
const rewrite = text => preview ? text.replace(/https?:\/\/[^\s/"'<>?#)]+/gi, host => {
  try { return new URL(host).origin === prod ? preview : host; }
  catch { return host; } // JS may contain interpolated URLs
}) : text;
const textFile = /\.(html|css|js|webmanifest|json|svg|txt|xml)$/i;
const available = new Set(files);
const stagedText = new Map();

function dependency(file, ref, required) {
  ref = ref.trim();
  if (!ref || ref.startsWith('#') || ref.startsWith('?')) return;
  const url = new URL(ref, local + '/' + file);
  if (url.origin !== local && url.origin !== preview) return;
  const path = decodeURIComponent(url.pathname.slice(1));
  if (available.has(path)) keep.add(path);
  else if (required) throw Error('Missing local asset in '+file+': '+ref);
}

function literals(file,body) {
  // Literal references in JS and structured metadata can be file- or document-relative.
  for (const [,dir] of body.matchAll(/(?:["'`])\/?(?:\.\/)?(img|fonts)\/[\w./-]*(?:\$\{|['"]\s*\+)/g)) {
    if (![...declared].some(path=>path.startsWith(dir+'/')))
      throw Error('Declare dynamic '+dir+' resources in '+file+' with --assets');
  }
  for (const [,ref] of body.matchAll(/["'`<]([^"'`<>\r\n]+?\.[a-z0-9]{1,12}(?:[?#][^"'`<>\r\n]*)?)["'`>]/gi)) {
    if (ref.includes('${')) continue;
    dependency(file,ref,false);
    if (/\.js$/i.test(file)) dependency('index.html',ref,false);
  }
}

// Set iteration follows transitive references and visits cycles only once.
// Stage the exact text that was checked, including rewritten preview origins.
for (const file of keep) {
  if (!textFile.test(file)) continue;
  const body = file === 'index.html' ? home : read(file);
  if (/\.(html|css|svg)$/i.test(file)) {
    const {refs,scripts,optional} = file === 'index.html' ? homeRefs : scan(file,body);
    for (const ref of refs) dependency(file,ref,true);
    for (const ref of optional) dependency(file,ref,false);
    for (const script of scripts) literals(file,script);
  } else literals(file,body);
  stagedText.set(file,Buffer.from(rewrite(body)));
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
  if (index && ['','/','/*','/index','/index.html'].includes(scope) && /^\s*x-robots-tag\s*:.*\b(noindex|none)\b/i.test(line))
    throw Error('Production noindex at ' + scope);
}
if (index && /<meta\b(?=[^>]*name\s*=\s*["']?(robots|googlebot|bingbot)\b)[^>]*\b(noindex|none)\b/i.test(home))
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
  if (flags.has('--zip')) {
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
