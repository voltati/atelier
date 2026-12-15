# Atelier 2

**Atelier 2.0.0** designs and builds responsive websites, including redesigns in an existing codebase. Invoke it with `$atelier`.

## Audit fixes after 2.0.0

- **Browser QA** checks each visible flow, keyboard reachability, mobile accessibility, link destinations and the result of reversing an interaction. QA blocks form submissions and write requests. Reference capture leaves consent prompts untouched.
- **Static publishing** follows browser modules, resolves assets relative to their documents and checks manifest and social images. Preview builds rewrite production URLs. Rebuilding a folder also refreshes its existing publisher-owned ZIP.
- **Visual review** checks that scroll motion is visible and reversible. Boards reject duplicate panels and changes to shared assets during capture. Split layouts and heavy scrims prompt review. Clipping and inaccessible controls still fail.
- **Engine and assets** separate Copy from form submission, preserve nested hover labels and handle native dialogs. Font downloads share bytes across matching URLs. Image tools preserve WebP transparency, respect EXIF orientation and paginate large batches.

Run `npm ci` after updating to install the new parsers and PNG reader. The [verification report](audit/verification.md) maps all [96 findings](AUDIT.md) to checks, records local resource measurements and gives commands for running the checks one at a time.

## What changed in 2.0.0

The [workflow](SKILL.md) starts with the visitor's decision. Compare three working journeys at equal fidelity in `_work/directions/{a,b,c}.html`. Use the numbered phone and desktop sheets, repair the strongest overlooked idea and inspect the controls and type with the artwork covered. Commission original assets after selection. Prototype the most difficult passage before expanding the build.

Substantial websites include a [signature scroll sequence](references/scroll-choreography.md) by default. Test the motion on a short phone while the controls are in use. Compare the opening, decision and ending against the original winning study, even if its number changes on a later board.

Use a running local URL for framework projects. Static publishing and advisory Impeccable checks remain available. Manifests use `skill: "atelier-2"` with the full package version in `skillVersion`.

```bash
node scripts/render-board.mjs /path/to/project/_work/directions
node scripts/studio-qa.mjs --dir /path/to/project --url http://localhost:5173/ --require-scene --against /path/to/run/critique/02
```

See the [technical checks](references/tooling-contract.md), [creative review](references/blind-jury-rubric.md) and [paired comparison protocol](scripts/benchmark.md).

## What changed in 1.3.2

Compare what the sketches have in common before adopting the winner’s typography. Board notes now surface repeated heading choices, small labels and italic emphasis. Check the actual site with [Impeccable](https://github.com/pbakaus/impeccable) on desktop and phone during QA. Set `IMPECCABLE_BIN` to the native engine if needed. [Detection and strict mode](references/tooling-contract.md#impeccable-on-the-working-site) are separate from the creative vote.

## What changed in 1.3.1

Push the lettering in the strongest desktop sketch while protecting the phone composition. Try a detail from the subject as part of the layout, then remove it to judge its contribution. Compare the opening with the moment a customer gets a useful answer. For marked interactions the [control close-ups](references/interactive-artifacts.md#inspect-the-control-in-use) show the same area across five frames on desktop, touch and keyboard.

## Colour studies in 1.3

Keep the detail that made the sketch distinctive as you change screen size. A wide design can rely on one striking subject or empty space. Try a second palette on the same drawing and compare both versions in colour and greyscale. The [colour study](references/tooling-contract.md#colour-study) keeps these experiments separate from the blind composition vote.

## Install

From your project root, install in the project’s skill directory. Keep the site source in a separate folder.

```bash
git clone https://github.com/voltati/atelier.git .agents/skills/atelier
cd .agents/skills/atelier
npm ci
npm run browser
python3 -m pip install -r requirements.txt
npm test
```

Use Node 22+ and Python 3. If Chromium is already installed, set `CHROME` to its executable and skip `npm run browser`. Photo utilities need `python3 -m pip install -r requirements.txt` in a virtual environment. Packaging uses `flock` on Linux or WSL. Run `npm run smoke` for a temporary full site and draft package check.

Run `npm run test:fast` for browser-free tests, including the Pillow utilities. Run `npm test` for the complete suite.

To review disk usage, run `node scripts/retention.mjs SITE`. Add `--apply` to remove eligible failed and superseded QA runs. Create an empty `.pin` file in a run or its evidence folder to retain it. Latest results, unmarked older runs and board originals are preserved.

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

A successful technical run leaves visual review pending. Open `page-pair.png` for the two complete reduced-motion pages. Use `continuations.png` when present to compare the work below the first screen. Inspect `m-sequence.png` and `d-sequence.png` for the actual scroll, then check the numbered frames at reading size.

Use [`--against`](references/tooling-contract.md#preserve-an-opening) during site QA to put the chosen sketches beside live phone and desktop captures. The maker sees those comparisons separately from the evidence for a fresh critic. [Planning](references/hero-planning.md) and [the interface edit](references/design-principles.md#edit-out-the-defaults) explain how to protect a good idea from routine styling.

A local design ledger can flag repeated choices across a collection. All such warnings are advisory. Packaging creates a local `dist/` folder. Publishing is a separate action.

Read the [workflow](SKILL.md), [commands and markup](references/tooling-contract.md) or [review rubric](references/blind-jury-rubric.md).
