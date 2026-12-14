---
name: atelier
description: >-
  Design, build or critique distinctive responsive websites and website UIs. Use for
  original sites, redesigns in existing projects, interactive studies and browser review.
---

# Atelier 2

Make a visit that could only belong to this client. Spend the largest share discovering the idea, trying the experience and planning its execution. Work in the browser. Keep notes short.

**Follow the commission.** User direction, brand assets, accessibility and existing product conventions take precedence. For focused edits or critique, compare only affected states and neighbours at matching sizes. For a redesign, run the original and trace real tasks on both screens. Preserve verified facts, identity, links and working capabilities. Reconsider styling, order and navigation independently. In `BRIEF.md`, record sources, unknowns and exactly what the user approved.

## Find the material

Open the source files, including original text alongside a summary. Follow one ready visitor and one serious doubt through a choice, its result and a correction. What specific detail could change their mind? Let it shape the interface, headline and motion. Never invent documentary proof.

**Look outside the category.** When research is allowed, inspect a strong peer for trust and an unrelated reference for colour, construction or movement. Follow a transition from trigger to consequence where possible. Extract one transferable principle from each and apply it to a different object or action. Note what you actually saw and the source in the brief. Leave their layouts, assets and motifs behind. If offline or restricted, derive the ideas from the supplied material. [No photographs](references/without-photos.md)

## Compete in colour

For substantial sites and full redesigns, build three working visits with different starting points, compositions, type, colour and behaviour. Start one at the strongest later moment. Let one succeed without art. Give each a real choice, meaningful result and distinct ending. Try the hardest scroll move on the boldest rough using simple geometry in a `data-qa-scene` track.

**Make the safest plausible finalist to bin it.** Include it among the three. Give it your best copy. Identify the one you would ordinarily ship with least resistance and remove it from contention. A straw man outside the vote doesn’t count. Honour explicit user choices.

**Give the page colour of its own.** Start with a distinctive coloured field, ink and a deliberate accent. Carry their relationship into the controls, the decision and the ending. Hide the artwork. If the personality disappears, recompose. For original work avoid white, cream and near-white default canvases, stock editorial serifs, italic emphasis and generic capsule controls. Start with expressive lettering or distinctive sans cuts. A specific brief, identity or functional need can justify exceptions. Compare [colour in context](references/design-principles.md#3-colour-and-material) and readable states.

Set `A` to this skill and `S` to the project. Make **separate pages** in `$S/_work/directions/` named `a.html`, `b.html`, `c.html`. Each needs viewport meta, a visible h1, `data-hero-cta` on the actual primary control and `data-study-focus` on the later decision. Mark layered art with `data-hero-media`. Render all three together.

```bash
node "$A/scripts/render-board.mjs" "$S/_work/directions"
```

Open `phone-journeys.png` then `desktop-journeys.png` before the key. Cover the openings. If all three offer the same interaction and finish with interchangeable slogans, rebuild the most promising later task before voting. Judge opening, choice and ending independently. Try the visits. Inspect `*-interface.png` and `*-details.png` at reading size. Pick the boldest credible visit that fits the client. Fix confusing labels or crops locally. If the user wants to choose, show the studies and wait.

## Keep the winner recognisable

**Keep the first winning `critique/NN` folder.** Inspect the full phone and desktop images. Record two visible relationships in `DESIGN.md` that must survive, e.g. how lettering meets an object and how its colour returns in the result. Keep the original files. Build from a copy of the winning page. Never paste the finished site back into the competition or replace the reference with its own output.

Before locking type, compare a real rival on a copy, from name to small labels, numbers and controls. Change grouping and rhythm. Keep the chosen colour and subject stable. Read the actual words and pictured symbols in visual order on both screens. Take a change only for a visible gain at both sizes. When a screen loses character, restore its last strong version and repair locally.

## Prototype the extraordinary move

Ship one original, reversible scroll sequence on substantial sites unless the brief rules it out. Change viewpoint, pass through a surface or assemble a working instrument in real depth. Invent the action from the subject. What does the motion reveal about the service? If it merely reassembles the same image next to unrelated controls, rethink the transformation. [Motion and spatial craft](references/scroll-choreography.md)

Compose the phone first. Give it its own path and framing. Before finished assets, test the actual move. Scrub forward and back. Stop halfway on a short and tall phone. When an object floats alone, bring its consequence closer or release the pin earlier. Keep labels and hit areas intact throughout the move. Tap mid-scroll without a jump. Keep native scroll, interruption and a complete immediate reduced-motion layout.

Set `WINNER` to the chosen folder. If it lacks the move, prototype it in that study alone and rerender the same directory before production. Keep the letter, use the new number for `WINNER` and check both [versions](references/tooling-contract.md#preserve-an-opening).

Use ImageGen by default after selection unless the user opts out. Commission the necessary views, crops and separate layers. Match the chosen palette, silhouette and negative space. Disclose unavailable generation. Preserve authentic assets and render data accurately.

**Finish the whole visit.** No navbar jump cuts. Smooth native section links under `prefers-reduced-motion: no-preference`. Check landing and Back. A press responds immediately, then its consequence settles. Reverse and repeat quickly. Keep targets still. Mark a [reversible local task](references/interactive-artifacts.md#mark-a-reversible-flow) when present. Let its result change how the visit ends. [Execution](references/execution.md)

## Verify

Run `node "$A/scripts/studio-qa.mjs" --dir "$S" --require-scene --against "$WINNER"`. Omit inapplicable flags. Draft adds `--draft` and self-review. Existing projects add `--url` with the running loopback URL and retain their production build and tests.

Open `opening-review/phone.png`, `short.png` when available and `desktop.png`. Inspect the **original** beside the live design. Play the phone scene, inspect its active frame and compare focus and ending. Restore lost relationships. Judge opening, phone, movement, interactions, type, colour and complete visit separately, then check credibility and facts. Seek authorised independent review when available. Label self-review. Technical success leaves creative review open.

For standalone sites use semantic `index.html`, `css/site.css`, accessible navigation, local assets, script-free core content, metadata and 404 with favicon. Run `node "$A/scripts/publish.mjs" "$S"` and repeat QA with `--build`. Report unverified checks. Deliver the site and key evidence. Keep studies private. Never submit real transactions in tests. Publish externally only on request.

[Tooling and legacy boards](references/tooling-contract.md) · [UX](references/concept-architecture.md) · [Opening](references/hero-planning.md) · [Selection](references/concept-critique.md) · [Review](references/blind-jury-rubric.md)
