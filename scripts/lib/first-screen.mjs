// Runs in the browser, on an isolated artboard or the live document.
// Measure the lettering, not the h1 block (which may span the entire hero).
export function firstScreen(root, { board = false } = {}) {
  const issues = [], warnings = [];
  const visible = el => el.checkVisibility({opacityProperty:true, visibilityProperty:true})
    && !el.closest('[inert]') && el.getClientRects().length;
  const heading = root.querySelector(board ? '[data-headline], h1' : 'h1');
  const actions = [...root.querySelectorAll('[data-hero-cta]')];
  const action = actions.find(visible);
  const rect = r => [r.x, r.y, r.width, r.height].map(Math.round);
  const textRects = [], runs = [];

  // Masked type can extend a few pixels beyond its line box. Leave small
  // overshoots to optical review, catch missing lines and substantial cuts.
  function checkBox(r, el, label, tolerance) {
    let l = 0, t = 0, b = innerHeight, w = Math.min(innerWidth, document.documentElement.clientWidth);
    for (let p = el; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p), box = p.getBoundingClientRect();
      if (s.overflowX !== 'visible') { l = Math.max(l, box.left); w = Math.min(w, box.right); }
      if (s.overflowY !== 'visible') { t = Math.max(t, box.top); b = Math.min(b, box.bottom); }
    }
    const cut = Math.max(l - r.left, r.right - w, t - r.top, r.bottom - b);
    if (cut > tolerance) issues.push(label + ' clipped or outside the first screen');
    else if (cut > 2) warnings.push(label + ' near a mask or edge, inspect the lettering');
  }

  function inspectText(node, label) {
    if (!node || !visible(node)) {
      issues.push('Missing or hidden '+label);
      return;
    }
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.data.trim() || !visible(n.parentElement)) continue;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        if (node === heading) textRects.push(rect(r));
        runs.push({node, r, text:n.data.trim().slice(0,28)});
        checkBox(r, n.parentElement, label, Math.max(3, r.height * .18));
      }
      // A neighbouring shape may obscure a few letters despite valid boxes.
      // Hit testing approximates occlusion. Inspect the warning in the PNG.
      if (getComputedStyle(n.parentElement).pointerEvents === 'none') continue;
      for (const match of n.data.matchAll(/\S+/gu)) {
        const word = match[0];
        for (const index of new Set([match.index, match.index + word.length - 1])) {
          range.setStart(n, index);
          range.setEnd(n, index+1);
          const r = range.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const hit = document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
          if (hit && !node.contains(hit)) warnings.push(label+' may be covered near “'+word.slice(0,32)+'”');
        }
      }
    }
  }

  inspectText(heading, 'headline');
  if (heading && !textRects.length) warnings.push('Check the visual title and its accessible name manually');
  for (const detail of root.querySelectorAll('[data-hero-detail]')) inspectText(detail, 'hero detail');
  // Two text layers can overprint even when both pass hit testing.
  // Font boxes include leading and rotation so report this for optical review.
  for (const [index, a] of runs.entries()) {
    for (const b of runs.slice(index + 1)) {
      if (a.node === b.node) continue;
      const dx = Math.min(a.r.right,b.r.right) - Math.max(a.r.left,b.r.left);
      const dy = Math.min(a.r.bottom,b.r.bottom) - Math.max(a.r.top,b.r.top);
      if (dx > 4 && dy > .35 * Math.min(a.r.height,b.r.height))
        warnings.push('Check overlap between “'+a.text+'” and “'+b.text+'”');
    }
  }
  if (actions.filter(visible).length > 1) issues.push('Multiple visible primary actions');
  // An existing site may have perfectly usable unmarked links. A board
  // requires the marker. Live proof can only say what it could verify.
  if (!actions.length && !board) warnings.push('No [data-hero-cta] marker. Primary action unverified.');
  else if (!action) issues.push('Missing or hidden [data-hero-cta]');
  else {
    const r = action.getBoundingClientRect();
    checkBox(r, action.parentElement, 'Primary action', 1);
    if (r.width < 24 || r.height < 24) warnings.push('Small primary action, aim for 44px per side');
    if ((!action.matches('a[href],button,summary,input,[role=button]') ||
        action.matches(':disabled,[aria-disabled=true]'))) issues.push('Mark an enabled control with data-hero-cta');
    if (r.bottom>0 && r.top<innerHeight && ![.5, .25, .75].some(x => action.contains(document.elementFromPoint(r.left + x*r.width, r.top + r.height/2))))
      issues.push('Primary action obstructed or unreachable');
  }

  // A headline + action in one column and a detached visual in the other.
  // Use glyph bounds so a full-width h1 wrapper cannot disguise the split.
  // This geometric signal needs human review.
  function detachedVisual() {
    if (innerWidth < 960 || !action || !heading) return null;
    // SVG lettering and images may not expose text ranges.
    const lines = textRects.length ? textRects : [rect(heading.getBoundingClientRect())];
    const cta = action.getBoundingClientRect();
    const left = Math.min(cta.left, ...lines.map(([x]) => x));
    const right = Math.max(cta.right, ...lines.map(([x,,w]) => x+w));
    const top = Math.min(cta.top, ...lines.map(([,y]) => y));
    const bottom = Math.max(cta.bottom, ...lines.map(([,y,,h]) => y+h));
    const width = innerWidth, height = innerHeight;
    const copyLeft = right <= width*.62 && (left+right)/2 < width*.40;
    const copyRight = left >= width*.38 && (left+right)/2 > width*.60;
    if (!copyLeft && !copyRight) return null;

    // Only large, vertically aligned visuals count. Ignore icons,
    // a full-bleed backdrop and imagery in subsequent chapters.
    for (const el of root.querySelectorAll('*')) {
      if (el.contains(action) || el.contains(heading) || heading.contains(el) || action.contains(el)) continue;
      const r = el.getBoundingClientRect();
      const x1 = Math.max(0,r.left), x2 = Math.min(width,r.right);
      const y1 = Math.max(0,r.top), y2 = Math.min(height,r.bottom);
      const w = x2-x1, h = y2-y1;
      if (w < width*.20 || h < height*.32 || w*h < width*height*.10) continue;
      const overlapY = Math.min(bottom,y2) - Math.max(top,y1);
      if (overlapY < .4 * Math.min(h,bottom-top)) continue;
      // Permit edge bleed, rotations and a small overlap across the centre.
      const centre = (x1+x2)/2;
      if (copyLeft ? centre < width*.63 || x1 < right-width*.09
                   : centre > width*.37 || x2 > left+width*.09) continue;
      if (!el.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue;
      const graphic = el.matches('img,svg,canvas,video,object,figure,[data-hero-media]') ||
        getComputedStyle(el).backgroundImage !== 'none' ||
        ['::before','::after'].some(pseudo => getComputedStyle(el,pseudo).backgroundImage !== 'none');
      if (!graphic) continue;
      return {copy:copyLeft?'left':'right', visual:el.localName, box:rect(r)};
    }
    return null;
  }

  const split = detachedVisual();
  if (split) warnings.push('Split opening · copy on the '+split.copy+' and '+split.visual+
    ' at '+split.box.join(',')+'. Could you exchange the artwork without changing the idea?');
  return {
    split,
    headline: heading?.getAttribute('aria-label') || heading?.innerText?.trim(), textRects,
    action: action && { label: action.innerText.trim() || action.getAttribute('aria-label'), box: rect(action.getBoundingClientRect()) },
    issues: [...new Set(issues)], warnings: [...new Set(warnings)]
  };
}
