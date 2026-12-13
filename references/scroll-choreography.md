# Interactive Scroll Choreography & Motion System

Use this guide only when movement makes the content or action easier to understand. Leave static work still. For a multi-stop sequence mark `<html data-qa-scroll="multi">`. The bundled stages and pan rails are detected automatically. Inspect both the middle and the exit on desktop and phone.

---

## 1. One Physical Motion Verb

Derive **one physical motion verb** from the winning concept (e.g., *unfolding paper*, *sliding press-plate*, *settling stone*, *opening shutter*, *turning folio*).
- **Shared Easing Family:** Use one primary deceleration curve (e.g., `cubic-bezier(0.22, 1, 0.36, 1)`) for entrances and scrubbed feel.
- **Proportional Timing:** Entrances settle calmly (`420–780ms`); **exits are always faster than entrances** (`180–240ms`) so the interface never feels sluggish.
- **Compositor Only:** Animate only `transform`, `opacity`, and `clip-path`. Never `transition: all` or layout properties (`width`, `height`, `top`, `left`).

---

## 2. 3-Tier Modern Driver Strategy (Lightest Tool First)

1. **Tier 1 — Native CSS Scroll-Driven Animations:**
   Use `@supports (animation-timeline: view())` (or `scroll()`) for pure-compositor reveals, aperture clip-paths, and progress hairlines where progressive enhancement suffices.
2. **Tier 2 — `atelier-engine.js` (`js/engine.js`):**
   Single-rAF, cached-geometry scroll driver providing deterministic `--sc-p` (`0..1`), `--scroll-p`, and `travel(sp)` for sticky multi-beat stages (`[data-sc-stage]`), horizontal pan rails (`[data-sc-pan]`), scrubbed word reveals (`[data-sc-words]`), curtains, hairline draws, and parallax/drift without layout thrashing.
3. **Tier 3 — Bespoke Signature JS (`js/site.js`):**
   Use `AtelierEngine.onScroll(fn)`, `AtelierEngine.createSpring(opts)`, and `AtelierEngine.onIdle(el, fn)` to choreograph the site's custom interactive artifact or signature scroll moment.

*Note:* `html, body` must use `overflow-x: clip` (never `overflow-x: hidden`) so `position: sticky` stages work reliably.

---

## 3. The 9 Scroll & Pointer Devices + Restraint Law

Choose the fewest devices that explain the change. Reuse a gesture for the same action. Keep reading areas still.

| Device | Hook / Mechanism | Craft & Safety Rule |
| :--- | :--- | :--- |
| **`pin`** | `[data-sc-stage]` (`position: sticky` inside `180–220svh` track) | **Viewport-Fill Law:** The sticky inner stage MUST fill `100svh` (`min-height: 100svh; align-content: center`) where beats cross-fade or swap full-stage plates in place — NEVER put a short 3-card row at the top of a tall track (causes empty vertical voids!). Clears fixed header (`scroll-margin-top >= 88px` or `html.nav-away`). |
| **`pan`** | `[data-sc-pan]` horizontal track driven by vertical scroll | Desktop only when `scrollWidth > innerWidth`; mobile collapses to `overflow-x: auto; scroll-snap-type: x mandatory`. |
| **`scrub`** | `[data-scroll-var]` / CSS `view()` driving `--sc-p` | Continuous `clip-path` aperture, scale (`1.06 -> 1`), or surface tint shift. |
| **`kinetic`** | `[data-sc-words]` word/line reveal | Always add `padding-bottom: 0.08em` on overflow masks to protect descenders. Keep unlit `.sc-w` legible (`opacity: 0.38–0.45`, never invisible) and fully lit (`1.0`) by mid-viewport. |
| **`parallax`** | `[data-parallax="<px>"]` layered depth (`10–30%` delta) | **NEVER** put `transition: transform` on scrubbed/parallax elements (causes rubber-banding). |
| **`reveal`** | `[data-reveal]`, `[data-curtain]`, `[data-line-draw]` | One-shot `IntersectionObserver`; never hide above-the-fold hero elements. |
| **`drift`** | `[data-drift="<px>"]` subtle horizontal counter-drift | Pair opposing directions (`+18` / `-14`) on documentary diptychs. |
| **`stage`** | `[data-hover-stage]` / pointer preview | Ignore `pointerType === 'touch'`; guard hover with `@media (hover: hover) and (pointer: fine)`. |
| **`ambient`** | `AtelierEngine.onIdle(el, fn)` subtle rest motion | Automatically pauses when offscreen and disables under `reduced-motion`. |

---

## 4. The Cue Contract (Zero Broken States)

1. **Hero Greets at `y = 0`:** Primary headline, subcopy, CTA, and hero image are 100% visible on frame 0 (`LCP < 2.5s`). If the hero uses a sticky stage, it starts **complete** at `y = 0` and evolves on scroll.
2. **Clean Act Resolution:** Every middle `pin` or `pan` chapter completes its transition before leaving the viewport — never leave text half-clipped or mid-crossfade at the end of a track.
3. **Zero Hijacking & Zero Focus Stealing:** Native scroll remains sovereign (no wheel-jacking, no mandatory full-page `scroll-snap` on `html`). Never programmatically call `.focus()` on scroll.
4. **Full `prefers-reduced-motion: reduce` Collapse:** Drop all spatial movement, parallax, pan-jacking, and transition delays; preserve instant visibility (`opacity: 1 !important; transform: none !important; clip-path: none !important;`).

---

## 5. Required `DESIGN.md` Motion Inventory Table

Add these fields to the section plan in `DESIGN.md`, alongside desktop and mobile layouts. These rows illustrate individual choices. Never use them as a page template.

```markdown
| Chapter / Element | Role | Device | Scroll / Trigger Range | Transform / Clip / Var | Reduced-Motion State |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Hero frame & title | Lead | `parallax` | `y: 0 -> 100vh` | `translate3d(0, calc(var(--sc-p) * -24px), 0)` | Static at `y = 0`, full opacity |
| Manifesto heading | Support | `kinetic` | `view() entry 15% -> cover 45%` | `[data-sc-words]` opacity + `translateY` | Instant full sentence, `opacity: 1` |
| Process chapter | Lead | `pin` | `[data-sc-stage]` `220svh` | `--sc-p` drives 3 beat crossfades | Stacked readable beats |
| Practical colophon | Static | `static` | `—` | `none` | Unchanged |
```
