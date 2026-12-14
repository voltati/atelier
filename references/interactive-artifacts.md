# Testing an interaction

Follow the primary route to a meaningful result and back at both sizes. Check context and edits survive. Separately choose the most consequential local reversible action. A gallery swap proves little about a booking task. Never mark submissions, downloads, payments, contact actions or external navigation for automatic activation. Inspect handoffs without sending anything.

## Mark a reversible flow

For a reversible interaction, mark one representative flow with `data-qa-flow`. Use a button, summary or tab for `data-qa-action`. Mark a stable result area with `data-artifact-target` (the alias `data-qa-result` is supported). When the control cannot undo itself, mark the return control with `data-qa-reset`. Keep the result in view beside the control on a phone. Keep its resting pixels stable. Avoid autoplay, clocks and animated backgrounds there.

```html
<div data-qa-flow>
  <details>
    <summary data-qa-action>Which tracks include a transcript?</summary>
    <p data-artifact-target>Tracks 2 and 5 include a transcript.</p>
  </details>
</div>
```

The runner captures before, start, mid, after and return frames on desktop, touch and reduced-motion keyboard. It scrolls the action into view, never the result. A hidden or unchanged result and a failed return are errors. An initially collapsed result must be hidden again. For a non-reversible path, leave the markers off and test manually.

For a comparison preserve the frame and scale so only the relevant property changes. For a gallery, keep alt text and caption linked to the active image. Expose active state programmatically. Retain the previous selection if decoding fails. Keep a focused control visible during a swap, and test rapid reversal and failed loading.

On a form distinguish a prepared message from a delivered one. Show the recipient and final wording. Verify with a local intercept and cancel before submission. Where a backend is missing, provide a verified alternative or disclose the missing dependency.

## Inspect the control in use

Pick the control a visitor will actually use. Draw it next to its neighbours in the real page. What in the lettering, material or way the product works could make the selection feel unmistakably part of this site? Try one small response. For example, a moving baseline might settle beneath the selected word, leaving the other labels still. A quiet control can win. Remove effects that compete with the answer.

- **Approach and press.** On a fine pointer, distinguish preview from commitment. On touch, give immediate feedback under the finger and keep the hit area steady. Keep keyboard focus distinct from selection. Hold the press to check it, then release and move away.
- **Settle and correct.** Show the new value near the choice. Keep selection recognisable by shape, weight, position or a mark as well as colour. Use the appropriate native or ARIA state. Switch twice quickly, reverse, then repeat with reduced motion. The last choice must own both the visible result and the announced state. Avoid moving adjacent targets, stale values, delayed information and hover that sticks on touch.

When QA exercises a reversible flow, open `control-mouse.png`, `control-mobile.png` and `control-keyboard.png` in the evidence folder. Each follows a fixed patch around the original action through before, start, mid, after and return. Check neighbouring alignment, legibility, selection and any jump. Use the corresponding full `artifact-` frames to judge the result in context. QA also flags a control that moves more than eight CSS pixels after selection for review. The first response is sampled after activation. Check the held press and animation timing live. Close-ups are advisory and use existing captures without replaying the action.

## When the hero is the tool

Keep starting value, current result and action visually connected. Distinguish defaults from true zero and selected from available. Use real examples. Compare the closest pair, an unbroken string, the longest result and a correction. Explain known exceptions at the point of choice. A trip offered in one direction may have no same-day return.

After undo, reclaim empty space. Check the hover fill with both labels, touch highlight and keyboard outline. Keep the final choice and its consequences legible at the distance where someone will use them.
