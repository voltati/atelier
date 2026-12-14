# From a study to a working site

## Make the next build decision

Use the winning study as the plan. Annotate the fragile parts in a few lines in DESIGN.md. Write down what to build first, what it depends on, how it might break and what would demonstrate success. Resolve these questions in the prototype while changing course is cheap. Skip diagrams and component inventories that will never influence a decision.

- **Where must things meet?** Identify the precise visual relationships a visitor will notice. Measure where the headline ends against the art, how the baseline meets a control, the dominant shape on the phone and where the second scene takes over. Decide what stays fixed, what can reflow, and where the composition changes. Use content to find breakpoints. Try the widths immediately either side.
- **What carries meaning?** Give actual words, numbers, focus order and actions to HTML. Plan reusable layout primitives from repeated relationships. Keep one-off compositions specific. For existing sites locate the components, routing, data, validation and state owners. Keep compatible behavior and avoid replacing the stack.
- **What must arrive when?** Plan font weights, fallback metrics, crop sizes, layer boundaries, safe areas and a lightweight first paint together. Test real glyphs, long labels, a cold phone load and delayed media. Reserve dimensions. Prioritize the visible source only. Avoid loading a large desktop background just to hide it on mobile.
- **What happens over time?** Sketch the first still, the handoff between screens and the useful settled picture. For each important action decide what responds immediately, what remains still, what is reversible and where attention lands. Prototype the awkward transition before polishing an easy surface.

## Build a short piece at final quality

Pick the most likely point of failure. In the actual stack, build from just before it through the outcome. Include the real neighbouring content, type, cropped art, input and response. For example, a comparison must survive the longest option, the most similar pair, the return to a previous choice and the phone keyboard. A scrubbed diagram must land on the right value even after a jump, a resize or an interrupted reversal. Try a slower connection and one missing asset.

Inspect desktop, a short laptop and a narrow phone. Watch the route at normal speed and then interrupt it. Compare the rendered result directly against the chosen study. If the art no longer meets the type, correct the crop or recompose the layout. If a static study promised something impossible, change the study and prove the replacement. Carry the proven decisions into the remaining work. Avoid writing the entire site in one attempt followed by a list of cosmetic repairs.

## Make the ordinary actions feel finished

Follow one complete task at normal speed. Give it a consistent feel from the first navigation link to the last confirmation. Start from the response someone needs. A section marker can travel to the current chapter. A changed image can settle just before its caption. When a visitor selects something, the mark can draw under their finger and the count elsewhere can acknowledge the same decision. Use the site’s own material and verbs. Choose the touches that clarify the task.

For a first timing pass, try immediate press feedback, roughly 150–250 ms for the local change and 250–450 ms for a larger result. Overlap related changes. Never delay the actual state or leave input locked. Interrupt, undo and repeat by keyboard and touch. Preserve the final visual cues when motion is reduced.

- Give feedback at contact. Keep hit regions still as their contents respond. A quick acknowledgement can precede a slower change in the result. Use timing and easing that fit the material. Remove competing loops, waits and flourishes that postpone use.
- Design small transitions around the meaning of the control. A picked measurement can stay in place as its consequence updates. A section change can carry a shared label into the next context. Check pressed, focused, busy, unavailable, error and restored states where relevant. A shifted arrow or a colour swap alone rarely explains a change.
- Measure a repeated control **before and after the longest response**. Keep it under the same finger. Reserve space or move the control to stable ground. Do not trade this for large blank areas at other sizes.
- Zoom in on the awkward details. Compare icon weight to letter strokes, optical alignment, odd punctuation gaps, crop seams, edges of generated objects and isolated last words. Look across the page for repeated labels, pills, badges, arrows and identical header rhythms. Try the clean version alongside a solution specific to this action. Keep the one that earns its place.
- Check keyboard focus, reduced motion and a slow device. Replace spatial transitions with a clear immediate state for people who prefer reduced motion. Verify the destination as carefully as the departure.

## Compare after integration

Integrate changes on a copy. Keep the first winning study as the reference. If a separate prototype explores motion, compare it alongside the original. If the chosen reference has no scene, use the separate sequence captures for a manual motion comparison and record the gap. A match against an earlier discarded middle proves little.

Open the chosen and live openings, later frames and endings side by side. Play both transitions. Name one thing the implementation lost and try to restore it. If nothing slipped, stop. Repeat the real route after changing fonts, compressed images or output paths. Record discrepancies and unverified behavior plainly.
