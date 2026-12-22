# Running Atelier

Start from [the workflow](../SKILL.md). Use this reference for an individual command or troubleshooting. Node 22+, Python 3 and Chromium are required. In the skill folder run `npm ci` once. Set `CHROME` to an installed executable or run `npm run browser`. Photo scripts also need Pillow from `requirements.txt`. Packaging uses util-linux `flock` on Linux or WSL.

Set `A` to the absolute path of the skill folder, `T="$A/scripts"` and `S` to the project. Run on trusted local work with test data.

## Compare working studies

For two or three **independent local sites**, give each a static root containing `index.html`, a charset, viewport metadata, local assets, a visible h1 and an enabled primary control marked `data-hero-cta`. Use trusted drafts and test data. These commands render working code. For existing **screenshots** use [shortlist](#blind-opening-review) instead. For a live app or a CSS experiment use [proof](#visual-proof).

```bash
node "$T/studies.mjs" "$S/_work/one" "$S/_work/two" --out "$S/_work/review"
node "$T/studies.mjs" "$S/_work/a" "$S/_work/b" "$S/_work/c" --visits --out "$S/_work/review"
```

Choose one command. Openings alone never press a control. Add `--visits` only for safe working studies. It uses the same [local actions and capture sizes](#visual-proof) as a full proof. The first screen comes from the same visit as the later views. Check the exit status and resolve capture errors before voting.

Set `RUN` to the new study set printed by the command. Keep it private and outside the public files.

1. Give a reviewer **only** `$RUN/blind/`. Look at `glance.png`, then the individual frames. Record immediate pull separately from the choice to develop. If a missing detail prevents judgment, the reviewer should name the letter, screen and detail and defer that choice. The maker repairs it and reruns the set in a new folder. Use the new key for the new vote, since letters can change. The maker reviewing their own work is doing self-review.
2. After recording the opening verdict, reveal `$RUN/later/` if requested. Letters stay the same. Each row of `visits.png` pairs a decision and ending on phone, then desktop. Check individual frames. A sampled later view cannot prove a choice worked. Exercise the real path too.
3. Keep `key.json`, `studies.json` and `structure.png` with the maker. The key maps letters to source folders. The report holds per-screen diagnostics and pairwise observations. Rows of the geometry sheet follow letter order. If applicable, resolve a [split decision](recovery.md). Each run draws a fresh random assignment. The order can repeat.

Once a letter wins, use the actual study folder for implementation and its original pixels for preservation. For example, set `WINNER="$RUN/blind/B"` if B wins. Compare production with `proof.mjs --against "$WINNER"` or `core-qa.mjs --draft --proof --against "$WINNER"`. A later rerender of B can differ from what the reviewer saw. Full studio QA uses [different reference folders](#preserve-an-opening).

## Visual proof

For the first edit, isolate the hero before building the rest. Use real lettering and art. Give each contender an index.html, viewport meta, a visible h1 and an enabled primary control with `data-hero-cta`. With `--openings`, no control is activated. Compare `glance.png`, `openings.png` and the full images in `live/` and `rival/`.

```bash
node "$T/proof.mjs" "$S/_work/one" --openings --try "$S/_work/two" --out "$S/_work/proofs"
```

The rival directory is a separate static site with its own `index.html`. Each side has its own root for artwork, type and scripts. You can compare an app running at `--url` with a static rival too. Open `structure.png` before committing to the art. The shapes should reveal two different ideas.

Set `PROOF` to the printed folder. Keep the winning files unchanged. Apply the chosen design to the actual site. For later proof or draft core runs, pass `--against "$PROOF/rival"` or `--against "$PROOF/live"`. An independent copy of the exact winning frames heads the new `openings.png`. The console and `proof.json` report which live openings are pixel-identical to the saved frames. This compares decoded pixels, including dynamic content and motion. Inspect differences visually. No change or amount of change earns approval. A missing or wrongly sized reference fails the check. For full studio QA, `--against` instead expects a [study or full QA folder](#preserve-an-opening).

For a draft, combine the technical checks and visual sample in one pass.

```bash
node "$T/core-qa.mjs" --dir "$S" --draft --proof --out "$S/_work/check"
```

Add `--preview --url http://localhost:5173/products/` for an app. Core checks use two isolated browser contexts for accessibility, layout probes at several widths and one provisional LCP run. With `--proof`, a visit replaces the usual four opening and page captures. Check the command status and `core-qa.txt`. A successful capture leaves visual review pending. This pass omits the full interaction, scene, navigation and delivery gates.

For a quick edit run the visual sample alone. Omit `--try` for one version. For a running app add `--url LOCAL` without `--preview`.

```bash
node "$T/proof.mjs" "$S" --try "$S/_work/alternative.css"
```

Make the rival answer one real question. Can the figures take the place of the headline? Would moving the crop let you remove the scrim? Put only the candidate overrides in the CSS file. It is injected after load in a fresh visit. Resolve any CSS URLs relative to the document. Neither implementation nor prior QA evidence is rewritten. For changes to content, behaviour or document order use a separate working copy. Avoid visual reordering that breaks keyboard order.

Read the comparison notes after seeing the pictures. Switching columns can leave both designs with the same detached pitch and image. Identical geometry can be deliberate in a colour study. Check any flagged text and controls at full size. The detector sees geometry. An unmarked control is unverified. Check the real route. Preserve the subject's scale when repairing the phone.

Each run gets a new directory under `_work/proofs`, or under `OUT/proofs` for core QA. Standalone `--out` sets the parent directly. Inspect the following.

| Output | How to read it |
|---|---|
| `glance.png` | Each row shows phone, desktop and short phone in colour, then the same pixels in soft monochrome. Look for an immediate subject, a distinct silhouette and a clear hierarchy. Neither saturation nor tonal contrast is a score. |
| `openings.png` | Read each row independently on phone, desktop and short phone. Compare with the preserved reference first. Inspect the full images before deciding. |
| `compare.html` | With `--against` or `--try`, open this local file and move the divider over the same crop. Home and End reveal each entire frame. Change the size or select the preserved image or rival. This works offline using the adjacent PNGs. |
| `phone.png`, `desktop.png` | Read left to right. The original appears first, then the optional rival. If the states differ look for separate `live-` and `rival-` sheets. |
| `short.png` | Compact 320×568 openings. Use the actual phone controls as well. |
| `live/`, `rival/` | Individual frames at CSS scale for legibility and crops. |
| `proof.json` | Positions, visible headings, notes, errors and geometry. Keep this private. |
| `structure.png` | With `--openings`, each row shows phone, desktop and short phone. Full visits show phone and desktop pairs for opening, choice or later view, then ending. Dark blocks are large type, grey strokes are smaller text, pale shapes are media boxes, orange is controls. |

At 390×844 and 1440×900 the proof follows a marked same-page link or tries a [marked local action](interactive-artifacts.md#mark-a-reversible-flow). Mark the actual enabled link or button with `data-hero-cta`. A primary action inside a flow can also be the `data-qa-action`. Without a supported primary route the camera may centre `data-study-focus` or sample a later view. The result frame follows one action. The ending keeps that state. **A sample cannot verify the task.** Test important alternate states, corrections, Back, deep links, reduced motion and keyboard use. Do not mark outbound actions. External resources, write requests and form submissions are blocked during proof. Keep the application itself safe to exercise.

### Compare a refinement with both sources

Suppose the first study has more impact and the second has better execution. Save the first proof directory as `PROOF`. Develop a copy of the first study in `edit` and keep both studies intact.

```bash
node "$T/proof.mjs" "$S/_work/edit" --openings --against "$PROOF/live" --try "$S/_work/two" --out "$S/_work/proofs"
```

In `glance.png` and `openings.png`, read down the preserved rough, edit and other study. Check the edit against either source in `compare.html`. If the second study was stronger, swap the source paths accordingly. `--against` reads frozen pixels. `--try` renders its input afresh. These working labels suit the maker. Give a blind critic only anonymous images.

### Blind opening review

When selection is difficult, stage a fresh look at two to six **existing** sets of opening frames. Use a rival, a preserved rough or a different run. Choose folders with unlabelled `phone.png`, `short.png` and `desktop.png` frames at the standard sizes. Pick an output folder outside the deliverable.

```bash
node "$T/shortlist.mjs" "$PROOF/live" "$PROOF/rival" --out "$S/_work/jury"
```

Only give an authorised independent reviewer the new `blind/` folder. It contains randomly lettered PNGs, a glance sheet and a short review instruction. The tool re-encodes the pixels without copying file metadata, code or process notes. Visible text inside a screenshot survives. Check for private details and version hints before sharing. Keep the adjacent `key.json` private. It maps letters to folders.

Ask for the immediate impression, then the **direction worth developing** after a close look. They can differ. Identify the most promising loss and what it needs to compete fairly. Lock that decision before revealing the key, the brief or the rest of the site. Test the repaired contender against the leader. A maker judging their own recognisable work is doing self-review even after shuffling. Use the [full review](blind-jury-rubric.md) for a finished visit.

For static opening studies, `proof.mjs --openings` reads HTML as UTF-8 just like the board renderer. Include a charset declaration in the final HTML. A full visit or live app uses the actual response.

### Recognise a repeated composition

```bash
node "$T/ledger.mjs" --proofs "$S/_work/compare.png" "$FIRST_PROOF" "$SECOND_PROOF"
```

Give two to twelve authorised proof folders in the order you want. Choose a new output filename. Each row uses the live version. Compare the proportions of the opening, how the decision occupies the screen and how the visit ends. Shared layouts are useful for a product family. For unrelated commissions, return to the material if the differences vanish. These marks approximate visible DOM geometry. Clipping, overlaps, pseudo-elements, texture and detail within media can be lost. Judge the originals. No style is scored or automatically rejected.

## Responsive page studies

Use this section for the numbered render-board workflow. For new work, use [two independent openings](#compare-working-studies) or [three working studies](deep-planning.md) with separate site roots. For an existing three-page board, put pages with viewport metadata in `_work/directions/`. Name them `a.html`, `b.html` and `c.html`. Use the same ID for the same idea across renders in this project. For a narrower comparison use the matching format below.

Give each direction a different starting point, composition, type, colour, action and ending. Let one succeed without illustration or photography. Try the hardest spatial move on the boldest rough. Give the most familiar contender just as much care. Open the numbered `glance.png` and `pairs/` first. Lock the opening verdict before the anonymous phone and desktop journeys. A single-format challenge uses only the relevant pairs. If the user wants to choose, show the studies and wait.

```bash
T="$A/scripts"
node "$T/render-board.mjs" "$S/_work/directions"
```

All assets must resolve under the served root. For files in `_work` this defaults to the project. Elsewhere it defaults to the study folder. Override with `--root`. Use `--out` for another output parent. Each render creates a fresh run. Check exit status before using its `redlines.json`.

Each page opens independently at 390×844 and 1440×900 with normal and reduced motion. A 320×568 capture checks the compact opening. Give each a visible h1 or `data-headline`, a single visible `data-hero-cta` directly on a link or button, and one visible `data-study-focus` on the consequential later view. If the decision happens in place, use a proof with a marked action. Never insert space or a dummy section to satisfy a camera. Mark essential first-screen details with `data-hero-detail`, layered media with `data-hero-media`. Keep markers on the real elements in production. Use a real h1 there.

Use local assets and fluid layouts. Keep a complete resting version. Mark `data-qa-scene` on the outer travel range for motion and matched reduced captures. For scroll scenes rendered on a `<canvas>` or `<video>` without DOM style changes, add `data-qa-renderer` on the visible `<canvas>` or `<video>` so scene checks record a manual-review note rather than failing automated DOM probes. Check the [reversible flow markers](interactive-artifacts.md#mark-a-reversible-flow) before live QA. Avoid duplicate frames, clipping and detached pitch/image openings.

### Other study formats

Use the same command with the relevant filename only when needed.

| File | Input and output |
|---|---|
| `directions.html` | Legacy combined board with three sibling articles marked `data-sequence="a"`, `"b"`, `"c"` in order. Scope styles, use unique IDs and isolate scripts |
| `roughs.html` | One free-form page of [opening experiments](hero-planning.md). Full reduced-motion sheet at 1440px in `roughs.png` |
| `sequence.html` | One to three complete or partial articles with unique lowercase sequence names. Mark the same useful decision in each. See [a working example](label/sequence.html) |
| `heroes.html` | Two or three opening articles named a, b and optionally c. Omit the later section. Adds `short-comparison.png`, 320×568 and 1280×720 views |
| `sketchboard.html`, `spec-board.html` | Fixed-size studies below |

On article c in `heroes.html`, set `data-challenge="desktop"` or `"phone"` to change only that format. The other format inherits a’s captures. Keep a and b complete. Check `inheritedFrom`. For an eyebrow or italic on a, inspect `type-a-m.png` and `type-a-d.png` after voting. These hide a label or try upright text in place.

## Fixed boards and QA evidence

```html
<!doctype html>
<html lang="en" data-direction="undecided" data-revision="1">
<head><title>Opening studies</title><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { margin: 0 }
  [data-artboard] { position: relative; display: flow-root; box-sizing: border-box; overflow: clip; width:1440px; height:900px }
  [data-viewport="390x844"] { width:390px; height:844px }
</style></head>
<body>
<section data-artboard="concept-a">
  <h1>Name</h1><p data-hero-detail>What it is and who it serves</p><a data-hero-cta href="#schedule">View schedule</a>
</section>
<section data-artboard="concept-a-mobile" data-viewport="390x844">
  <h1>Name</h1><p data-hero-detail>What it is and who it serves</p><a data-hero-cta href="#schedule">View schedule</a>
</section>
<!-- Add B and C pairs. For spec-board.html use spec-hero, spec-artifact, spec-mobile and spec-mobile-flow. -->
</body></html>
```

Keep boards as siblings without surrounding chrome. Each renders at the origin and must match its viewport. Put the opening markers on each opening, including spec-hero and spec-mobile. Both modes reject identical renderings. In failed first-screen checks on complete sketches or heroes, `repair-pairs/` and `repair.json` may help recover a promising attempt. Only successful runs enter selection.

### Colour study

Add a dormant style at the end of the chosen file. Use the matching letter. In a combined study scope both selectors to the article instead of `:root`.

```html
<style data-palette="a" media="not all">
  :root { --ground: #10193a; --ink: #fff3af; --signal: #ff7445; }
  :root .mark { fill: var(--signal); }
</style>
```

Open `colour-a-m.png` and `colour-a-d.png`. Compare the normal and alternate in colour and greyscale. Check geometry notes and raw `a-m-alternate.png` and `a-d-alternate.png`. Substitute b or c as needed. Held copies do not run the test. For directions check `colour-a-m-later.png` and `colour-a-d-later.png` for reduced focus and ending. Exercise selected and pressed states manually. Preserve the reference when adopting changes. See [the kite example](kite/heroes.html).

## First look

For complete directions, judge `phone-journeys.png` and `desktop-journeys.png` by row. Compare close choices in `pairs/` for openings and `later-pairs/` for focus and ending. `critique/NN/` holds individual views, pages and available scene frames, contact sheets and playback. Show fresh reviewers only anonymous material and the [first-look questions](concept-critique.md#first-look). Keep labelled lineups, notes and the run-specific `critiqueKey` in `redlines.json` out of the vote.

Use `page-pair.png` for full strips, `continuations.png` below the fold and `focus-pairs.png` for pivotal views. A blank continuation means the page fitted. Check `NAME-m.png`, `NAME-d.png`, `-focus.png` and `-end.png` at reading size. See `studies`, `artboards`, `reviewNotes` and `interfaceNotes` for dimensions, warnings and hashes. These diagnostics cannot certify taste.

### Interface proofs

After the first vote, open `phone-interface.png` and `desktop-interface.png` to see the openings with detected artwork suppressed in place. Compare `phone-details.png` and `desktop-details.png` to see the name, title, action, reading text, choice, figures and CSS colour samples in the same numbered order. Live QA adds `m-interface.png`, `d-interface.png`, `m-details.png` and `d-details.png`. Use the live and study strips side by side.

These are diagnostic views. Selectors can miss artwork, suppress a background needed for contrast, or pick an incidental label. Crops show details at CSS scale and may cut off a line. Swatches omit blended colours and their proportions. Repeated-type prompts use the dominant rendered font where available and fall back to the CSS family. Inspect the original and the real control before deciding.

## Preserve an opening

For `proof.mjs` and `core-qa.mjs --draft --proof`, use the original `blind/LETTER`, `live/` or `rival/` frames. For `studio-qa.mjs`, point `--against` at the original winning `critique/NN` folder, a spec run or earlier QA `evidence/`. A missing or invalid explicit reference fails QA. Inspect `opening-review/` outside blind evidence. It matches normal openings, reduced views, short phone, later views and available scene stages. Legacy boards may have only a reduced opening.

For a revision it also looks in sibling runs from the same source path and matches the first successful version by letter. Keep unrelated work apart. Check the pictures if letters were reassigned. Large changes in light or coloured area include photographs and are prompts for inspection. Never chase a percentage. Keep source assets separately. The run copies study HTML but leaves external styles, fonts and assets in place.

## Reading the live evidence

Check exit status. Failure preserves the previous successful `.qa/qa-latest/evidence/` or `.qa/build-latest/evidence/`. The current `manifest.json` and board redlines include `skillVersion` alongside the major-version `skill` family. `visualReview: "pending"` leaves creative review to the reviewer. Record the verdict in DESIGN.md.

| Files | Inspect |
|---|---|
| `page-pair.png`, `continuations.png` | Fresh reduced-motion pages scrolled through and returned to the origin |
| `m-sequence.png`, `d-sequence.png`, `landscape.png` | Normal-motion visit, up to 24 frames per device. Check gaps live and inspect `metrics.json` for stops and section lengths |
| `m-scene-1.html`, `d-scene-1.html` | Recorded movement and reversal beside `*-scene-1.png` and `*-scene-1-reduced.png`. Check the seven phone frames, the observed `-active.png` and the range of visible changes in metrics. Verify warnings for fully visible controls blocked at their centre by overlays or inert ancestors. A growing quiet band in adjacent frames prompts review. This estimate uses horizontal contrast and can miss textured gaps. Verify timing live |
| `*-focus.png`, `*-end.png` | The chosen later view and last viewport |
| `hover-*.png`, `control-*.png` | Pointer changes and [five-state control crops](interactive-artifacts.md#inspect-the-control-in-use) on mouse, touch and keyboard where available |

## Asset helpers

```bash
python3 "$T/triage-photos.py" "$S/img/src" --out "$S/_work"
python3 "$T/palette.py" --out "$S/_work/palette" "$S/img/src/detail.jpg"
python3 "$T/prep-images.py" "$S/img/src/detail.jpg" "$S/img/detail" --ratio 4:3 --focus 0.4,0.6
python3 "$T/prep-images.py" "$S/img/src/detail.jpg" "$S/og.jpg" --og
node "$T/font.mjs" google "$FAMILY" 400,700 --dir "$S/fonts"
node "$T/icons.mjs" --dir "$S" --text "$INITIALS" --font fonts/display.woff2 --ground "$GROUND" --ink "$INK"
node "$T/inspect-ref.mjs" --out "$S/_work/refs" "$REFERENCE"
node "$T/ledger.mjs" "$(dirname "$S")" "$(basename "$S")"
```

Palette crops use the displayed orientation after EXIF rotation. Use full paths for photos that share a basename. The first 24 palette rows appear in `palette.png` and remaining pages in `palette-2.png` and later files. Responsive WebP preserves alpha. OG JPEG flattens transparency onto white.

Verify embedding rights and glyph coverage. The font helper supports Google Fonts Latin subsets, `--ext` for Latin Extended and Fontshare slugs. Keep references private. Use the advisory ledger for known collections only. It compares sibling projects’ decisions, fonts, common CSS and approximate section order.

## Optional engine hooks

- **Root state classes:** adds `html.js`, `html.motion` (when motion allowed), and `html.nav-away` (when `scrollY > 140` scrolling down — use to retract fixed headers cleanly).
- **Reveals (one-shot `IntersectionObserver` -> adds `.is-in`):** `[data-reveal]`, `[data-curtain]`, `[data-line-draw]`. Above-the-fold elements are pre-marked `.is-in` on frame 0.
- **Scroll-scrubbed CSS vars (`--sc-p` `0..1`, `--scroll-p` on root):** `[data-sc-scrub]`, `[data-scroll-var]`.
- **Word reveal:** `[data-sc-words]` splits text into `.sc-w` spans and toggles `.is-lit`.
- **Parallax & drift:** `[data-parallax="18"]`, `[data-drift="-16"]` (compositor `translate3d`, never put CSS `transition: transform` on these).
- **Pinned multi-beat stage:** `[data-sc-stage]` containing `[data-sc-scene]` panels and `[data-sc-step="0..n"]` markers (toggles `.is-active` and `data-active-scene`).
- **Horizontal pan rail (desktop):** `[data-sc-pan]` containing `[data-sc-rail]`.
- **Pointer polish (fine pointer only):** `[data-magnetic="6"]`, `[data-tilt="3.5"]`, `[data-spotlight]`, `[data-split-hover]`, `[data-fill-hover]`.
- **Interactive hover/tap photo preview stage:** `[data-hover-stage]` containing `[data-stage-img]`, optional `[data-stage-caption]`, and interactive rows with `data-hover-src`, optional `data-hover-srcset`, `data-hover-alt`, `data-hover-caption` (toggles `.is-active` and `.is-swapping`).
- **Smart `.mbar` auto-hide:** `.mbar` automatically gets `.is-hidden` whenever any `[data-hero-cta]`, `[data-hide-bar]`, `footer`, or open `<dialog>` is visible. Never put `aria-hidden="true"` on a visible `.mbar`.
- **Native `<dialog>` & WhatsApp form:**
  - Open/close buttons: `data-open-dialog="#wa-dialog"`, `data-close-dialog`.
  - Form: `<form data-wa-form data-wa-phone="COUNTRYCODEANDNUMBER" data-wa-intro="Hello!">` with optional clipboard button `data-wa-copy` (`data-copied-label="Copied"`).
- **Public JS API:** `window.AtelierEngine = { motionAllowed, isFinePointer, createSpring, onScroll, onIdle }`.

---

## QA and delivery

### Existing project preview

Keep the original project running on trusted loopback HTTP(S) without credentials. Use safe test data and mark only reversible local flows. Test important routes individually.

```bash
node "$T/studio-qa.mjs" --dir "$S" --url http://localhost:5173/products/
```

Add `--require-scene` for a required scroll scene. Only use `--against` with a [studio reference](#preserve-an-opening). Add `--draft` in draft mode. Never combine `--url` with `--build`. The real route receives layout, axe, performance, navigation, motion and evidence checks. Read `skippedChecks` for source lint, static tokens, packaging and missing coverage. Run the framework’s tests and production build.

### Impeccable on the working site

`studio-qa.mjs` runs installed Impeccable at 1440×900 and 390×844, including draft and build runs. Inspect `impeccable.json` beside evidence. Review mode separates findings, errors and unavailable engines. With `--require-impeccable`, missing coverage, detector errors and primary findings block. Advisories remain advisory. The native engine must support `engine-probe` and `detect --json --viewport`. QA checks `IMPECCABLE_BIN`, user installs and PATH without downloading.

### Static QA and packaging

Keep the original [winning frames](#preserve-an-opening) unchanged and work on a copy of the source site. Note two visual relationships to preserve in `DESIGN.md`. Compare the original with the finished build. Never replace the reference with the finished site. Record sources, unknowns and explicit approvals in `BRIEF.md`. See [execution](execution.md) and [the review guide](blind-jury-rubric.md).

Run `node "$T/studio-qa.mjs" --dir "$S"` with applicable options. Use opaque in-gamut `--ink` and `--ground` on `:root`, `:focus-visible`, a reduced-motion media query, named controls and valid destinations. For multi-stage motion set `data-qa-scroll="multi"` on html. Add `--require-scene` for required motion; visible `canvas[data-qa-renderer]` / `video[data-qa-renderer]` tracks and touch `[data-sc-pan]` rails emit a pending manual-review note instead of failing DOM probes (hidden or undeclared renderers still fail). This also fails abrupt jumps on visible, long same-page navigation links and late text changes on the 320 × 568 phone. `metrics.navigation` records distinct scroll positions per destination. Test collapsed menus and custom scrollers manually. Reduced-motion navigation should be immediate.

| Check | Blocking | Advisory |
|---|---|---|
| Mobile LCP | ≥ 2500 ms | ≥ 2000 ms |
| Initial transfer (rounded) | — | > 650 KiB |
| Visible non-inline tap target | < 24px | Primary height < 44px |
| Fixed chrome / short bar controls / target side | — | > 156px / > 4 / < 36px (aim 44px) |
| Files | Missing 404 in build QA | Missing 404 in lint, DESIGN.md, BRIEF.md, og.jpg, favicon.svg, robots.txt, sitemap.xml, apple-touch-icon.png |
| Metadata | Title outside 1–70 | Description, OG image tag |
| Live | Overflow, collisions, broken requests, failed action or return, serious/critical axe issues | Other axe findings |

Use `node scripts/contrast.mjs --check --require-root --css SITE/css/site.css` to enforce the standalone token checks. Without `--check`, the contrast CLI reports findings without failing on low ratios. Draft LCP measurements use one provisional sample. Release QA requires three valid cold samples.

Review the exit status first. A failed run preserves the previous successful `.qa/qa-latest/evidence/` or `.qa/build-latest/evidence/`. Open the PNGs listed by the current `manifest.json` and check `metrics.json`. Use the individual viewport frames for fidelity.

For a standalone site run these commands from the skill folder. Review each result before continuing.

```bash
node "$T/studio-qa.mjs" --dir "$S"
node "$T/publish.mjs" "$S"
node "$T/studio-qa.mjs" --dir "$S" --build
```

The publisher writes `dist/`. Use a dedicated source directory. Every non-excluded HTML page can ship. Keep experiments in `_work/` and never place sensitive data among runtime files. Build a local draft without flags, or supply `--preview ORIGIN` to rewrite the production origin from the canonical link or `--prod ORIGIN`. For an indexable production package use `--index --zip` instead, then repeat build QA. The ZIP is a sibling of `dist/`. Declare dynamic assets via `--assets "$S/_work/assets.json"` containing a JSON array of site-relative paths. Only unchanged owned outputs are replaced.

The draft `_headers` file requests `X-Robots-Tag: noindex` on hosts that support it. Verify the actual response. Use access controls for private work. When deployment is requested use the project's chosen host, then check the origin and capture real views.

```bash
node "$T/check-robots.mjs" "$ORIGIN" draft  # or production
node "$T/look.mjs" "$ORIGIN" "$S/captures" phone:390x844:0:m wide:1440x900:0 phone-page:390x844:full:m page:1440x900:full
```
