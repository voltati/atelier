# Direct a second moment

Choose the trigger the visitor would naturally use. If the reveal depends on distance, direction or scale, try a reversible scroll sequence. If it explains a selection, make the touch itself the trigger. Keep a short task short. Respect explicit motion constraints. Compare the active frame with the same task at rest.

## Draw the transformation

Sketch entry, transformation, reveal and settled result on both screens. Start with a useful or striking landing. Work backwards to the hardest instant. Try an audacious change of scale, viewpoint or physical behaviour using crude geometry. If the middle frame only shows motion in progress, compose it again.

**Direct the camera as well as the object.** Which edge stays recognisable when the spectator crosses a plane? Where does one layer occlude another? Place near and far elements in real perspective, choose a pivot and maintain contact, shadow and a legible silhouette. Scrub slowly past the crossing and reverse. A convincing exchange of depth can take one DOM scene. Use WebGL for actual volume, lighting or a moving camera when warranted. Test the cost on a phone.

For instance, a print shop could send ink separations around a press. Pass between the sheets, watch their marks register into a poster, then lift one colour with a touch. A routing tool could turn a flat timetable edge-on, open the depth between connections and make a missed transfer selectable. Invent a different mechanism for this client. Rotating a deck just to show the same cards is a weak result.

Try the narrow frame first. Change the path or point of view so the action crosses the useful space and ends near its consequence. Keep buttons anchored. A control that looks ready must respond even if the visitor pauses halfway. Give the handoff a quiet reading beat and release the pin before it becomes dead travel.

## Build the actual movement

Mark the outer travel range with `data-qa-scene`. Mark the meaningful later reading view with `data-study-focus`. It may be the same section or a separate one. Preserve both markers on the working site. For a pinned scene use a normal-flow track around a sticky child. Do not mark the sticky child as the track. Limit scroll distance to what changes. Collapse unnecessary height and remove pinning when the content cannot fit. Keep essential information available without completing the sequence.

Use native scrolling, CSS view timelines with feature detection, or a measured requestAnimationFrame update. No wheel interception, forced pauses or focus movement. Choose a progress range specific to the material. Prefer transform and opacity for movement, budget complex masks and avoid transitions on scrubbed values. Separate artwork in depth with independent geometry. Keep labels and figures truthful. Provide an in-flow static layout before enhancing it. Give the same information and actionable result in reduced motion without spatial travel, hiding or delays.

The optional `assets/atelier-engine.js` exposes local progress via `[data-scroll-var]` and `--sc-p`. For a multi-stage track use `[data-sc-stage]` with `[data-sc-scene]` panels and optional `[data-sc-step]` indices. Scope overlays to `html.motion`. Use `[data-sc-pan]` with `[data-sc-rail]` only for real overflow and provide native touch or stacked reading. Keep parallax, hover and reveals secondary. For custom callbacks check `AtelierEngine.motionAllowed()`, preserve structural transforms and dispose listeners when unmounting.

### Move between real layout boxes

When a detail in the opening becomes part of a later explanation, try the optional [carry module](../assets/carry.mjs). Copy it next to the site's script. Use an untransformed wrapper for the moving decoration with `pointer-events: none` and `aria-hidden="true"`. Give both endpoints real dimensions. Keep essential text and controls in their ordinary DOM positions.

```js
import { carry } from './carry.mjs';
const dispose = carry(document.querySelector('.detail'), document.querySelector('.landing'), {
  via: document.querySelector('.clear-space')
});
```

As the page scrolls, the wrapper fits inside the landing box while keeping its proportions. The optional third box sets the horizontal midpoint. Inspect the entire path for clipping or collisions. Keep ancestors free of clipping, transforms, sticky positioning and independent scrolling. Animate an inner layer with the wrapper's unitless `--carry` value from 0 to 1 if the subject itself changes. Avoid transitions on the wrapper.

Resizing, loading fonts and restoring the page trigger measurement. Call `dispose.refresh()` after position-only layout changes and `dispose()` on unmount. With reduced motion, insufficient travel or a zero-size endpoint, the original styles remain. Check that the destination still makes sense without the moving detail. This is a geometric helper. Design the relationship, timing and payoff for this project.

## Keep the change in sight

On a phone, pause halfway through a normal swipe. What connects the subject to the next thing a visitor can read or do? Try a shorter in-flow move before shrinking the artwork. If a quiet interval has a purpose, keep it. Avoid adding decoration to fill a timing gap. Check the transition again on a short phone and in reverse.

Scrub slowly and stop at the payoff. Can you see what changed and why at the same time? A row entering at the bottom can be a poor trigger for a phrase already leaving the top. On narrow or short screens, tie progress to the phrase itself, put the consequence beside it or show both immediately. Leave enough time to read before releasing a pin.

For same-page links start with `@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth } }`. Allow for fixed headers with scroll padding. Keep real destinations, keyboard navigation, the URL and Back. Test the furthest visible navigation link with a click and a tap. The visitor can interrupt the trip. Skip links, reduced motion and initial deep links must remain usable immediately.

## A working study

Render [the label study](label/sequence.html) after developing your own premise if you need to check the mechanics. A sample wall label widens and makes room for a second language. The settled layout comes first in the CSS. Pinning activates only when there is enough room. Try a short viewport and switch motion preferences in the middle. Use the same board command as for other studies with an output folder outside the skill.

## Review it in motion

Try the working study in the browser. The stills from `studies.mjs --visits` show selected states only. For a marked scroll scene use studio QA with `--require-scene` on the site, or render an existing directions board or `sequence.html`. Inspect the scene frames and replay alongside the reduced layout. Inspect the same path on the working page at reading speed, interrupt it, reverse quickly, jump to an anchor, reload halfway, switch motion preferences and resize. Test a short phone, landscape and keyboard. Resolve the last change while still visible. Confirm no stale panel, unexpected scroll budget, dropped subject or inaccessible choice.

The automated check samples only the marked area and captures the path in both directions. It can miss changes in a canvas or mistake unrelated movement inside the scene for the intended effect. Watch it. Verify the designed transformation, its pacing and the reading result yourself.
