# Running Atelier

Use Node 22+, Python 3 and Chromium. Run `npm ci` in the skill folder once. Set `CHROME` to a Chromium executable or run `npm run browser` there. Photo tools also need Pillow (`requirements.txt`). Packaging uses util-linux `flock` for locking, available on Linux and WSL. Run these commands on trusted local work. Adapt example filenames and arguments to the brief.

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
node "$T/render-board.mjs" "$S/_work/sketchboard.html"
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

## Board starter and QA evidence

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

Replace the sample content. Keep boards as siblings without surrounding chrome. Each board renders alone at the origin. Both viewport and artboard dimensions must match. Put an `h1` or `[data-headline]` and a visible `[data-hero-cta]` control on every opening, including spec-hero and spec-mobile. Use an actual `h1` in production. Place `data-hero-cta` directly on the primary link or button. Only one should be visible. Mark essential first-screen details such as an event date or offer with `data-hero-detail` on their visible text elements. The checker samples word edges and flags possible occlusion for visual review. It cannot judge contrast over a photograph or every masked letter.

On desktop, `firstScreen` checks the positions of actual headline text and the main action against large detached media on the opposite side. This blocks typical split heroes on each sketch, spec and live opening, including draft and build QA. Mark the real footprint of custom or layered artwork with `data-hero-media`. Keep the marker in production. Images, SVG, video, canvas, figures and common CSS backgrounds are detected directly. Moving the marker, changing ratios or adding a slight overlap is never a fix.

The renderer also rejects byte-identical concepts. Failed runs keep diagnostic PNGs without `comparison.png` or a successful manifest. Geometry cannot certify originality or a thoughtful phone layout. Review the originals one pair at a time against the individual rejection tests before opening the comparison. Set revision per render, direction after choice. Use the new `boards/<pass>-<run>/redlines.json` only after successful exit. Verify loaded font families against the design. Desktop and mobile use 1440×900 and 390×844 CSS pixels.

For reversible tasks see the [interaction guide](interactive-artifacts.md). The optional engine can be included with `<script defer src="js/engine.js"></script>`. Use site-specific scripts for custom behaviours.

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

The four gates cover accessibility, layout and performance, local requests and navigation, CSS craft, and live evidence. Define opaque `--ink` and `--ground` colours in `:root`, use in-gamut colours, provide `:focus-visible` and `@media (prefers-reduced-motion: reduce)`, and keep hover changes visible on desktop. A primary link needs a valid destination. Give every control an accessible name. Aim for 44px touch targets. Keep essential information readable at every scroll stop. Set `data-qa-scroll="multi"` on the html element for multi-stage motion.

| Check | Blocking | Advisory |
|---|---|---|
| Mobile LCP | ≥ 2500 ms | ≥ 2000 ms |
| Initial transfer (rounded) | — | > 650 KiB |
| Fixed chrome / short bar controls / target side | — | > 156px / > 4 / < 36px (aim 44px) |
| Files | Missing 404 in build QA | Missing 404 in lint, DESIGN.md, BRIEF.md, og.jpg, favicon.svg, robots.txt, sitemap.xml, apple-touch-icon.png |
| Metadata | Title outside 1–70 | Description, OG image tag |
| Live | Overflow, collisions, broken requests, failed action or return, serious/critical axe issues | Other axe findings |

Review the exit status first. A failed run preserves the previous successful `.qa/qa-latest/evidence/` or `.qa/build-latest/evidence/`. Open the PNGs listed by the current `manifest.json` and check `metrics.json`. The two full-page overviews settle reveals. Use the individual frames for fidelity.

The publisher writes `dist/`. Use a dedicated source directory. Every non-excluded HTML page can ship. Keep experiments in `_work/` and never place sensitive data among runtime files. Build a local draft without flags, or supply `--preview ORIGIN` to rewrite the production origin from the canonical link or `--prod ORIGIN`. For an indexable production package use `--index --zip` instead, then repeat build QA. The ZIP is a sibling of `dist/`. Declare dynamic assets via `--assets "$S/_work/assets.json"` containing a JSON array of site-relative paths. Only unchanged owned outputs are replaced.

The draft `_headers` file requests `X-Robots-Tag: noindex` on hosts that support it. Verify the actual response. Use access controls for private work. When deployment is requested use the project's chosen host, then check the origin and capture real views.

```bash
node "$T/check-robots.mjs" "$ORIGIN" draft  # or production
node "$T/look.mjs" "$ORIGIN" "$S/captures" phone:390x844:0:m wide:1440x900:0 page:1440x900:full
```
