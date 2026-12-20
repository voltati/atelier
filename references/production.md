# Give the opening a working visit

For a focused edit, preserve matching frames and check the affected states and neighbours. Run the existing tests. Leave successful work alone.

## Carry the chosen study forward

If the studies are already judged, start from the winning files. Keep the original frames beside them. From a [study comparison](tooling-contract.md#compare-working-studies), use the selected letter inside `blind/` as `WINNER`. From a proof, use the selected `live/` or `rival/`. For a recovery, use the winning edit only if it survived comparison with both sources. Skip repeat ideation when the choice is settled.

At implementation size, check the two relationships that gave the opening its force. If they disappear, find the actual cause in the crop, line break, spacing or stacking. Move routine copy or controls before compromising the subject. Check a 1280 × 720 laptop between the short phone and large desktop.

## Bring the art into the site

Use the winning study itself. Make its words live, its first action clear and its important detail visible. Let the controls take their shape and tone from the work. Protect what people came for on a 320 × 568 phone. Try moving supporting copy, changing the crop or working the action into the picture before shrinking the subject. Check the medium view too. On a working product keep the common task close.

**See the actual frames before filling in the rest.** Use this skill folder as `A`, your project as `S`. Mark the main action itself with `data-hero-cta`. For [two contenders](tooling-contract.md#visual-proof), give each a static folder and index.html, UTF-8, viewport metadata and real fonts. For one opening, pass the site directly and omit `--try`. Use `--url LOCAL` for a running app.

```bash
node "$A/scripts/proof.mjs" "$S/_work/one" --openings --try "$S/_work/two" --out "$S/_work/proofs"
```

Open `glance.png` before the diagnostics. Does the shape have the same force in the soft monochrome view? Check `openings.png` and the originals for a telling detail that has been lost, an awkward overlap or the main action falling out of reach. Compare with the first colour study, even if it is unfinished. When a strong direction has a broken crop, repair it and compare again. Use the [anonymous review](tooling-contract.md#blind-opening-review) for a fresh decision. If it [feels flat](hero-planning.md#when-it-feels-flat), change the staging before adding finish.

Save the best proof’s `live` or `rival` folder unchanged. If a direction wins desktop and loses phone, keep the desktop intact and make a new phone cut. Check the resulting pair against the first frames. Sometimes the brave framing was there at the start and only a local repair was needed.

## Spend the idea twice

Give the most interesting state **after a choice** the same craft. Make a detail from the opening do a second job. A visitor who skips ahead should still feel they landed somewhere exceptional. Put the practical advice that resolves a doubt beside the decision. Carry it through to the ending. Inspect real labels, numeral pairs, margins and the last line.

**Give movement a reason.** On substantial sites invent one reversible transformation that reveals how the subject works. Change the thing itself when someone acts. A new number, hover or fade rarely tells the whole story. Keep targets still and the answer immediate. If the change depends on scrolling, prototype the hardest [scroll move](scroll-choreography.md) before finishing assets. At halfway, what can you see that neither endpoint shows? Scrub backwards, pause and tap. Preserve native scroll and a complete immediate reduced-motion layout. Honour quiet briefs.

**Use the space around the subject.** Where scale, warmth or material matter, give the eye a physical reference. Check where the weight sits and what receives the shadow, with the light both on and off. For comparison, keep a recognisable part of the subject in view while its neighbour arrives at the same scale. In a restrained experience let the content set the pace. Put the invitation or instruction where the visitor can see it without opening every entry.

## Build and edit in the browser

Build out the winner. Keep originals and private studies out of delivery.

Use semantic HTML, accessible navigation, local assets and real destinations. For standalone sites start with UTF-8 and viewport metadata, a skip link to `#main`, one h1, metadata, favicon and script-free essentials. Link `css/site.css`. Use the real root `--ink` and `--ground` colours, visible `:focus-visible`, generous touch targets and reduced motion from the start. Mark the important later view with `data-study-focus` and a [reversible local action](interactive-artifacts.md#mark-a-reversible-flow) when present. Never mark a submission, download or external action as a test action.

For a **draft**, use the original `WINNER` above. Omit `--against` without a reference. For a running app use `--url LOCAL` on proof and `--preview --url LOCAL` on core QA.

```bash
node "$A/scripts/core-qa.mjs" --dir "$S" --draft --proof --against "$WINNER" --out "$S/_work/check"
```

Repeat the glance and close review against the original. Use `compare.html` to see what moved. Inspect `phone.png`, `short.png` and `desktop.png`. Take the fastest route at 320px, 390px and desktop. Change a choice, switch away and return. Check what stayed selected, what the visitor can actually see and what the handoff says. Avoid silent substitutions. Test keyboard, touch, Back and reduced motion. Recheck the affected frames after the final fix.

## Finish

Run the project's tests and production build. For delivery beyond a draft use [full QA and packaging](tooling-contract.md#qa-and-delivery). Run `node "$A/scripts/studio-qa.mjs" --dir "$S"` with `--url` for a running app and `--require-scene` for required scroll scenes. Studio `--against` takes a numbered board critique, spec run or previous QA evidence. Keep the lettered study or proof frames for the draft comparison above. For standalone delivery run `publish.mjs` locally and repeat QA with `--build`. Never submit or publish externally without permission.

Judge the [whole experience](blind-jury-rubric.md) separately from technical checks. Seek independent review when authorised. Label self-review. Deliver the work, key evidence and anything unverified.
