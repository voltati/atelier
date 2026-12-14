// Advisory questions for actual rendered views. No cross-project comparison,
// scoring or changes to the site. Colours describe CSS surfaces, not photos.
export function interfaceDetails() {
  const pills = [];
  const ctx = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const colours = new Map();
  function rgb(value) {
    if (!colours.has(value)) {
      ctx.clearRect(0,0,1,1);
      ctx.fillStyle=value;
      ctx.fillRect(0,0,1,1);
      colours.set(value,[...ctx.getImageData(0,0,1,1).data]);
    }
    return colours.get(value);
  }

  for (const el of document.querySelectorAll('a,button,summary,label,span,strong,small,time,div,p,[role=button],[data-hero-cta]')) {
    const r=el.getBoundingClientRect();
    if (r.bottom<=0 || r.right<=0 || r.left>=innerWidth || r.top>=innerHeight ||
        r.height<15 || r.height>100 || r.width<1.6*r.height) continue;
    const s=getComputedStyle(el);
    const rounded = value => {
      const pair=value.split(' ');
      const y=pair[1] || pair[0];
      return parseFloat(y) >= (y.endsWith('%') ? 45 : r.height*.45);
    };
    if (![s.borderTopLeftRadius,s.borderTopRightRadius,s.borderBottomLeftRadius,s.borderBottomRightRadius].every(rounded)) continue;
    if (!el.checkVisibility({opacityProperty:true,visibilityProperty:true}) ||
        !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))) continue;
    const painted = s.backgroundImage!=='none' || rgb(s.backgroundColor)[3]>30 ||
      (parseFloat(s.borderTopWidth)>0 && rgb(s.borderTopColor)[3]>30);
    const label=(el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g,' ').slice(0,45);
    if (painted && label) pills.push({label,primary:el.hasAttribute('data-hero-cta')});
  }

  // A sparse sample helps distinguish a broad warm ground from a small accent.
  // Ignore images and layered / translucent paints we cannot identify reliably.
  const surfaces=new Map();
  for (let x=0;x<10;x++) for (let y=0;y<10;y++) {
    for (const el of document.elementsFromPoint((x+.5)*innerWidth/10,(y+.5)*innerHeight/10)) {
      if (el.closest('img,svg,video,canvas,iframe,picture,object')) break;
      const style=getComputedStyle(el);
      if (style.backgroundImage!=='none') break;
      const [r,g,b,a]=rgb(style.backgroundColor);
      if (!a) continue;
      if (a===255 && r>=223 && g>=210 && b>=172 && r>=g && g>b && r-b>=12 && r-b<=66) {
        const color='#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('');
        surfaces.set(color,(surfaces.get(color)||0)+1);
      }
      break;
    }
  }
  const warmGround=[...surfaces].sort((a,b)=>b[1]-a[1]).find(([,samples])=>samples>=25);
  // Inspect the visible heading and its immediate context, including styled
  // spans. Do not infer the font that rendered a particular glyph from CSS.
  const visible=el=>{
    if (!el?.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
    const r=el.getBoundingClientRect();
    return r.width>0 && r.height>0 && r.bottom>0 && r.top<innerHeight && r.right>0 && r.left<innerWidth;
  };
  const headings=[];
  for(const el of document.querySelectorAll('h1,h2,[data-headline]')) {
    if (!visible(el)) continue;
    const style=getComputedStyle(el), title=(el.innerText||el.textContent||'').trim().replace(/\s+/g,' ');
    if (!title || parseFloat(style.fontSize)<24) continue;
    const label=el.previousElementSibling;
    let kicker='';
    if (visible(label) && !label.matches('a,button,nav,header,form') && !label.querySelector('a,button,input')) {
      const css=getComputedStyle(label), text=(label.innerText||'').trim().replace(/\s+/g,' ');
      const gap=el.getBoundingClientRect().top-label.getBoundingClientRect().bottom;
      if (text && text.length<=64 && gap>=-4 && gap<72 && parseFloat(css.fontSize)<=17 &&
          (css.textTransform==='uppercase' || parseFloat(css.letterSpacing)>=1 ||
           (text===text.toUpperCase() && text!==text.toLowerCase()))) kicker=text;
    }
    const italic=[el,...el.querySelectorAll('em,i,span,strong,b')].some(part=>
      visible(part) && /^(italic|oblique)/.test(getComputedStyle(part).fontStyle) && part.innerText?.trim());
    headings.push({primary:el.matches('h1,[data-headline]'),title:title.slice(0,72),
      family:style.fontFamily.split(',')[0].replace(/["']/g,'').trim(),weight:style.fontWeight,kicker,italic});
  }
  return {pills,headings,warmGround:warmGround?.[0] || null};
}

export function editPrompts(frames) {
  const notes=[];
  const entries=Object.entries(frames);
  const pill=entries.find(([,f])=>f.pills.some(p=>p.primary)) || entries.find(([,f])=>f.pills.length);
  const warm=entries.find(([,f])=>f.warmGround);
  if (pill) {
    const labels=pill[1].pills;
    const example=labels.find(p=>p.primary) || labels[0];
    notes.push(pill[0]+' · Pill shape around “'+example.label+'”. Compare an action or label composed into the page. Keep the hit area and focus clear.');
  }
  const combined=entries.find(([,f])=>f.warmGround && f.pills.length);
  if (combined) notes.push(combined[0]+' · Cream ground and pill shapes occur together. Compare a different composition, colour hierarchy and action together. What does this pairing do for this client?');
  else if (warm) notes.push(warm[0]+' · Possible cream ground '+warm[1].warmGround+'. Compare the actual material beside this surface. Does the tint earn this much space?');
  const headings=entries.flatMap(([key,f])=>(f.headings||[]).map(h=>({key,...h})));
  const label=headings.find(h=>h.kicker && h.italic) || headings.find(h=>h.kicker);
  if (label) notes.push(label.key+' · Hide “'+label.kicker+'” above the heading. What information disappears? Keep useful context, cut repetition.');
  const emphasis=headings.find(h=>h.primary && h.italic);
  if (emphasis) notes.push(emphasis.key+' · Compare “'+emphasis.title+'” upright with the same artwork. Does italic emphasis change the reading?');
  for (const suffix of ['', '-mobile']) {
    const trio=['a','b','c'].map(id=>headings.find(h=>h.primary && h.key==='concept-'+id+suffix));
    const face=h=>h.renderedFamily || h.family;
    if (trio.every(h=>h && face(h)===face(trio[0]) && h.weight===trio[0].weight)) {
      notes.push('All three '+(suffix?'phone':'desktop')+' titles specify '+face(trio[0])+' at '+trio[0].weight+'. Recompose a rival from the name to the controls, numerals and body copy. Keep mandated faces.');
      break;
    }
  }
  return notes;
}
// Evaluate on a single control (ElementHandle) or a Locator's matches.
// Only comment on plain, solid CSS paints. Photos, translucent layers,
// gradients, shadows and pseudo-elements need human judgement.
export function lostLabel(matches) {
  const button = Array.isArray(matches) ? matches[0] : matches;
  if (!button || !button.checkVisibility({opacityProperty:true,visibilityProperty:true})) return;
  const css = el => getComputedStyle(el);
  const solid = value => /^rgb\(\d+, \d+, \d+\)$/.test(value);
  for (const el of [button, ...button.querySelectorAll('*')]) {
    const text = [...el.childNodes].find(n => n.nodeType===3 && n.data.trim());
    if (!text || !el.getClientRects().length || !el.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue;
    const style=css(el);
    const ink=style.webkitTextFillColor || style.color;
    if (!solid(ink) || style.textShadow!=='none' || parseFloat(style.webkitTextStrokeWidth)>0) continue;
    for (let p=el;p;p=p.parentElement) {
      const bg=css(p);
      if (bg.backgroundImage!=='none' || bg.mixBlendMode!=='normal' || bg.filter!=='none') break;
      if (bg.backgroundColor==='rgba(0, 0, 0, 0)') continue;
      if (ink===bg.backgroundColor) return text.data.trim().replace(/\s+/g,' ').slice(0,60);
      break;
    }
  }
}
