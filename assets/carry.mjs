// Carry one decorative layer to a real layout box during native page scroll.
// The wrapper owns translation and scale. Compose other effects on a child.
// No clone, pin, spacer, time-based animation or ongoing frame loop.
export function carry(layer, destination, {via} = {}) {
  const stop = () => {};
  stop.refresh = stop;
  if (!layer || !destination || !window.ResizeObserver || !CSS.supports('translate: 1px')) return stop;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const original = ['translate','scale','transform-origin','--carry'].map(name =>
    [name,layer.style.getPropertyValue(name),layer.style.getPropertyPriority(name)]);
  const restore = () => {
    for (const [name,value,priority] of original) layer.style.setProperty(name,value,priority);
  };
  let geometry, frame, last, dirty = true, stopped = false;
  const box = el => {
    const r = el.getBoundingClientRect();
    return r.width && r.height && {x:r.x+r.width/2, y:scrollY+r.y+r.height/2, w:r.width, h:r.height};
  };
  const measure = () => {
    // Measure natural positions. A resize halfway through the move must not
    // treat the previous offset or scale as part of the new starting box.
    restore();
    if (reduce.matches) return;
    const a=box(layer), b=box(destination), middle=via && box(via);
    if (!a || !b || b.y<=a.y) return;
    const max = document.documentElement.scrollHeight-innerHeight;
    const from = Math.max(0,a.y-innerHeight*.56), to = Math.min(max,b.y-innerHeight*.44);
    if (to-from<48) return;
    layer.style.transformOrigin='center';
    return {from,to, dx:b.x-a.x, dy:b.y-a.y, scale:Math.min(b.w/a.w,b.h/a.h),
      bend:middle ? middle.x-(a.x+b.x)/2 : 0};
  };
  const draw = () => {
    frame = 0;
    if (dirty) {
      geometry = measure();
      dirty = false;
      last = undefined;
    }
    if (!geometry) return;
    const {from,to,dx,dy,scale,bend} = geometry;
    const p = Math.max(0,Math.min(1,(scrollY-from)/(to-from)));
    if (p===last) return;
    last=p;
    // Keep vertical travel linear so the subject stays in frame. A live
    // third box can steer the horizontal midpoint around type or controls.
    const eased=p*p*(3-2*p);
    layer.style.translate=(dx*eased+4*bend*p*(1-p))+'px '+(dy*p)+'px';
    layer.style.scale=String(1+(scale-1)*eased);
    layer.style.setProperty('--carry',String(p));
  };
  const scroll = () => {
    if (!frame && !stopped && (geometry || dirty)) frame=requestAnimationFrame(draw);
  };
  const refresh = () => { dirty=true; scroll(); };
  const observer = new ResizeObserver(refresh);
  for (const el of [layer,destination,via,document.body]) if (el) observer.observe(el);
  window.addEventListener('scroll',scroll,{passive:true});
  window.addEventListener('resize',refresh);
  window.addEventListener('pageshow',refresh);
  reduce.addEventListener('change',refresh);
  document.fonts?.ready.then(refresh);
  draw();
  function dispose() {
    if (stopped) return;
    stopped=true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener('scroll',scroll);
    window.removeEventListener('resize',refresh);
    window.removeEventListener('pageshow',refresh);
    reduce.removeEventListener('change',refresh);
    restore();
  }
  dispose.refresh=refresh;
  return dispose;
}
