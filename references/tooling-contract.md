# Running Atelier

Use Node 22+, Python 3 and Chromium. Run `npm ci` in the skill folder once. The helper in `scripts/lib/pw.mjs` can launch a system Chromium for your own studies too. Set `CHROME` to a Chromium executable or run `npm run browser` there. Photo tools also need Pillow (`requirements.txt`). Packaging uses util-linux `flock` for locking, available on Linux and WSL. Run these commands on trusted local work. Adapt example filenames and arguments to the brief.

```bash
A=/absolute/path/to/atelier
S=/absolute/path/to/site
T="$A/scripts"
mkdir -p "$S"/{_work,css,js,fonts,img/src}

# Optional input preparation
python3 "$T/triage-photos.py" "$S/img/src" --out "$S/_work"
python3 "$T/palette.py" --out "$S/_work/palette" "$S/img/src/detail.jpg"
node "$T/font.mjs" google "Instrument Sans" 400,700 --dir "$S/fonts"
node "$T/inspect-ref.mjs" --out "$S/_work/refs" https://example.org

# Render at the corresponding stage
node "$T/render-board.mjs" "$S/_work/roughs.html"
node "$T/render-board.mjs" "$S/_work/sketchboard.html"
node "$T/render-board.mjs" "$S/_work/heroes.html"
node "$T/render-board.mjs" "$S/_work/sequence.html"
node "$T/render-board.mjs" "$S/_work/spec-board.html"

# Only for projects within an identified collection
node "$T/ledger.mjs" "$(dirname "$S")" "$(basename "$S")"

# As needed during implementation
python3 "$T/prep-images.py" "$S/img/src/detail.jpg" "$S/img/detail" --ratio 4:3 --focus 0.4,0.6
python3 "$T/prep-images.py" "$S/img/src/detail.jpg" "$S/og.jpg" --og
node "$T/icons.mjs" --dir "$S" --text "AB" --font fonts/display.woff2 --ground '#171717' --ink '#ffffff'
cp "$A/assets/atelier-engine.js" "$S/js/engine.js"

# Add --draft to either QA command for draft mode
node "$T/studio-qa.mjs" --dir "$S"
node "$T/publish.mjs" "$S" --preview https://preview.example.org
node "$T/studio-qa.mjs" --dir "$S" --build
```

The ledger compares exact recorded design choices in sibling folders and common CSS declarations. It reads no portfolio unless invoked. History is optional and advisory. The font helper supports Google Fonts Latin subsets (`--ext` for Latin Extended) and Fontshare slugs. Use local files with verified glyph coverage and embedding rights for other scripts. Use `inspect-ref` only for a specific question on an accessible page. Keep references private. Never ship copied artwork or fonts from reference pages.

## First pictures

`roughs.html` is a single free-form page for [hero planning](hero-planning.md). Use local assets. The renderer captures the full sheet as `roughs.png` from a 1440 × 900 viewport with reduced motion. Mix proportions, try alternative crops, draw with text or SVG and put discoveries next to each other. Use ordinary document flow so the page grows with the drawings. No required markup, approval or quality score. The manifest records the proof separately from the six opening boards. For directions and specs use the following formats.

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
<!-- Add B and C pairs. For spec-board.html use the four spec names in SKILL.md instead. -->
</body></html>
```

For `spec-board.html` and `sketchboard.html`, replace the sample content. Keep boards as siblings without surrounding chrome. Each board renders alone at the origin. Both viewport and artboard dimensions must match. Put an `h1` or `[data-headline]` and a visible `[data-hero-cta]` control on every opening, including spec-hero and spec-mobile. Use an actual `h1` in production. Place `data-hero-cta` directly on the primary link or button. Only one should be visible. Mark essential first-screen details such as an event date or offer with `data-hero-detail` on their visible text elements. The checker samples word edges and flags possible occlusion for visual review. It cannot judge contrast over a photograph or every masked letter.

On desktop, `firstScreen` checks the positions of actual headline text and the main action against large detached media on the opposite side. This blocks typical split heroes on each sketch, spec and live opening, including draft and build QA. Mark the real footprint of custom or layered artwork with `data-hero-media`. Keep the marker in production. Images, SVG, video, canvas, figures and common CSS backgrounds are detected directly. Moving the marker, changing ratios or adding a slight overlap is never a fix.

The renderer also rejects byte-identical concepts. Failed runs keep diagnostic PNGs without `comparison.png` or a successful manifest. Geometry cannot certify originality or a thoughtful phone layout. Use the anonymous matches first, then inspect each original on its own merits. Set revision per render, direction after choice. Use the new `boards/<pass>-<run>/redlines.json` only after successful exit. Verify loaded font families against the design. Desktop and mobile use 1440×900 and 390×844 CSS pixels.

For reversible tasks see the [interaction guide](interactive-artifacts.md). The optional engine can be included with `<script defer src="js/engine.js"></script>`. Use site-specific scripts for custom behaviours.

## Responsive page studies

For the critique round use `heroes.html` with two responsive opening articles in order `a` and `b`, without the later section. An optional third study `c` is supported. Each successful run preserves its own images. The renderer makes `concept-a.png`, `concept-a-mobile.png` and corresponding pairs, `comparison.png`, plus actual 320×568 and 1280×720 views in `a-m-short.png`, `a-d-short.png` and `short-comparison.png`. The shorter sizes are optical checks at this stage. Inspect the first fold and the headline, then confirm the live result.

If A has a detected eyebrow or italic headline, the renderer also produces `type-a-m.png` and `type-a-d.png` for the relevant sizes. Read `typeStudies` in `redlines.json`. These optional proofs remain outside the blind pairs. Check whether a label provides useful context and whether the emphasis helps the reading before reworking the real composition.

For a single-screen study, keep `a` and `b` complete. Add `<article data-sequence="c" data-challenge="desktop">…</article>` after them in `heroes.html`. Design only the new wide composition in C. The renderer copies A’s phone and short phone into C’s references and compares just A and B on that screen. Use `data-challenge="phone"` to hold A’s desktop and laptop instead. On the changed screen all three compete. The unchanged views are marked `inheritedFrom` in the manifest. An ordinary C without this attribute still needs both views. The new view must render differently. Keep styles scoped so they leave A intact.

Use `sequence.html` for three short continuations without their openings, then again for the visual edit. The optional `directions.html` compares three complete pages. The same responsive markup produces the six opening boards, the full-length strips, the strips below the first fold and the important later view. Three sibling articles in order `a`, `b`, `c` each render alone at 390×844 and 1440×900. Real CSS controls the composition. Set one visible `data-study-focus` per article at each size. Keep IDs unique across the file. Use the chosen language and replace all sample content.

```html
<!doctype html>
<html lang="en" data-revision="1">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page studies</title>
<style>body{margin:0} [data-sequence]{display:flow-root}</style>
<article data-sequence="a">
  <h1>Name</h1>
  <p data-hero-detail>Offer and context</p>
  <a data-hero-cta href="#choice-a">Specific action</a>
  <!-- Compose the approach, decision, result and closing detail -->
  <section id="choice-a" data-study-focus>Actual content at reading size</section>
</article>
<!-- Add b and c with their own compositions, markers and IDs -->
</html>
```

In `sequence.html` put one to three responsive alternatives in the same format. Use names such as `original` and `edit` for revisions. Focus on the same visitor decision or outcome in each. A study may start just before a difficult transition. Both `heroes.html` and `directions.html` check the openings. `sequence.html` permits partial studies. All modes preserve the fixed four-view `spec-board.html`.

Use local files, fluid CSS and stable representative states. Avoid fixed-height wrappers, empty placeholders, mandatory JS and animations in the study. Share markup generation where practical. The early study can be rough. For a dense catalogue use actual lengths and representative long entries.

`page-pair.png` shows the full strips at equal CSS scale. `focus-pairs.png` compares the marked areas in real viewports. Inspect `NAME-m.png`, `NAME-d.png` and their `-focus.png` frames at reading size. `redlines.json` records heights, offsets, hashes and paths. For `directions.html` it also records the six openings under `artboards` and the page measurements under `studies`. `continuations.png` removes the opening viewport when any page continues below it. A blank column means the entire page fitted.

### Colour study

In `heroes.html`, add a dormant style after your normal styles for the contender you want to test. Match `data-palette` to the article name. A single block can change the ground, type and individual illustrated details at both widths. These illustrative selectors assume the page uses the corresponding variables. Use your own artwork and colours.

```html
<style data-palette="a" media="not all">
  [data-sequence="a"] { --ground: #10193a; --ink: #fff3af; --signal: #ff7445; }
  [data-sequence="a"] .mark { fill: var(--signal); }
</style>
```

Run the usual hero board command. Open `colour-a-m.png` and `colour-a-d.png`. The top row places the original beside the alternate and the lower row shows both in greyscale. For B or C substitute that letter. The separate `a-m-alternate.png` and `a-d-alternate.png` keep full size. The test only runs on actively rendered screens, never on a held copy. Compare crop and shape yourself. The renderer flags changed boxes and identical captures as review notes. Neither colour nor greyscale decides the winner.

Promote the chosen colours into the real styles and render the normal and short openings again. Only that regular render enters the anonymous concept comparisons and live QA. The [kite example](kite/heroes.html) includes a working alternative.

## First look

Open `pairs/phone-1.png` and continue through the phone matches, then the desktop matches. Each image puts two candidates side by side at equal scale with anonymous numbers. Three directions produce three matches per screen. Each appears once on the left and once on the right. Two directions produce one match per screen. The sides switch between devices. The numbers stay consistent inside one run.

If a complete sketchboard or hero study failed only first-screen checks, use `repair-pairs/` to identify promising ideas. The process still exits with an error. `repair.json` contains the key and issues, and cannot replace a successful render. A broken asset, duplicate image or incomplete run needs correction first. No diagnostics belong in the selection shown to the client.

On initial three-way boards, `reviewNotes` may flag that the headline and action centres stay in similar places. Read the actual pictures. Useful consistency is fine. Distinguish shared navigation from a repeated composition. The note carries no score.

Successful `sketchboard.html`, `heroes.html` and `directions.html` runs also give you `critique/01/phone.png` and `desktop.png` and one folder per alternative. The numbered pairs are shuffled together. For `heroes.html` the same folder includes `short.png` and `laptop.png`. A critic needs only `pairs/`, `critique/` and the [first-look questions](concept-critique.md#first-look). The `critiqueKey` field in `redlines.json` maps folder numbers back to the original letters. Keep the key, notes and labelled comparisons out of the first look. Read the key from the same run. It changes independently for each set.

In hover and marked interaction frames, an advisory can flag a label whose solid text colour equals the surface underneath. Read the actual screenshot. The check cannot establish contrast over imagery, gradients, transparencies or layered content. Look for a disappearing word, a focus outline crossing a label, and a touch state that persists after tapping.

After a first judgment, open `phone-lineup.png` and `desktop-lineup.png` **separately**. A broad desktop view can drown a bolder idea on a phone. Compare with the original PNGs at full size. `interfaceNotes` in `redlines.json` and `sequences` in live metrics can point out pill-shaped controls or labels and broad cream backgrounds. These are prompts for the [interface edit](design-principles.md#edit-out-the-defaults). Sampling visible elements and CSS paint can miss layers, masks or image colours. Verify in the picture. No rule bans a colour or shape.

## Preserve an opening

Pass `--against <folder>` to `studio-qa.mjs` with the numbered folder of the chosen concept (for example `…/heroes-…/critique/02`), a successful spec run or a prior QA `evidence/` folder from **this** project. The tool puts `opening-review/phone.png` and `desktop.png` beside the evidence folder. Where available, it adds `short.png` and `laptop.png`. Each shows the reference and the live capture at equal CSS scale. Use these pairs in the maker's review. Give the blind reviewer only the current evidence. A missing comparison is a warning. Make the comparison manually if needed.


## Control close-ups

A successful reversible exercise can also produce `control-mouse.png`, `control-mobile.png` and `control-keyboard.png`, in drafts and full builds. The [control review](interactive-artifacts.md#inspect-the-control-in-use) uses five fixed crops of the corresponding artifact frames. The proof adds no input events or scoring thresholds. When unavailable, inspect the originals and the live control.

## Reading the live evidence

A successful `manifest.json` records the technical result. `visualReview: "pending"` always means that human or agent judgment is separate. Record the verdict in `DESIGN.md` without editing generated evidence.

- `page-pair.png` combines `m.png` and `d.png` from fresh reduced-motion contexts after a scroll through and an instant return to the origin. On longer pages `continuations.png` shows the same pair starting one viewport down. No reveal or sticky styles are overridden. A flat screenshot cannot show all states of pinned content. The `full` option in `look.mjs` uses the same overview method.
- `m-sequence.png` and `d-sequence.png` show ordered normal-motion viewport captures from opening to ending before interactions. Numbered `m-view-NN.jpg` and `d-view-NN.jpg` are the larger originals. Capture stops at 24 views per device. On very long or changing pages inspect gaps separately with `look.mjs`. Check entrance timing, reversal and touch behaviour live.
- `metrics.json` → `sequences` includes actual y positions, headings in view, section lengths and prompts for visual inspection. Very narrow `object-fit: cover` crops are estimates based on the image and box aspect ratios, before additional CSS zoom, masking or overlays. A long section, tight crop or action outside the tested flow is a reason to look. None is a creative score or an automatic rejection.
- Inspect `landscape.png` at 844×390 too. A short landscape viewport may scroll to finish reading the opening. Its first-screen fit prompts are advisory. Verify clipping, overlap and the ability to reach the action in context.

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

### Impeccable on the working site

`studio-qa.mjs` runs the full installed Impeccable detector on the local URL at 1440×900 and 390×844, including draft and build runs. It also checks navigation. Read `impeccable.json` beside the evidence folder for both views, including advisories on clear scans. Verify each finding in context, especially text over images. Recheck affected screens after edits. A rule can fire at one width alone. Inspect the corresponding area on the other screen even when the detector stays silent. Keep the blind reviewer’s first look independent of lint results.

The engine is discovered via `IMPECCABLE_BIN`, the user engine directory (including cached 0.1.24) or PATH. Use a native engine supporting `engine-probe` and `detect --json --viewport`. Nothing is downloaded by QA. Review mode reports findings, errors and unavailable engines separately. Add `--require-impeccable` to block on missing coverage, detector errors or primary findings. Advisory findings remain advisory.

The four gates cover accessibility, layout and performance, local requests and navigation, CSS craft, and live evidence. Define opaque `--ink` and `--ground` colours in `:root`, use in-gamut colours, provide `:focus-visible` and `@media (prefers-reduced-motion: reduce)`, and keep hover changes visible on desktop. A primary link needs a valid destination. Give every control an accessible name. Aim for 44px touch targets. Keep essential information readable at every scroll stop. Set `data-qa-scroll="multi"` on the html element for multi-stage motion.

| Check | Blocking | Advisory |
|---|---|---|
| Mobile LCP | ≥ 2500 ms | ≥ 2000 ms |
| Initial transfer (rounded) | — | > 650 KiB |
| Fixed chrome / short bar controls / target side | — | > 156px / > 4 / < 36px (aim 44px) |
| Files | Missing 404 in build QA | Missing 404 in lint, DESIGN.md, BRIEF.md, og.jpg, favicon.svg, robots.txt, sitemap.xml, apple-touch-icon.png |
| Metadata | Title outside 1–70 | Description, OG image tag |
| Live | Overflow, collisions, broken requests, failed action or return, serious/critical axe issues | Other axe findings |

Review the exit status first. A failed run preserves the previous successful `.qa/qa-latest/evidence/` or `.qa/build-latest/evidence/`. Open the PNGs listed by the current `manifest.json` and check `metrics.json`. Use the individual viewport frames for fidelity.

The publisher writes `dist/`. Use a dedicated source directory. Every non-excluded HTML page can ship. Keep experiments in `_work/` and never place sensitive data among runtime files. Build a local draft without flags, or supply `--preview ORIGIN` to rewrite the production origin from the canonical link or `--prod ORIGIN`. For an indexable production package use `--index --zip` instead, then repeat build QA. The ZIP is a sibling of `dist/`. Declare dynamic assets via `--assets "$S/_work/assets.json"` containing a JSON array of site-relative paths. Only unchanged owned outputs are replaced.

The draft `_headers` file requests `X-Robots-Tag: noindex` on hosts that support it. Verify the actual response. Use access controls for private work. When deployment is requested use the project's chosen host, then check the origin and capture real views.

```bash
node "$T/check-robots.mjs" "$ORIGIN" draft  # or production
node "$T/look.mjs" "$ORIGIN" "$S/captures" phone:390x844:0:m wide:1440x900:0 phone-page:390x844:full:m page:1440x900:full
```
