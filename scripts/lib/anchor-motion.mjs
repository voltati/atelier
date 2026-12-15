// Run last on each page. Only exercise visible, same-document section links.
// Observe the scroll itself so CSS and scripted navigation are treated alike.
export async function anchorMotion() {
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const results=[],seen=new Set();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(const a of document.querySelectorAll('nav a[href], [role=navigation] a[href], header a[href], a[data-hero-cta][href]')){
    if((a.target && a.target!=='_self') || a.hasAttribute('download') || a.closest('[inert]'))continue;
    if(!(a instanceof HTMLAnchorElement) || !URL.canParse(a.href,document.baseURI))continue;
    const url=new URL(a.href,document.baseURI);
    if(!url.hash || url.href.split('#')[0]!==location.href.split('#')[0] || seen.has(url.hash))continue;
    let target;
    try{target=document.getElementById(window.__qaFragment?.(url.hash) ?? decodeURIComponent(url.hash.slice(1)))}catch{continue}
    if(!target || !target.getClientRects().length)continue;
    scrollTo({top:0,behavior:'instant'});
    await frame();
    const box=a.getBoundingClientRect();
    if(!box.width || !box.height || box.top<0 || box.top>=innerHeight ||
       !a.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))continue;
    const before=target.getBoundingClientRect();
    let nested=false;
    for(let parent=target.parentElement;parent && parent!==document.scrollingElement;parent=parent.parentElement) {
      if(/auto|scroll/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight>parent.clientHeight) nested=true;
    }
    if(nested) {
      results.push({hash:url.hash,positions:0,problem:'Nested scroll destination unverified'});
      continue;
    }
    if(Math.min(before.top,document.documentElement.scrollHeight-innerHeight)<96)continue;
    seen.add(url.hash);
    const start=scrollY, time=performance.now(), positions=new Set([start]);
    let last=start, stable=0;
    a.click();
    do {
      await frame();
      positions.add(scrollY);
      stable=last===scrollY ? stable+1 : 0;
      last=scrollY;
    } while((stable<5 || positions.size===1 && performance.now()-time<350) && performance.now()-time<2200);
    const landing=target.getBoundingClientRect();
    const hit=document.elementFromPoint(Math.max(0,Math.min(innerWidth-1,landing.left+landing.width/2)),
      Math.max(0,Math.min(innerHeight-1,landing.top+Math.min(16,landing.height/2))));
    const covered=hit && !target.contains(hit) && hit.closest('header,nav,[data-fixed-chrome]');
    const problem=landing.top>=innerHeight || landing.bottom<=0 || covered ?
      'Destination missed or covered' : reduced && positions.size>2 ? 'animated with reduced motion' :
      !reduced && positions.size===2 && Math.abs(last-start)>=96 ? 'instant jump' : '';
    results.push({hash:url.hash,positions:positions.size,problem});
  }
  return results;
}
