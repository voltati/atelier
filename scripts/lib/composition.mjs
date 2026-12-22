import { PNG } from 'pngjs';

// Runs in the page. Store only visible geometry so a new palette, subject or
// name can't disguise an otherwise identical composition. This is a sketch,
// not a pixel mask. Shadows, pseudo-elements and occlusion need the real frame.
export function composition() {
  const marks = {media:[], control:[], display:[], copy:[]};
  const visible = el => el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  function mark(kind, r, inset=0) {
    const x = Math.max(0, Math.round(r.left)), y = Math.max(0, Math.round(r.top+inset));
    const w = Math.min(innerWidth, Math.round(r.right))-x;
    const h = Math.min(innerHeight, Math.round(r.bottom-inset))-y;
    if (w>1 && h>1) marks[kind].push([x,y,w,h]);
  }
  for (const media of document.querySelectorAll('img,svg,video,canvas,[data-hero-media],[role=img]')) {
    if (visible(media)) mark('media',media.getBoundingClientRect());
  }
  const controls = 'a[href],button,summary,select,input,textarea,[role=button],[role=tab],[data-hero-cta]';
  for (const el of document.querySelectorAll(controls)) {
    if (visible(el)) for (const rect of el.getClientRects()) mark('control',rect);
  }
  const range = document.createRange();
  const walker = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for (let node=walker.nextNode(); node; node=walker.nextNode()) {
    const el = node.parentElement;
    if (!node.data.trim() || el.closest('script,style,svg,noscript,template') || !visible(el)) continue;
    const kind = parseFloat(getComputedStyle(el).fontSize) >= (innerWidth < 600 ? 28 : 40) ? 'display' : 'copy';
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) mark(kind,rect,rect.height*.15);
  }
  return {width:innerWidth,height:innerHeight,marks};
}

// One row per visit, in the order supplied. Use fixed width slots for missing
// views so a choice is always compared with a choice. No scoring or ranking.
export function compositionSheet(rows) {
  const gap = 10, h = 212, stride = h+gap;
  const openingsOnly = rows.every(row => ['phone','desktop'].every(device =>
    Object.keys(row[device].frames).every(stage => stage === 'open')));
  const cols = openingsOnly ? [98,339,119] : [98,339,98,339,98,339];
  if (!rows.length || rows.length>12) throw Error('Compare 1–12 visits at a time');
  const png = new PNG({width:cols.reduce((sum,c)=>sum+c+gap,gap),height:rows.length*stride+gap});
  const colors = {media:0xc2c9d2ff,control:0xdb7045ff,display:0x151b21ff,copy:0x616d77ff};
  function paint(x,y,w,b,color) {
    for (let j=y;j<y+b;j++) for (let i=x;i<x+w;i++) png.data.writeUInt32BE(color,(j*png.width+i)*4);
  }
  paint(0,0,png.width,png.height,0xe8e8e4ff);
  for (const [index,row] of rows.entries()) {
    const y = index*stride+gap;
    let x = gap;
    const frames = openingsOnly
      ? ['phone','desktop','short'].map(device=>row[device]?.frames.open?.composition)
      : ['open','decision','end'].flatMap(stage=>['phone','desktop'].map(device=>{
      const f = row[device].frames;
      return (stage==='decision' ? f.choice ?? f.focus : f[stage])?.composition;
    }));
    for (const [i,frame] of frames.entries()) {
      const w = cols[i];
      if (frame) {
        paint(x,y,w,h,0xffffffff);
        for (const [kind,color] of Object.entries(colors)) {
          for (const box of frame.marks[kind]) {
            if (box.length!==4 || !box.every(Number.isFinite)) throw Error('Invalid composition rectangle');
            const [a,b,c,d] = box;
            const l = Math.max(0,Math.floor(a*w/frame.width)), t = Math.max(0,Math.floor(b*h/frame.height));
            const r = Math.min(w,Math.ceil((a+c)*w/frame.width)), bottom = Math.min(h,Math.ceil((b+d)*h/frame.height));
            if (r>l && bottom>t) paint(x+l,y+t,r-l,bottom-t,color);
          }
        }
      }
      x += w+gap;
    }
  }
  return PNG.sync.write(png);
}
