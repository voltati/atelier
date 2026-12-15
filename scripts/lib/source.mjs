import {readFileSync,realpathSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {parse} from 'parse5';
import postcss from 'postcss';

export function elements(html) {
  const result=[];
  function walk(node) {
    if (node.tagName) result.push(node);
    node.childNodes?.forEach(walk);
  }
  walk(parse(html));
  return result;
}
export function activeCSS(css) {
  let out='', i=0;
  const n=css.length;
  while (i<n) {
    const ch=css[i];
    if (ch==='"' || ch==="'") {
      const quote=ch;
      out+=ch;
      i++;
      while (i<n) {
        const c=css[i];
        out+=c;
        i++;
        if (c==='\\' && i<n) {
          out+=css[i];
          i++;
        } else if (c===quote) {
          break;
        }
      }
      continue;
    }
    if (ch==='/' && css[i+1]==='*') {
      i+=2;
      while (i<n && !(css[i]==='*' && css[i+1]==='/')) i++;
      if (i<n) i+=2;
      out+=' ';
      continue;
    }
    if ((ch==='u' || ch==='U') && css.slice(i,i+4).toLowerCase()==='url(' && (i===0 || !/[a-z0-9_-]/i.test(css[i-1]))) {
      let j=i+4;
      while (j<n && /\s/.test(css[j])) j++;
      if (j<n && css[j]!=='"' && css[j]!=="'") {
        out+=css.slice(i,j);
        i=j;
        while (i<n) {
          const c=css[i];
          out+=c;
          i++;
          if (c==='\\' && i<n) {
            out+=css[i];
            i++;
          } else if (c===')') {
            break;
          }
        }
        continue;
      }
    }
    out+=ch;
    i++;
  }
  return out.trim();
}
function parseUrl(ref,base) {
  try { return new URL(ref,base); }
  catch { return null; }
}
function baseUrl(nodes,origin) {
  const baseHref=nodes
    .filter(n=>n.tagName==='base')
    .map(n=>n.attrs?.find(a=>a.name==='href'))
    .find(Boolean)?.value;
  return (baseHref!==undefined ? parseUrl(baseHref,origin) : null) || new URL(origin);
}
function readIndex(site) {
  let realSite;
  try { realSite=realpathSync(site); }
  catch { return null; }
  const indexFile=resolve(site,'index.html');
  try {
    if (!statSync(indexFile).isFile()) return null;
    const realIndex=realpathSync(indexFile);
    const realSitePrefix=realSite.endsWith(sep) ? realSite : realSite+sep;
    if (!realIndex.startsWith(realSitePrefix)) return null;
    return {realSite,nodes:elements(readFileSync(indexFile,'utf8'))};
  } catch {
    return null;
  }
}
function resolveLocalFile(site,realSite,url,expectedOrigin) {
  if (!url || url.origin!==expectedOrigin) return null;
  let pathname;
  try { pathname=decodeURIComponent(url.pathname); }
  catch { return null; }
  const siteRoot=resolve(site);
  const sitePrefix=siteRoot.endsWith(sep) ? siteRoot : siteRoot+sep;
  const file=resolve(siteRoot,'.'+pathname);
  if (!file.startsWith(sitePrefix)) return null;
  try {
    if (!statSync(file).isFile()) return null;
    const realFile=realpathSync(file);
    const realSitePrefix=realSite.endsWith(sep) ? realSite : realSite+sep;
    if (!realFile.startsWith(realSitePrefix)) return null;
    return {file,realFile};
  } catch {
    return null;
  }
}
function extractImportTarget(params) {
  const clean=activeCSS(params);
  const urlQuoted=clean.match(/^url\(\s*(["'])((?:\\.|(?!\1).)*)\1\s*\)/i);
  if (urlQuoted) return urlQuoted[2].replace(/\\(.)/g,'$1');
  const urlBare=clean.match(/^url\(\s*([^)\s"']+)\s*\)/i);
  if (urlBare) return urlBare[1];
  const quoted=clean.match(/^(["'])((?:\\.|(?!\1).)*)\1/);
  if (quoted) return quoted[2].replace(/\\(.)/g,'$1');
  return null;
}
export function styles(site) {
  const origin='https://site.invalid/', expectedOrigin=new URL(origin).origin;
  const index=readIndex(site);
  if (!index) return [];
  const {realSite,nodes}=index;
  const ordered=[], visiting=new Set(), visited=new Set();
  function add(ref,base=origin) {
    const url=parseUrl(ref,base);
    const resolved=resolveLocalFile(site,realSite,url,expectedOrigin);
    if (!resolved || visiting.has(resolved.realFile) || visited.has(resolved.realFile)) return;
    visiting.add(resolved.realFile);
    try {
      postcss.parse(readFileSync(resolved.file,'utf8')).walkAtRules('import',rule=>{
        const target=extractImportTarget(rule.params);
        if (target) add(target,url);
      });
    } finally {
      visiting.delete(resolved.realFile);
    }
    visited.add(resolved.realFile);
    ordered.push(resolved.file);
  }
  const base=baseUrl(nodes,origin);
  for (const node of nodes.filter(n=>n.tagName==='link')) {
    const attrs=Object.fromEntries(node.attrs.map(a=>[a.name,a.value]));
    if (attrs.rel && /\bstylesheet\b/i.test(attrs.rel) && attrs.href) add(attrs.href,base);
  }
  return ordered;
}

// Inspect only executable scripts reached from this page and their literal imports.
import {parse as parseScript} from 'acorn';
import {simple} from 'acorn-walk';
export function scripts(site) {
  const origin='https://site.invalid';
  const index=readIndex(site);
  if (!index) return '';
  const {realSite,nodes}=index;
  const attr=(node,name)=>node?.attrs.find(a=>a.name===name)?.value;
  const base=baseUrl(nodes,origin);
  const seen=new Set(), sources=[];
  function load(ref,parent) {
    const url=parseUrl(ref,parent);
    const resolved=resolveLocalFile(site,realSite,url,origin);
    if (!resolved || seen.has(resolved.realFile)) return;
    seen.add(resolved.realFile);
    inspect(readFileSync(resolved.file,'utf8'),url);
  }
  function inspect(code,url) {
    sources.push(code);
    let tree;
    try { tree=parseScript(code,{sourceType:'module',ecmaVersion:'latest'}); }
    catch { return; } // Publisher reports syntax errors and checks classic scripts.
    const follow=({source})=>{
      if(typeof source?.value==='string' && /^(?:\.{0,2}\/|https?:)/.test(source.value)) load(source.value,url);
    };
    simple(tree,{ImportDeclaration:follow,ImportExpression:follow,ExportNamedDeclaration:follow,ExportAllDeclaration:follow});
  }
  for(const node of nodes) {
    if(node.tagName!=='script' || !/^(?:module|(?:text|application)\/javascript)?$/i.test(attr(node,'type')||'')) continue;
    const src=attr(node,'src');
    if(src) load(src,base);
    else inspect(node.childNodes.map(n=>n.value).join(''),base);
  }
  return sources.join('\n');
}
