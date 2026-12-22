# Atelier 3

**Atelier 3.0.0-rc.6** is a skill for art-directing, building and reviewing responsive websites. Invoke it with `$atelier`. [Install](#install) · [Workflow](SKILL.md) · [Commands](references/tooling-contract.md)

> $atelier Redesign this site around the part visitors find hard to understand. Keep the existing routes and quote logic. Show me a working phone and desktop draft.

## What changed in 3

RC6 combines RC2’s competing, working designs with RC5’s short-phone composition and targeted repairs. Start with [two independent openings](references/tooling-contract.md#compare-working-studies) for a new site. For a major launch, [develop six pictures into three working studies](references/deep-planning.md). Protect approved work and [repair the weak screen](references/recovery.md). Reserve the short sketch for exploration. The [design trials](audit/atelier-3.md) document the evidence and its limits.

- **Judge the picture first.** One `studies.mjs` run captures two or three independent local sites. Add `--visits` for separate anonymous opening and later views with matching letters. Keep the original winning pixels for the [production comparison](references/production.md). Hero, feeling, artwork and originality take priority. Interactions and the whole visit follow. Time comes last.
- **Test a promising loss.** Create an [anonymous review set](references/tooling-contract.md#blind-opening-review) from two to six saved openings. Compare first impressions and the direction worth developing. When a different entry wins on artwork or one screen, [develop a challenger](references/recovery.md) and check the preserved frames for changes.
- **Edit in the browser.** A visual proof follows a section link or a marked local choice and keeps that state through the ending. Try an independent static site or inject a CSS file into a fresh visit. Each pass gets its own folder. See the first impression in `glance.png`. Open `compare.html` to slide between aligned frames. With `--against`, the report identifies pixel-identical and changed opening sizes.
- **Spot repetition.** Compare related or unrelated visits without words, branding or palette. Check the structure at the point of decision as well as the opening. The comparison uses only the proof folders you select.
- **Move with purpose.** A selection can carry the idea. For a spatial handoff the optional [carry module](references/scroll-choreography.md#move-between-real-layout-boxes) moves one decorative layer between measured layout boxes. It needs no dependency or scroll interception.

### Try it on an existing site

Run from the skill folder. Replace `S` with a trusted local project.

```bash
S=/path/to/site
node scripts/core-qa.mjs --dir "$S" --draft --proof --out "$S/_work/check"
node scripts/proof.mjs "$S" --try "$S/_work/alternative.css"
```

The second command is optional. Supply your own CSS overrides or pass a separate static folder with an index page to `--try`. For a running framework app add `--preview --url http://localhost:5173/` to core QA and `--url http://localhost:5173/` to proof. Review the [sheets and individual frames](references/tooling-contract.md#visual-proof). The draft check leaves visual judgment and full production QA open. Use the [delivery checks](references/tooling-contract.md#qa-and-delivery) before launch. New manifests use `skill: "atelier-3"` and the package version in `skillVersion`.

## Install

Choose which revision to install. The default GitHub branch tracks stable releases. For **3.0.0-rc.6** on the development machine, clone the local candidate tag into a project that does not already have Atelier installed. This leaves the development checkout on its current branch.

```bash
# From the project root, choose ONE source.
git clone --branch v3.0.0-rc.6 --single-branch "$HOME/atelier" .agents/skills/atelier
# For stable instead, use the public repository.
# git clone https://github.com/voltati/atelier.git .agents/skills/atelier
```

If you already have the desired checkout, run setup there. Keep website source in a separate folder. Use Node 22+, Python 3 with venv and Chromium. Static packaging needs util-linux `flock` on Linux or WSL.

```bash
cd .agents/skills/atelier
node -p "require('./package.json').version"
npm ci
npm run browser
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
npm run test:fast
```

With a local Chromium executable, export `CHROME` pointing to it instead of running `npm run browser`. Reactivate the virtual environment before running photo utilities or tests in a new shell. The fast suite includes Pillow checks. Run `npm test` for all tests and `npm run smoke` for the temporary static site, draft package and loopback app.

To review disk usage, run `node scripts/retention.mjs SITE`. Add `--apply` only after reviewing the proposed removals. A `.pin` file in a run or its evidence folder protects that run.

See [development and releases](CONTRIBUTING.md) for experiments, Git branches and the release checklist.

## See a concept critique

Run this fictional example from the skill folder. Follow the early drawings into two responsive compositions with the same title and kite.

```bash
proofs="$(mktemp -d)"
node scripts/render-board.mjs references/kite/roughs.html --out "$proofs"
node scripts/render-board.mjs references/kite/heroes.html --out "$proofs"
```

Open `roughs.png` first. In the second run folder choose between the two pictures in `pairs/phone-1.png`. Then open `pairs/desktop-1.png` and decide again. See `short-comparison.png` for the compact versions. In `colour-a-m.png` and `colour-a-d.png` compare the two treatments of the same kite. Which composition would you remember? Which reads faster on a phone? The [critique guide](references/concept-critique.md) explains the edit and the compromise.

For a fresh critique, give the reviewer only `pairs/` and the full-size numbered images under `critique/` in the comparison folder. They keep related views together and hide the source labels until you look up the key in `redlines.json`.

## Try it

> Use $atelier to design a small site for our oral history archive. Use the recordings and transcripts in this folder. Show me three phone and desktop pairs before you build.

> Use $atelier in draft mode to finish the selected direction in ./site. Test the transcript switcher and give me a local preview package.

Standalone delivery includes editable HTML, CSS and local assets. Existing projects keep their own stack. It studies five primary viewport sizes and a short landscape phone, with keyboard, touch, reduced motion, accessibility and performance checks. Both draft and full work include a visual edit.

A successful technical run leaves visual review pending. For a draft proof, review the printed proof folder. For full studio QA, use the current evidence directory. Open `page-pair.png` for the two complete reduced-motion pages. Use `continuations.png` when present to compare the work below the first screen. Inspect `m-sequence.png` and `d-sequence.png` for the actual scroll, then check the numbered frames at reading size.

For a lettered study, pass the saved `blind/B` folder (if B won) to [draft proof](references/tooling-contract.md#visual-proof). For [studio QA](references/tooling-contract.md#preserve-an-opening), use a numbered critique folder, a spec run or earlier QA evidence. The maker sees those comparisons separately from the evidence for a fresh critic. [Planning](references/hero-planning.md) and [the interface edit](references/design-principles.md#edit-out-the-defaults) explain how to protect a good idea from routine styling.

A local design ledger can flag repeated choices across a collection. All such warnings are advisory. Packaging creates a local `dist/` folder. Publishing is a separate action.

Read the [workflow](SKILL.md), [commands and markup](references/tooling-contract.md) or [review rubric](references/blind-jury-rubric.md).

## Earlier versions

These notes describe historical releases. Follow the [current workflow](SKILL.md) for new projects.

### 2.0.1

- **Browser QA** checks each visible flow, keyboard reachability, mobile accessibility, link destinations and the result of reversing an interaction. QA blocks form submissions and write requests. Reference capture leaves consent prompts untouched.
- **Static publishing** follows browser modules, resolves assets relative to their documents and checks manifest and social images. Preview builds rewrite production URLs. Rebuilding a folder also refreshes its existing publisher-owned ZIP.
- **Visual review** checks that scroll motion is visible and reversible. Boards reject duplicate panels and changes to shared assets during capture. Split layouts and heavy scrims prompt review. Clipping and inaccessible controls still fail.
- **Engine and assets** separate Copy from form submission, preserve nested hover labels and handle native dialogs. Font downloads share bytes across matching URLs. Image tools preserve WebP transparency, respect EXIF orientation and paginate large batches.

The [verification report](audit/verification.md) maps all [96 findings](AUDIT.md) to checks, records local resource measurements and gives commands for running the checks one at a time.

### 2.0.0

Version 2 introduced comparison of three working journeys at equal fidelity in `_work/directions/{a,b,c}.html`. The numbered phone and desktop sheets include controls and type with the artwork covered.

Version 2 used a [signature scroll sequence](references/scroll-choreography.md) by default for substantial sites. Compare the opening, decision and ending against the original winning study, even if its number changes on a later board.

Version 2 also added framework previews. Static publishing and advisory Impeccable checks remain available.

```bash
node scripts/render-board.mjs /path/to/project/_work/directions
node scripts/studio-qa.mjs --dir /path/to/project --url http://localhost:5173/ --require-scene --against /path/to/run/critique/02
```

See the [technical checks](references/tooling-contract.md), [creative review](references/blind-jury-rubric.md) and [paired comparison protocol](scripts/benchmark.md).

### 1.3.2

Compare what the sketches have in common before adopting the winner’s typography. Board notes now surface repeated heading choices, small labels and italic emphasis. Check the actual site with [Impeccable](https://github.com/pbakaus/impeccable) on desktop and phone during QA. Set `IMPECCABLE_BIN` to the native engine if needed. [Detection and strict mode](references/tooling-contract.md#impeccable-on-the-working-site) are separate from the creative vote.

### 1.3.1

Push the lettering in the strongest desktop sketch while protecting the phone composition. Try a detail from the subject as part of the layout, then remove it to judge its contribution. Compare the opening with the moment a customer gets a useful answer. For marked interactions the [control close-ups](references/interactive-artifacts.md#inspect-the-control-in-use) show the same area across five frames on desktop, touch and keyboard.

### Colour studies in 1.3

Keep the detail that made the sketch distinctive as you change screen size. A wide design can rely on one striking subject or empty space. Try a second palette on the same drawing and compare both versions in colour and greyscale. The [colour study](references/tooling-contract.md#colour-study) keeps these experiments separate from the blind composition vote.
