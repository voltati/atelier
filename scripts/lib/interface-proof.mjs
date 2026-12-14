// A diagnostic view of authored type, controls and colour. Keep the original
// evidence intact. This deliberately suppresses large artwork for one frame.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function inspect(root) {
  const box=el=>el.getBoundingClientRect();
  const shown=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true}) && box(el).width && box(el).height;
  const first=(selector,filter=()=>true)=>[...root.querySelectorAll(selector)].find(el=>shown(el)&&filter(el));
  const later=el=>box(el).top>=innerHeight*.7;
  const nodes={
    name:first('.wordmark,.brand,header a,nav a,nav strong',el=>box(el).bottom>0),
    title:first('h1,[data-headline]'),
    action:first('[data-hero-cta]') || first('main a,main button',el=>box(el).top<innerHeight),
    reading:first('p',el=>later(el) && el.innerText.length>38),
    choice:first('button,summary,select,[role=tab],[data-qa-action]',later),
    figures:first('dd,time,td,[data-figure],strong,b',el=>later(el) && /\d/.test(el.textContent))
  };
  const roles={};
  for(const [role,el] of Object.entries(nodes)){
    if(!el)continue;
    const r=box(el), s=getComputedStyle(el);
    let background=null;
    for(let n=el;n;n=n.parentElement){
      const color=getComputedStyle(n).backgroundColor;
      if(color!=='rgba(0, 0, 0, 0)'){background=color;break;}
    }
    const range=document.createRange();
    range.selectNodeContents(el);
    const line=[...range.getClientRects()].find(r=>r.width>1&&r.height>1);
    roles[role]={
      x:Math.round((line || r).left+scrollX),y:Math.round(r.top+scrollY),
      width:Math.round((line || r).width),boxWidth:Math.round(r.width),height:Math.round(r.height),
      family:s.fontFamily.split(',')[0].replace(/["']/g,'').trim(),
      size:parseFloat(s.fontSize),weight:s.fontWeight,tracking:s.letterSpacing,
      ink:s.color,background,radius:s.borderTopLeftRadius,border:s.borderTopStyle,
      fill:s.backgroundColor!=='rgba(0, 0, 0, 0)',align:s.textAlign,
      trailingMark:/[↗→➜⟶]/.test(el.innerText || '') || !!el.querySelector(':scope > svg:last-child')
    };
  }
  // Resolve selectors without changing the app's DOM or attaching listeners.
  const path=el=>{
    const parts=[];
    for(;el.parentElement;el=el.parentElement)
      parts.unshift(':nth-child('+([...el.parentElement.children].indexOf(el)+1)+')');
    return [':root',...parts].join('>');
  };
  const media=[],backgrounds=[];
  for(const el of [root,...root.querySelectorAll('*')]){
    const r=box(el);
    if(r.bottom<0 || r.top>innerHeight || !r.width || !r.height)continue;
    const marked=el.hasAttribute('data-hero-media');
    if(!marked && (r.width<innerWidth*.18 || r.height<95))continue;
    if((marked || el.matches('picture,img,video,canvas,svg')) &&
       !el.querySelector('h1,a,button,[data-headline],p,nav') &&
       !el.matches('h1,a,button,[data-headline],p,nav')) media.push(path(el));
    if(getComputedStyle(el).backgroundImage!=='none') backgrounds.push(path(el));
  }
  const hide=(list,style)=>list.length?list.join(',')+'{'+style+'!important}':'';
  const selectors=Object.fromEntries(['title','action'].filter(k=>nodes[k]).map(k=>[k,path(nodes[k])]));
  // Compare the task and its handoff without relying on colour, copy or class names.
  const layout=area=>{
    if(!area)return;
    const find=selector=>[...area.querySelectorAll(selector)].find(shown);
    const heading=find('h2,h3,[role=heading]'), control=find('summary,button,input,select,[role=tab],a[href]');
    if(!heading || !control)return;
    const h=box(heading), c=box(control);
    const kind=control.getAttribute('role') || (control.localName==='input' ? control.type : control.localName);
    const order=c.top>=h.bottom-2?'below':c.bottom<=h.top+2?'above':'beside';
    return [kind,order,getComputedStyle(heading).textAlign].join('/');
  };
  const laterLayout={choice:layout(first('[data-study-focus]')),end:layout(first('footer,[role=contentinfo]'))};
  return {roles,selectors,laterLayout,removed:media.length+backgrounds.length,
    style:hide(media,'opacity:0')+hide(backgrounds,'background-image:none')};
}

// CSS aliases can hide the same local font under different names. Prefer
// the face rendering the most glyphs. Leave the declared name as a fallback.
async function renderedFaces(page,selectors,roles) {
  let session;
  try {
    session=await page.context().newCDPSession(page);
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    const {root}=await session.send('DOM.getDocument');
    for (const [key,selector] of Object.entries(selectors)) {
      const {nodeId}=await session.send('DOM.querySelector',{nodeId:root.nodeId,selector});
      if (!nodeId) continue;
      const {fonts}=await session.send('CSS.getPlatformFontsForNode',{nodeId});
      const primary=fonts.sort((a,b)=>b.glyphCount-a.glyphCount)[0];
      if(primary?.familyName) roles[key].renderedFamily=primary.familyName;
    }
  } catch { /* Optional on non-Chromium or changing pages. */ }
  finally { if(session) await session.detach().catch(()=>{}); }
}

// Read the opening from the motion-enabled page, then crop the later
// material using coordinates from the exact layout used for the flat page.
export async function openingInterface(page,dir,prefix,root=page.locator('body')) {
  const {roles,removed,style,selectors,laterLayout}=await root.evaluate(inspect);
  await renderedFaces(page,selectors,roles);
  const plain=prefix+'-interface.png';
  await page.screenshot({path:join(dir,plain),style,scale:'css'});
  return {roles,removed,plain,laterLayout};
}

export async function interfaceProof(page,dir,prefix,root=page.locator('body'),opening) {
  const {width,height}=page.viewportSize();
  const start=opening || await openingInterface(page,dir,prefix,root);
  const {roles,removed,plain}=start;
  let {laterLayout}=start;
  if(opening){
    const flat=await root.evaluate(inspect);
    laterLayout=flat.laterLayout;
    for(const key of ['reading','choice','figures']){
      if(flat.roles[key])roles[key]=flat.roles[key];
      else delete roles[key];
    }
  }
  const details=prefix+'-details.png', cropWidth=Math.min(440,width);
  const proof=await page.context().browser().newPage({viewport:{width:cropWidth,height:1000}});
  try{
    // Use real CSS pixels for each extract, including the surrounding space.
    const [opening,full]=[plain,prefix+'.png'].map(file=>'data:image/png;base64,'+readFileSync(join(dir,file)).toString('base64'));
    await proof.evaluate(async ({roles,opening,full,width,height,cropWidth})=>{
      const load=async src=>{const img=new Image();img.src=src;await img.decode();return img};
      const images=await Promise.all([load(opening),load(full)]);
      const main=document.createElement('main');
      main.style.cssText='display:grid;gap:7px;background:#dfe2e6;font:13px system-ui;color:#42464a';
      document.body.style.margin='0';
      document.body.append(main);
      for(const [key,h] of Object.entries({name:82,title:155,action:104,reading:124,choice:106,figures:120})){
        const part=roles[key];
        const node=document.createElement(part?'canvas':'div');
        node.style.cssText='background:#f5f6f7;display:grid;place-items:center;height:'+h+'px';
        main.append(node);
        if(!part){node.textContent='No '+key+' sample'; continue;}
        node.width=cropWidth; node.height=h;
        const img=images[['reading','choice','figures'].includes(key) ? 1 : 0];
        const x=Math.max(0,Math.min(width-cropWidth,part.x-Math.max(18,(cropWidth-part.width)/2)));
        const y=Math.max(0,Math.min(img.naturalHeight-h,part.y-Math.max(-6,(h-part.height)/2)));
        node.getContext('2d').drawImage(img,-Math.round(x),-Math.round(y));
      }
      const palette=document.createElement('div');
      palette.style.cssText='display:flex;height:44px;background:white';
      main.append(palette);
      for(const color of new Set(Object.values(roles).flatMap(r=>[r.background,r.ink]).filter(Boolean))){
        const swatch=document.createElement('div');
        swatch.style.cssText='flex:1;background:'+color;
        palette.append(swatch);
      }
    },{roles,opening,full,width,height,cropWidth});
    await proof.locator('main').screenshot({path:join(dir,details)});
  } finally {await proof.close();}
  return {roles,removed,plain,details,cropWidth,laterLayout};
}

export function sharedChoices(proofs) {
  const notes=[];
  if(proofs.length<2 || proofs.some(p=>!p))return notes;
  if(proofs.length===3 && ['choice','end'].every(key=>{
    const values=proofs.map(p=>p.laterLayout?.[key]);
    return values.every(Boolean) && new Set(values).size===1;
  }))notes.push('All three use the same control and heading arrangement at the decision and ending. Compare the task with the opening hidden. Keep common navigation.');
  const same=(role,signature)=>{
    const rows=proofs.map(p=>p.roles[role]);
    return rows.every(Boolean) && new Set(rows.map(signature)).size===1;
  };
  const family=r=>r.renderedFamily || r.family;
  const titles=proofs.map(p=>p.roles.title).filter(Boolean).map(r=>[family(r),r.weight].join('/'));
  if(new Set(titles).size<titles.length)
    notes.push('Display family and weight recur. Recompose the name, headline, numerals and body as a system.');
  const shape=r=>{
    const radius=parseFloat(r.radius)*(r.radius.endsWith('%')?r.height/100:1);
    return [r.fill,radius>=r.height*.45,r.fill || r.border!=='none'].join('/');
  };
  if(same('action',shape)){
    const controls=proofs.map(p=>p.roles.action);
    const close=key=>Math.max(...controls.map(r=>r[key]))-Math.min(...controls.map(r=>r[key]));
    if(same('action',family) || (close('height')<=6 && close('size')<=2 && close('boxWidth')<=32))
      notes.push('The main controls share a silhouette and treatment. Try a different action in context, including its response.');
  }
  if(same('title',r=>[r.ink,r.background].join('/')) && same('action',r=>r.background))
    notes.push('The opening and primary control reuse the same colour roles. Test a different hierarchy through selection and result.');
  return notes;
}
