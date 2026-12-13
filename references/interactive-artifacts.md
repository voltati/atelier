# Choosing and testing an interaction

Start with the visitor's uncertainty. An archive may need an audio sample, a print shop may need a size comparison, a venue may only need a visible timetable. Leave the timetable visible when there is nothing to discover. Do not invent a widget to populate QA frames.

## Follow the promise

Write the path from the opening action to the first point where the visitor can make an informed decision. Include the most populated useful state and a correction. Choose the most consequential **local reversible** action as the flow. A gallery is the task when the visitor is comparing photographs. When the visitor is planning an order, a gallery swap says little about their ability to assemble, check and change it.

Keep the visitor’s own choice prominent. Test a long name, the last entry in a group, an empty state and several choices. Can someone see what changed and what to do next without hunting? If the result is out of sight, move feedback into the row or change the composition. Avoid attaching a permanent bar to a short task. Keep the final control clear of the keyboard and fixed chrome.

**Both sizes, both modes.** Follow the actual primary route on a fresh page. Capture its destination and the meaningful final local state, then undo or go back. Store missing views alongside the study with descriptive names. Keep the frames from the automatic action separate. Check the return restores context and edits survive when appropriate. For a direct external action inspect the destination safely and stop before leaving. Never mark a submission, payment, download, external navigation or contact action for automatic activation.

## Mark a reversible flow

For a reversible interaction, mark one representative flow with `data-qa-flow`. Use a button, summary or tab for `data-qa-action`. Mark a stable result area with `data-artifact-target`. When the control cannot undo itself, mark the return control with `data-qa-reset`. Keep the result in view beside the control on a phone. Keep its resting pixels stable. Avoid autoplay, clocks and animated backgrounds there.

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

When QA exercises a reversible flow, open `control-mouse.png`, `control-mobile.png` and `control-keyboard.png` in the evidence folder. Each follows a fixed patch around the original action through before, start, mid, after and return. Check neighbouring alignment, legibility, selection and any jump. Use the corresponding full `artifact-` frames to judge the result in context. The first response is sampled after activation. Check the held press and animation timing live. Close-ups are advisory and use existing captures without replaying the action.

## When the hero is the tool

Give the visitor real material to work on immediately. A controlled comparison can itself be the arresting image. Let a change to the input explain the subject in that picture. Keep the starting value, the current result and the action visually connected. When a scale moves, distinguish the default from the true zero and the selection from the available range. Compare the same words at the same size, with a meaningful difference isolated. Check the longest input as a piece of typography too. When comparing letter spacing, keep line breaks together where possible. Check ordinary words as well as an unbroken string. A single stranded letter or a second specimen shrinking independently can ruin the comparison without losing any data.

After a change, check the actual consequence before the handoff. An available outbound trip may have no same-day return. Signal a known exception where the choice is made, before selection. Check that the mark and its meaning are visible together. A final list shown to another person needs to read beyond arm's length. Open the full state and look at which control gets more emphasis than the result. Test corrections without losing the selections.

## Look again after the edit

Open the original page, the first useful selection, and the empty state after undoing it. Is an empty result occupying a screen the visitor could have used? Does the selected state deserve more room or a quieter background? In a result meant for another person, check it from their viewing distance. Keep the name, quantity and amount together.

Leave the pointer on the revised action. Touch it on a phone, then use the keyboard. Check both labels if the control changes its meaning. A restyled button can inherit its old hover fill and lose the words. A focus outline can run through the next line. Check the same states again after taking away a visual default.
