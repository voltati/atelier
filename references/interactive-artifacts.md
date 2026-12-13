# Choosing and testing an interaction

Start with the visitor's uncertainty. An archive may need an audio sample, a print shop may need a size comparison, a venue may only need a visible timetable. Leave the timetable visible when there is nothing to discover. Do not invent a widget to populate QA frames.

For a reversible interaction, mark a single representative flow. Use a button, summary or tab for `data-qa-action`. Mark a stable result area with `data-artifact-target`. When the control cannot undo itself, mark the return control with `data-qa-reset`. Keep the result in view beside the control on a phone. Keep its resting pixels stable. Avoid autoplay, clocks and animated backgrounds there.

```html
<div data-qa-flow>
  <details>
    <summary data-qa-action>Which tracks include a transcript?</summary>
    <p data-artifact-target>Tracks 2 and 5 include a transcript.</p>
  </details>
</div>
```

The runner captures before, start, mid, after and return frames on desktop, touch and reduced-motion keyboard. It scrolls the action into view, never the result. A hidden or unchanged result and a failed return are errors. An initially collapsed result must be hidden again. For a non-reversible path, leave the markers off and test manually. Never mark a submission, purchase, download, external navigation or contact action for automated activation.

For a comparison preserve the frame and scale so only the relevant property changes. For a gallery, keep alt text and caption linked to the active image. Expose active state programmatically. Retain the previous selection if decoding fails. Keep a focused control visible during a swap, and test rapid reversal and failed loading.

On a form distinguish a prepared message from a delivered one. Show the recipient and final wording. Verify with a local intercept and cancel before submission. Where a backend is missing, provide a verified alternative or disclose the missing dependency.
