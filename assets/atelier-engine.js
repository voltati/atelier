/* Atelier motion and interaction helpers
 * Auto-disables motion on prefers-reduced-motion or slow connections (saveData / 2g / 3g).
 * Public API: window.AtelierEngine { motionAllowed, isFinePointer, createSpring, onScroll, onIdle }
 */
(() => {
  const root = document.documentElement;
  root.classList.add('js');

  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const slowNet = !!(conn && (conn.saveData || ['slow-2g', '2g', '3g'].includes(conn.effectiveType)));
  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');

  const motionAllowed = () => !mqReduce.matches && !slowNet;
  const isFinePointer = () => mqFine.matches;
  const revealSel = '[data-reveal], [data-curtain], [data-line-draw]';
  const revealEls = [...document.querySelectorAll(revealSel)];

  // 1. Zero-FOUC Progressive Gate: pre-mark visible elements BEFORE adding html.motion
  const vh0 = window.innerHeight || 900;
  for (const el of revealEls) {
    if (el.getBoundingClientRect().top < vh0 * 0.98) el.classList.add('is-in');
  }

  // Word-split setup ([data-sc-words]) — lazy: only mutates DOM when motion is enabled
  const wordGroups = [];
  const initWordGroups = () => {
    document.querySelectorAll('[data-sc-words]').forEach((el) => {
      if (el.dataset.scWordsInit) return;
      el.dataset.scWordsInit = '1';
      const spans = [];
      const walk = (node) => {
        if (node.nodeType === 3) {
          const text = node.nodeValue || '';
          if (!text.trim()) return;
          const frag = document.createDocumentFragment();
          for (const part of text.split(/(\s+)/)) {
            if (!part) continue;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(part));
            } else {
              const w = document.createElement('span');
              w.className = 'sc-w';
              w.textContent = part;
              w.style.setProperty('--w-i', String(spans.length));
              spans.push(w);
              frag.appendChild(w);
            }
          }
          node.parentNode.replaceChild(frag, node);
        } else if (node.nodeType === 1 && !node.classList.contains('sc-w')) {
          [...node.childNodes].forEach(walk);
        }
      };
      [...el.childNodes].forEach(walk);
      el.style.setProperty('--w-n', String(Math.max(1, spans.length)));
      if (spans.length) wordGroups.push({ el, spans });
    });
  };

  const scrollRoot = document.querySelector('[data-scroll-root]') || root;

  // Restore authored declarations before every measurement. Compose each
  // effect once, including when pointer and scroll effects share an element.
  const transforms = new Map();
  const overflows = new Map();
  function save(el, name) {
    const value = el.style.getPropertyValue(name);
    const priority = el.style.getPropertyPriority(name);
    return () => el.style.setProperty(name, value, priority);
  }
  function transform(el, effect, value) {
    let entry = transforms.get(el);
    if (!entry) {
      if (!value) return;
      const base = getComputedStyle(el).transform;
      entry = { base:base === 'none' ? '' : base, restore:save(el,'transform'), parts:new Map() };
      transforms.set(el,entry);
    }
    if (value) entry.parts.set(effect,value);
    else entry.parts.delete(effect);
    if (entry.parts.size) {
      el.style.transform = [...entry.parts.values(),entry.base].join(' ').trim();
    } else {
      entry.restore();
      transforms.delete(el);
    }
  }
  function restoreLayout() {
    for (const {restore} of transforms.values()) restore();
    transforms.clear();
    for (const restore of overflows.values()) restore();
    overflows.clear();
  }

  const resetStatic = () => {
    revealEls.forEach((el) => el.classList.add('is-in'));
    wordGroups.forEach(group => {
      const { el, spans } = group;
      group.lit = spans.length;
      el.style.setProperty('--sc-p', '1');
      el.style.setProperty('--p', '1');
      spans.forEach((s) => s.classList.add('is-lit'));
    });
    document.querySelectorAll('[data-sc-scrub], [data-scroll-var]').forEach((el) => {
      el.style.setProperty('--sc-p', '1');
      el.style.setProperty('--p', '1');
    });
    for (const el of [...stageEls,...panEls]) {
      el.removeAttribute('data-active-scene');
      for (const key of ['--scene-p','--scene-t','--sc-p','--p']) el.style.removeProperty(key);
      for (const child of el.querySelectorAll('[data-sc-scene],[data-sc-step]'))
        child.classList.remove('is-active');
    }
    stageData.clear();
    root.classList.remove('nav-away');
    scrollRoot.style.setProperty('--scroll-v', '0');
  };

  let revealObserver = null;
  const initReveals = () => {
    if (!revealEls.length) return;
    if (motionAllowed() && 'IntersectionObserver' in window) {
      if (!revealObserver) {
        revealObserver = new IntersectionObserver((entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              e.target.classList.add('is-in');
              revealObserver.unobserve(e.target);
            }
          }
        }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
      }
      revealEls.forEach((el) => {
        if (!el.classList.contains('is-in')) revealObserver.observe(el);
      });
    } else {
      revealEls.forEach((el) => el.classList.add('is-in'));
    }
  };

  const syncMotion = () => {
    const on = motionAllowed();
    root.classList.toggle('motion', on);
    if (on) {
      initWordGroups();
      initReveals();
    } else {
      resetStatic();
    }
    if (rafId) cancelAnimationFrame(rafId);
    lastSy = window.scrollY;
    velocity = 0;
    measure();
    tick();
  };

  // 2. Cached-Geometry Single-rAF Scroll Spine
  const bar = document.querySelector('.scroll-progress');
  const scrubSet = new Set([
    ...document.querySelectorAll('[data-sc-scrub], [data-scroll-var], [data-sc-words]'),
  ]);
  const parallaxEls = [...document.querySelectorAll('[data-parallax]')];
  const driftEls = [...document.querySelectorAll('[data-drift]')];
  const stageEls = [...document.querySelectorAll('[data-sc-stage]')];
  const panEls = [...document.querySelectorAll('[data-sc-pan]')];
  const scrollListeners = new Set();

  let vh = window.innerHeight || 900;
  let maxScroll = 1;
  const geom = new Map();
  const stageData = new Map();
  const panData = new Map();

  let geometryDirty = true;
  const measure = () => {
    geometryDirty = true;
    restoreLayout();
    const sy = window.scrollY || 0;
    vh = window.innerHeight || 900;
    maxScroll = Math.max(1, root.scrollHeight - vh);
    const cacheBox = (el) => {
      const r = el.getBoundingClientRect();
      geom.set(el, { top: r.top + sy, height: Math.max(1, r.height) });
    };
    scrubSet.forEach(cacheBox);
    parallaxEls.forEach(cacheBox);
    driftEls.forEach(cacheBox);
    stageEls.forEach((el) => {
      cacheBox(el);
      const panels = [...el.querySelectorAll('[data-sc-scene]')];
      const steps = [...el.querySelectorAll('[data-sc-step]')];
      stageData.set(el, { panels, steps, lastIdx: -1 });
    });
    panEls.forEach((el) => {
      cacheBox(el);
      const rail = el.querySelector('[data-sc-rail]') || el;
      const box = rail === el ? el.parentElement || el : el;
      panData.set(el, {
        rail,
        maxPan: Math.max(0, rail.scrollWidth - box.clientWidth),
        touchFallback: null,
      });
    });
  };

  // Pure travel(sp, count) state machine for sticky scenes
  const travel = (sp, n) => {
    if (n <= 1) return { index: 0, dwell: 1, transition: 0 };
    const pos = Math.min(n - 0.0001, Math.max(0, sp) * n);
    const index = Math.min(n - 1, Math.floor(pos));
    const local = pos - index;
    const dwell = Math.min(1, local / 0.65);
    const transition = index < n - 1 && local > 0.65 ? (local - 0.65) / 0.35 : 0;
    return { index, dwell, transition };
  };

  let lastSy = window.scrollY || 0;
  let velocity = 0;
  let rafId = 0;

  const tick = () => {
    rafId = 0;
    const sy = window.scrollY || 0;
    const scrollP = Math.min(1, Math.max(0, sy / maxScroll));
    const dy = sy - lastSy;
    lastSy = sy;
    velocity = Math.max(-1, Math.min(1, velocity * 0.72 + (dy / Math.max(120, vh * 0.35)) * 0.45));
    if (Math.abs(velocity) < 0.004 && dy === 0) velocity = 0;

    if (bar && motionAllowed()) transform(bar,'scale',`scaleX(${scrollP.toFixed(4)})`);
    scrollRoot.style.setProperty('--scroll-p', scrollP.toFixed(4));
    scrollRoot.style.setProperty('--scroll-v', motionAllowed() ? velocity.toFixed(3) : '0');
    if (motionAllowed() && Math.abs(dy) >= 6) {
      root.classList.toggle('nav-away', sy > 140 && dy > 0);
    } else if (sy <= 80) {
      root.classList.remove('nav-away');
    }

    const on = motionAllowed();
    const fine = isFinePointer();

    if (on && (dy || geometryDirty)) {
      geometryDirty = false;
      for (const el of scrubSet) {
        const g = geom.get(el);
        if (!g) continue;
        const p = Math.min(1, Math.max(0, (sy + vh - g.top) / (vh + g.height * 0.6)));
        const pStr = p.toFixed(3);
        el.style.setProperty('--sc-p', pStr);
        el.style.setProperty('--p', pStr);
      }

      for (const group of wordGroups) {
        const { el, spans } = group;
        const p = parseFloat(el.style.getPropertyValue('--sc-p') || '0');
        const n = spans.length;
        const lit = Math.min(n, Math.floor(p * n / 0.62) + 1);
        const previous = group.lit ?? 0;
        for (let i = Math.min(previous, lit); i < Math.max(previous, lit); i++) {
          spans[i].classList.toggle('is-lit', i < lit);
        }
        group.lit = lit;
      }

      if (fine) {
        for (const el of parallaxEls) {
          const g = geom.get(el);
          if (!g || g.top + g.height < sy - 140 || g.top > sy + vh + 140) continue;
          const speed = parseFloat(el.getAttribute('data-parallax') || '16');
          const norm = ((g.top - sy + g.height * 0.5) / vh - 0.5) * 2;
          const shift = Math.max(-1, Math.min(1, norm)) * speed;
          transform(el,'parallax',`translate3d(0, ${shift.toFixed(1)}px, 0)`);
        }
        for (const el of driftEls) {
          const g = geom.get(el);
          if (!g || g.top + g.height < sy - 140 || g.top > sy + vh + 140) continue;
          const speed = parseFloat(el.getAttribute('data-drift') || '28');
          const norm = ((g.top - sy + g.height * 0.5) / vh - 0.5) * 2;
          const shift = Math.max(-1, Math.min(1, norm)) * speed;
          transform(el,'drift',`translate3d(${shift.toFixed(1)}px, 0, 0)`);
        }
      }

      for (const el of stageEls) {
        const g = geom.get(el);
        const info = stageData.get(el);
        if (!g || !info || !info.panels.length) continue;
        const span = Math.max(1, g.height - vh);
        const sp = g.height > vh
          ? Math.min(1, Math.max(0, (sy - g.top) / span))
          : Math.min(1, Math.max(0, (sy + vh - g.top) / (vh + g.height)));
        const { index, dwell, transition } = travel(sp, info.panels.length);
        el.style.setProperty('--sc-p', sp.toFixed(3));
        el.style.setProperty('--p', sp.toFixed(3));
        el.style.setProperty('--scene-p', dwell.toFixed(3));
        el.style.setProperty('--scene-t', transition.toFixed(3));
        if (info.lastIdx !== index) {
          info.lastIdx = index;
          el.setAttribute('data-active-scene', String(index));
          info.panels.forEach((p, idx) => p.classList.toggle('is-active', idx === index));
          info.steps.forEach((s) => s.classList.toggle('is-active', Number(s.getAttribute('data-sc-step')) === index));
        }
      }

      for (const el of panEls) {
        const g = geom.get(el);
        const info = panData.get(el);
        if (!g || !info) continue;
        if (fine && info.maxPan > 4) {
          if (info.touchFallback !== false) {
            overflows.get(el)?.();
            overflows.delete(el);
            info.touchFallback = false;
          }
          const span = Math.max(1, g.height - vh);
          const sp = Math.min(1, Math.max(0, (sy - g.top) / span));
          el.style.setProperty('--sc-p', sp.toFixed(3));
          el.style.setProperty('--p', sp.toFixed(3));
          transform(info.rail,'pan',`translate3d(${(-sp * info.maxPan).toFixed(1)}px, 0, 0)`);
        } else if (info.touchFallback !== true) {
          transform(info.rail,'pan',null);
          overflows.set(el,save(el,'overflow-x'));
          el.style.overflowX = 'auto';
          info.touchFallback = true;
        }
      }
    }

    for (const fn of scrollListeners) fn({ scrollY: sy, scrollP, scrollV: velocity, vh, maxScroll });

    if (on && velocity !== 0) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const scheduleTick = () => {
    if (!rafId) rafId = requestAnimationFrame(tick);
  };

  syncMotion();
  mqReduce.addEventListener?.('change', syncMotion);
  mqFine.addEventListener?.('change', syncMotion);

  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { measure(); scheduleTick(); }, 100);
  };
  window.addEventListener('scroll', scheduleTick, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('load', () => { measure(); scheduleTick(); }, { once: true });
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(onResize);
    resize.observe(document.body || root);
    for(const el of [...stageEls,...panEls]) resize.observe(el);
  }

  // 5. Pointer & Micro-Interaction Primitives (strictly guarded: non-touch, fine-pointer, motionAllowed)
  if (motionAllowed() && isFinePointer()) {
    document.querySelectorAll('[data-split-hover]').forEach((el) => {
      if (el.dataset.splitHoverInit) return;
      el.dataset.splitHoverInit = '1';
      for (const node of [...el.childNodes]) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        const match = (node.nodeValue || '').match(/^(\s*)([\s\S]*?\S)(\s*)$/);
        if (!match) continue;
        const [, lead, label, trail] = match;
        const frag = document.createDocumentFragment();
        if (lead) frag.append(document.createTextNode(lead));
        const wrap = document.createElement('span');
        wrap.className = 'sh-wrap';
        const a = document.createElement('span');
        a.className = 'sh-a';
        a.textContent = label;
        const b = document.createElement('span');
        b.className = 'sh-b';
        b.setAttribute('aria-hidden', 'true');
        b.textContent = label;
        wrap.append(a, b);
        frag.append(wrap);
        if (trail) frag.append(document.createTextNode(trail));
        node.replaceWith(frag);
      }
    });
  }

  const isFineEvent = (e) => e.pointerType !== 'touch' && motionAllowed() && isFinePointer();

  document.querySelectorAll('[data-fill-hover]').forEach((el) => {
    const setPos = (e) => {
      if (!isFineEvent(e)) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${(((e.clientX - r.left) / Math.max(1, r.width)) * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(((e.clientY - r.top) / Math.max(1, r.height)) * 100).toFixed(1)}%`);
    };
    el.addEventListener('pointerenter', setPos);
    el.addEventListener('pointerleave', setPos);
  });

  document.querySelectorAll('[data-magnetic]').forEach((el) => {
    const strength = Math.min(8, Math.max(2, parseFloat(el.getAttribute('data-magnetic') || '6')));
    let mRaf = 0;
    el.addEventListener('pointermove', (e) => {
      if (!isFineEvent(e)) return;
      const r = el.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
      const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
      cancelAnimationFrame(mRaf);
      mRaf = requestAnimationFrame(() => {
        if (isFineEvent(e)) transform(el,'magnet',`translate3d(${(nx * strength).toFixed(1)}px, ${(ny * strength).toFixed(1)}px, 0)`);
      });
    });
    el.addEventListener('pointerleave', () => {
      cancelAnimationFrame(mRaf);
      transform(el,'magnet',null);
    });
  });

  document.querySelectorAll('[data-tilt]').forEach((el) => {
    const maxDeg = Math.min(4, Math.max(1, parseFloat(el.getAttribute('data-tilt') || '3.5')));
    let tRaf = 0;
    el.addEventListener('pointermove', (e) => {
      if (!isFineEvent(e)) return;
      const r = el.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
      const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
      cancelAnimationFrame(tRaf);
      tRaf = requestAnimationFrame(() => {
        if (isFineEvent(e)) transform(el,'tilt',`perspective(900px) rotateX(${(-ny * maxDeg).toFixed(2)}deg) rotateY(${(nx * maxDeg).toFixed(2)}deg)`);
      });
    });
    el.addEventListener('pointerleave', () => {
      cancelAnimationFrame(tRaf);
      transform(el,'tilt',null);
    });
  });

  document.querySelectorAll('[data-spotlight]').forEach((el) => {
    let sRaf = 0;
    el.addEventListener('pointermove', (e) => {
      if (!isFineEvent(e)) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      cancelAnimationFrame(sRaf);
      sRaf = requestAnimationFrame(() => {
        el.style.setProperty('--mx', `${x.toFixed(1)}px`);
        el.style.setProperty('--my', `${y.toFixed(1)}px`);
        el.style.setProperty('--mx-p', `${((x / Math.max(1, r.width)) * 100).toFixed(1)}%`);
        el.style.setProperty('--my-p', `${((y / Math.max(1, r.height)) * 100).toFixed(1)}%`);
      });
    });
  });

  // Editorial index-row photo stage ([data-hover-stage])
  document.querySelectorAll('[data-hover-stage]').forEach((stage) => {
    const img = stage.querySelector('[data-stage-img]');
    const caption = stage.querySelector('[data-stage-caption]');
    const rows = [...stage.querySelectorAll('[data-hover-src]')];
    if (!img || !rows.length) return;
    let generation = 0;
    const activate = async (row) => {
      const ticket = ++generation;
      const src = row.getAttribute('data-hover-src');
      const srcset = row.getAttribute('data-hover-srcset');
      const alt = row.getAttribute('data-hover-alt');
      const cap = row.getAttribute('data-hover-caption');
      if (!src) return;
      const probe = new Image();
      probe.sizes = img.sizes;
      if (srcset) probe.srcset = srcset;
      probe.src = src;
      try { await probe.decode(); } catch { return; }
      if (ticket !== generation) return;
      img.classList.add('is-swapping');
      if (srcset) img.srcset = srcset;
      else img.removeAttribute('srcset');
      img.src = src;
      img.alt = alt ?? '';
      if (caption) caption.textContent = cap ?? '';
      requestAnimationFrame(() => img.classList.remove('is-swapping'));
      rows.forEach((r) => {
        const on = r === row;
        r.classList.toggle('is-active', on);
        if (r.hasAttribute('aria-pressed')) r.setAttribute('aria-pressed', String(on));
      });
    };
    rows.forEach((row) => {
      row.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch' && isFinePointer()) activate(row); });
      row.addEventListener('focus', () => activate(row));
      row.addEventListener('click', () => activate(row));
    });
  });

  // 6. Lightweight Public Helper (window.AtelierEngine)
  const createSpring = ({ stiffness = 0.14, damping = 0.78 } = {}) => {
    let val = 0;
    let vel = 0;
    let target = 0;
    let sRaf = 0;
    const listeners = new Set();
    const step = () => {
      sRaf = 0;
      vel = (vel + (target - val) * stiffness) * damping;
      val += vel;
      for (const fn of listeners) fn(val);
      if (Math.abs(target - val) > 0.001 || Math.abs(vel) > 0.001) {
        sRaf = requestAnimationFrame(step);
      } else {
        val = target;
        vel = 0;
        for (const fn of listeners) fn(val);
      }
    };
    return {
      set(next) { target = next; if (!sRaf) sRaf = requestAnimationFrame(step); },
      get: () => val,
      onUpdate(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      stop() { cancelAnimationFrame(sRaf); sRaf = 0; },
    };
  };

  const onIdle = (el, fn) => {
    if (!el || typeof fn !== 'function') return () => {};
    let active = false;
    let iRaf = 0;
    let lastT = 0;
    const loop = (t) => {
      if (!active || !motionAllowed()) { iRaf = 0; return; }
      const dt = lastT ? Math.min(64, t - lastT) : 16;
      lastT = t;
      fn(t, dt);
      iRaf = requestAnimationFrame(loop);
    };
    const start = () => { if (!active && motionAllowed()) { active = true; lastT = 0; iRaf = requestAnimationFrame(loop); } };
    const stop = () => { active = false; cancelAnimationFrame(iRaf); iRaf = 0; };
    let visible = !('IntersectionObserver' in window);
    const update = () => visible && motionAllowed() ? start() : stop();
    mqReduce.addEventListener?.('change', update);
    let io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((entries) => {
        visible = entries.at(-1).isIntersecting;
        update();
      }, { threshold: 0.02 });
      io.observe(el);
    } else {
      start();
    }
    return () => { stop(); io?.disconnect(); mqReduce.removeEventListener?.('change', update); };
  };

  window.AtelierEngine = {
    motionAllowed,
    isFinePointer,
    createSpring,
    travel,
    onScroll(fn) {
      if (typeof fn !== 'function') return () => {};
      scrollListeners.add(fn);
      return () => scrollListeners.delete(fn);
    },
    onIdle,
  };

  // 7. Optional action controls (.mbar, <dialog>, [data-wa-form])
  const mbar = document.querySelector('.mbar');
  if (mbar && 'IntersectionObserver' in window) {
    const hideTargets = [...document.querySelectorAll('[data-hero-cta], [data-hide-bar], footer')];
    const visibleSet = new Set();
    const syncBar = () => {
      const dialogOpen = !!document.querySelector('dialog[open]');
      mbar.classList.toggle('is-hidden', visibleSet.size > 0 || dialogOpen);
    };
    if (hideTargets.length) {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visibleSet.add(e.target);
          else visibleSet.delete(e.target);
        }
        syncBar();
      }, { threshold: 0.05 });
      hideTargets.forEach((el) => io.observe(el));
    }
    new MutationObserver(syncBar).observe(document.documentElement, {
      subtree:true, attributes:true, attributeFilter:['open'], childList:true
    });
    syncBar();
    window.__atelierSyncBar = syncBar;
  }

  document.addEventListener('click', (e) => {
    const opener = e.target.closest?.('[data-open-dialog]');
    if (opener) {
      const dlg = document.querySelector(opener.getAttribute('data-open-dialog'));
      if (dlg?.showModal) {
        e.preventDefault();
        dlg.showModal();
        window.__atelierSyncBar?.();
      }
      return;
    }
    const closer = e.target.closest?.('[data-close-dialog]');
    if (closer) {
      const dlg = closer.closest('dialog');
      if (dlg?.open) dlg.close();
    }
  });

  document.querySelectorAll('dialog').forEach((dlg) => {
    let backdropPointer;
    const outside = event => {
      const r = dlg.getBoundingClientRect();
      return event.target === dlg && (event.clientX < r.left || event.clientX > r.right ||
        event.clientY < r.top || event.clientY > r.bottom);
    };
    dlg.addEventListener('pointerdown', event => {
      backdropPointer = event.button === 0 && outside(event) ? event.pointerId : undefined;
    });
    dlg.addEventListener('pointercancel', () => { backdropPointer = undefined; });
    dlg.addEventListener('pointerup', event => {
      const dismiss = backdropPointer === event.pointerId && outside(event);
      backdropPointer = undefined;
      if (dismiss) dlg.close();
    });
    dlg.addEventListener('close', () => window.__atelierSyncBar?.());
  });

  document.querySelectorAll('form[data-wa-form]').forEach((form) => {
    const phone = (form.getAttribute('data-wa-phone') || '').replace(/\D+/g, '');
    const buildText = () => {
      const lines = [form.getAttribute('data-wa-intro') || 'Hello!'];
      const fd = new FormData(form);
      for (const [k, v] of fd.entries()) {
        const val = String(v).trim();
        if (val) lines.push(`${k}: ${val}`);
      }
      return lines.join('\n');
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!phone) return;
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(buildText())}`, '_blank', 'noopener');
    });
    const copyBtn = form.querySelector('[data-wa-copy]');
    if (!copyBtn) return;
    if (copyBtn instanceof HTMLButtonElement) copyBtn.type = 'button';
    const original = [...copyBtn.childNodes];
    let timer, attempt = 0;
    copyBtn.addEventListener('click', async event => {
      event.preventDefault();
      const id = ++attempt;
      clearTimeout(timer);
      let label;
      try {
        await navigator.clipboard.writeText(buildText());
        label = copyBtn.dataset.copiedLabel || 'Copied';
      } catch {
        label = copyBtn.dataset.copyErrorLabel || 'Copy failed';
      }
      if (id !== attempt) return;
      copyBtn.textContent = label;
      timer = setTimeout(() => copyBtn.replaceChildren(...original), 2200);
    });
  });
})();
