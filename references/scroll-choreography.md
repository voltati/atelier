# Motion in context

Start with the unanimated sequence. What relationship is hard to follow between two particular frames? Decide what should stay still, what can change and when the visitor has learned enough to move on. Try the motion and the still cut at the same offsets. Keep the one that best explains the change without slowing the task.

For example, preserve a detail's position while the surrounding frame reveals its scale, or carry a selected line into a compact review. Make the motion specific to the material. The landing, reading and correction states deserve as much care as the entrance. Small hover, focus, press and selection feedback belongs in drafts too. A short page may be complete with those alone.

## Direct the transition

- Sketch the entry, meaningful middle and exit on both devices. A long pinned section costs real reading distance. If it only makes the same photo bigger, try a short transition in flow. Reserve additional scroll for additional information. Keep the subject recognisable through the crop.
- Use native scrolling and responsive input. Never gate reading on finishing an animation. Keep type in its frame and hold still where someone is making a comparison. Give an interruption, a quick reversal and a direct anchor landing the same attention as a smooth downward pass.
- Prefer CSS for simple changes. Animate specific properties such as `transform` and `opacity`. Check the cost of masks and filters. Avoid `transition: all`, layout transitions and transitions on scroll-controlled transforms. Choose timing for this distance and action. Repeating a flourish on every entry makes it harder to find a change of state.
- For a multi-stop sequence mark `<html data-qa-scroll="multi">`. The bundled stages and pan rails are detected automatically. Inspect `m-sequence.png` and `d-sequence.png`. Sampled style changes can come from navigation or an unrelated reveal. Watch the intended transition live at reading speed, then quickly in reverse. Inspect the same path with reduced motion.

## Implementation

- Use `@supports (animation-timeline: view())` for progressive native CSS effects. The page must remain complete without them.
- Use `assets/atelier-engine.js` for cached geometry, `--sc-p` and `--scroll-p`. For custom behaviour see `AtelierEngine.onScroll(fn)`, `createSpring(opts)` and `onIdle(el, fn)`. Check ancestors for sticky positioning and unintended scroll containers. Prefer `overflow-x: clip` to hiding overflow on the root.
- A `[data-sc-stage]` can swap `[data-sc-scene]` panels using `[data-sc-step]`. Fill the sticky frame intentionally, leave room for navigation and size the track to what changes. Remove unused travel and collapse the track when sticky content cannot fit. A `[data-sc-pan]` rail needs real overflow and a native touch or stacked alternative.
- Drive a crop or position with `[data-scroll-var]`. Check `[data-sc-words]` masks for descenders and legibility throughout. Keep essential words readable from the start. Limit `[data-reveal]`, `[data-curtain]` and `[data-line-draw]` to secondary content. Test a direct load halfway down the page.
- Reserve `[data-parallax]` or `[data-drift]` for meaningful depth with safe crop margins. Keep hover effects behind a fine-pointer check. Never hide essential controls on touch or move keyboard focus during scroll.

## Review

Make the opening readable at frame zero. Resolve every change before the subject leaves view. For reduced motion remove spatial movement, delays and excess travel while preserving all information, structural transforms, keyboard access and state changes. Avoid resetting intentional rotations or positioning on unrelated elements. Check both a fresh reduced-motion load and a preference change while moving.

For meaningful motion record the element, purpose, trigger or travel range, moving property and reduced state alongside the section plan in `DESIGN.md`. Omit an inventory of routine CSS feedback.
