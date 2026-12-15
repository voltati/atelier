import {readFileSync,existsSync} from 'node:fs';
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
  const root=postcss.parse(css);
  root.walkComments(c=>c.remove());
  return root.toString();
}
export function styles(site) {
  const files=new Set(), origin='https://site.invalid/';
  function add(ref,base=origin) {
    const url=new URL(ref,base);
    if (url.origin!==new URL(origin).origin) return;
    const file=resolve(site,'.'+decodeURIComponent(url.pathname));
    if (!file.startsWith(resolve(site)+sep) || files.has(file) || !existsSync(file)) return;
    files.add(file);
    postcss.parse(readFileSync(file,'utf8')).walkAtRules('import',rule=>{
      const path=rule.params.match(/^(?:url\(\s*)?["']?([^"')\s]+)/i)?.[1];
      if(path) add(path,url);
    });
  }
  const nodes=elements(readFileSync(resolve(site,'index.html'),'utf8'));
  const base=nodes.find(n=>n.tagName==='base')?.attrs.find(a=>a.name==='href')?.value;
  for(const node of nodes.filter(n=>n.tagName==='link')) {
    const attrs=Object.fromEntries(node.attrs.map(a=>[a.name,a.value]));
    if (/\bstylesheet\b/i.test(attrs.rel) && attrs.href) add(attrs.href,new URL(base||'',origin));
  }
  return [...files];
}

// Inspect only executable scripts reached from this page and their literal imports.
import {parse as parseScript} from 'acorn';
import {simple} from 'acorn-walk';
export function scripts(site) {
  const origin='https://site.invalid';
  const nodes=elements(readFileSync(resolve(site,'index.html'),'utf8'));
  const attr=(node,name)=>node?.attrs.find(a=>a.name===name)?.value;
  const base=new URL(attr(nodes.find(n=>n.tagName==='base'),'href')||'/',origin);
  const seen=new Set(), sources=[];
  function load(ref,parent) {
    const url=new URL(ref,parent);
    if(url.origin!==origin) return;
    const file=resolve(site,'.'+decodeURIComponent(url.pathname));
    if(!file.startsWith(resolve(site)+sep) || seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    inspect(readFileSync(file,'utf8'),url);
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
