---
name: atelier
description: >-
  Art-direct, build and critique responsive static websites. Use for distinctive landing pages,
  portfolios, product launches, event sites and editorial or business sites when the user wants
  original directions, desktop and phone studies, a working static build or visual QA.
---

# Atelier

Design for one visitor, one question and the evidence that answers it. Aim for a page someone could sketch from memory, including something they saw **after** the opening. Four passing gates establish technical readiness. A visual decision needs rendered evidence.

`A` is the absolute directory containing this file, `S` the site root. Read the [tooling contract](references/tooling-contract.md) for setup, markup, commands and evidence. Keep experiments in `$S/_work/`, sources in `img/src/` and runtime assets in `css/`, `js/`, `fonts/` and `img/`. Respect the project's structure, audience, language and writing system. For critiques, focused edits and approved directions, do only the relevant work.

**Draft** keeps the creative standard, complete visitor journey, real content, responsive behaviour, purposeful motion and visual edit. Use `--draft` for technical QA and self-review the images. **Full** adds the complete checks and a blind critique when available. Either can stay local.

## 1. Find the idea in the material

- Record the audience, intended action, verified facts with sources, approved assets, constraints and open questions in `BRIEF.md`. Never invent claims, logos, reviews, credentials or functionality. Label assumptions in the handoff.
- Open the contact sheet and likely originals at detail size. Map subject, proof, usable resolution after cropping and focus per device. With thin material start from language, process, catalogue, specimen, schedule or another verifiable detail.
- In `DESIGN.md` name the most telling detail, the visitor's uncertainty and how the first could resolve the second. Draft the essential facts and the words people will see after acting. Leave the first line open until you see it in the picture. Try the longest name, punctuation and numerals in candidate fonts. Hold meaning, key facts and primary action steady across directions.

**When rebuilding a site**, separate facts and working visitor tasks from inherited layout, decoration and section order. A URL alone does not require the old design. Keep useful capabilities and requested constraints. Derive a fresh sequence from what visitors need to decide. If the owner selects a particular study, name what they chose and keep unrelated decisions open.

**When revising an existing direction**, start with pictures of the current desktop, phone, busiest moment and ending. Ask which one a visitor would miss most. Include it in the comparison. A better later section can coexist with the original opening. Use the [revision pass](references/concept-critique.md#revising-an-existing-direction) and skip broad exploration for a focused repair.

## 2. Explore three genuinely different experiences

Read [concept architecture](references/concept-architecture.md) and [visual craft](references/design-principles.md).

**Find a picture worth commissioning.** For new directions in either mode, read [hero planning](references/hero-planning.md). First draw `_work/roughs.html`. Use the board command below and open `roughs.png`. Find the instant, detail or transformation somebody will remember. Draw it before giving the page a header or a place for a headline. Try a close encounter on the phone and use the width of the desktop for scale, tension, space or an unexpected point of view. Use real pairings of names, numbers and dates even in the roughs. Start without a standard header, pill buttons, cream ground, badges or cards. Let this material and any supplied identity set the style.

**Develop three independent compositions.** Use six canvases in `_work/sketchboard.html` with `concept-a`, `concept-b` and `concept-c` at 1440×900, plus `concept-a-mobile`, `concept-b-mobile` and `concept-c-mobile` at 390×844. Use the [fixed board starter](references/tooling-contract.md#fixed-boards-and-qa-evidence). Develop the most original rough **first**, to the same finish as the obvious answer. Copy its critical gesture directly into the first study. Give it your best type and action. Design each alternative from a blank frame. Cover the words. Would one interchangeable layout explain all three? A title and button flanked by two objects can be just as generic as a stock split screen. Give at least one idea a radically different silhouette, scale and reading order. If all three rely on the same centrepiece, draw the strongest alternative without it.

**Challenge what all three inherited.** Before styling a shared header or setting global heading rules, give one sketch a different reading order and typographic voice. Try it without the usual label, accent rule, italic punchline or paired button treatment. Keep the actual actions and brand constraints. Save each stage’s CSS separately so later studies can still be compared with the original.

```bash
node "$A/scripts/render-board.mjs" "$S/_work/roughs.html"
node "$A/scripts/render-board.mjs" "$S/_work/sketchboard.html"
```

1. **Choose for imagination before feasibility.** Follow the [concept critique](references/concept-critique.md). Look at `pairs/phone-*.png`, then `pairs/desktop-*.png`. For each match, which picture would you fight to keep, and why? Record the two screen favourites before checking clarity, finish or cost in the full-size `critique/` images. Use an independent critic when permitted and available. Otherwise label self-critique. Reveal `critiqueKey` and inspect `interfaceNotes` in `redlines.json` afterwards. A favourite can win by its artwork alone. Before adopting its styling, run the [shared choices review](references/concept-critique.md#shared-choices) on both screens. A broken frame can still hold the best idea. Use `repair-pairs/` if available, then fix and rerender before selection.
2. **Make the risky idea work.** Put a fully resolved version of the most memorable idea and its toughest rival into `_work/heroes.html` as `a` and `b`. Use the [responsive starter](references/tooling-contract.md#responsive-page-studies). Compare the rough and the resolved image at the same size. Protect the exact gesture, contact or contrast that makes the picture work. When one screen feels weaker, challenge only that screen with `<article data-sequence="c" data-challenge="desktop">` or `"phone"`. Keep the winning companion. Name the visible advantage if a safer idea wins.
   - **Direct the eye with colour.** On the favourite, hold the drawing still and try a real change of light, ground, ink and focal accent. Use [the colour study](references/tooling-contract.md#colour-study) in `heroes.html`. Inspect `colour-a-m.png` and `colour-a-d.png`. Can you pick out the subject quickly? What catches your eye next? A vivid button alone rarely gives the picture a voice. Keep the stronger treatment through the [interface edit](references/design-principles.md#edit-out-the-defaults). Respect fixed brand colours.
   - **Finish the desktop lettering.** Inspect `type-a-d.png` and `type-a-m.png` when present. Try a different relationship between the real name and the subject on the winning drawing. Keep the best phone intact. Test [one detail from the material](references/hero-planning.md#lettering-and-edges) with and without it. Keep the version you can recognise at a glance and still read up close.
3. **Judge the continuation separately.** Compare three quick responsive strips in `_work/sequence.html` using the same renderer. Start below the opening. Mark one consequential moment `data-study-focus` in each. Show the real scale of a busy or populated state and a considered ending. Look at `focus-pairs.png` and `page-pair.png`. Which later screen would someone save or show a friend? Develop it as carefully as the opening. If the strongest middle belongs to a different candidate, try its reading order with the best opening. Recompose the transition and check the whole journey again.
4. For an interactive choice, show the pairs and their continuations, recommend one with a specific tradeoff and wait. When asked to complete autonomously, choose the strongest viable pair. Protect an opening relationship, a phone decision and a later payoff. If several directions are chosen, follow each through to the ending.

## 3. Prove the whole page

Use `_work/sequence.html` and the same renderer for the chosen strip and its rival at actual content lengths. Include the busiest decision, the result, the quietest interval and the last useful detail. **Test a rival for the weakest part** at both sizes using the [visual edit](references/concept-architecture.md#make-a-visual-edit). Recompose a whole screen and the way into or out of it. When the visitor must compare, show two real choices together on the phone. Try putting the same art to work identifying each choice at that scale. Carry the chosen identity and essential conditions into the result. For other pages change the dominant shape or reading order. If both views still tell the same story, try a bolder edit. Name the gain and the cost.

In `_work/spec-board.html` use final words, local assets, fonts, reusable CSS tokens and these four views.

| Board | View |
|---|---|
| `spec-hero` | 1440×900 opening |
| `spec-mobile` | 390×844 opening with deliberate crop, breaks and controls |
| `spec-artifact` | 1440×900 pivotal visitor decision in context, with initial and result states or a key reading section |
| `spec-mobile-flow` | 390×844 outcome of that decision, clear of chrome, or the equivalent reading detail |

Render and inspect four PNGs and `redlines.json`. Verify headline breaks, loaded type, spacing, subject and the protected qualities. Test fluid layouts at 320×568, 768×1024 and 1280×720 using real viewports. Save successful run paths, revision, copy, asset map, tokens and section plan in `DESIGN.md`. Record short `Concept:`, `Desktop:`, `Mobile:`, `Sequence:`, `Type:` and `Palette:` lines. In a known collection use the advisory ledger. Similarities with other projects never require changes or block delivery.

## 4. Build

Promote the chosen CSS into `css/site.css`, with semantic `index.html`, correct language and direction, one h1, a skip link, focus styles and accessible navigation. Retain the hero markers. Serve assets locally. Check font coverage, permission to embed, responsive crops, image dimensions and meaningful alt text. Use a typeset name if no mark was supplied. A small drawn symbol beside it still invents an identity. Preserve essential content without scripts. Provide appropriate metadata, icons, sharing image and a useful `404.html`. Use verified origins and facts for canonical links, sitemap and structured data.

Keep reading simple. For a meaningful reversible action follow the [interaction guide](references/interactive-artifacts.md). Give one important control the character of the work. Compare rest, press, choice and reversal. Keep the selected state readable after the pointer leaves and the result visible beside the choice. For purposeful motion use [scroll choreography](references/scroll-choreography.md) and optionally `assets/atelier-engine.js`. Provide hover, keyboard, touch and reduced-motion behaviour.

## 5. Review the real experience

Run `studio-qa.mjs` on the source. Review the full Impeccable results on the working page and again on the packaged build when shipping. Report missing or failed scans explicitly. Resolve findings against the rendered view and repeat affected checks. Use [`--against`](references/tooling-contract.md#preserve-an-opening) with the winning numbered folder when available. Open the pairs in `opening-review/` before sign-off. Fix the cause of failed gates, rerun and use only that successful run's manifest. In both modes use the [visual review](references/blind-jury-rubric.md).

- Open `page-pair.png`, `continuations.png` when present, `m-sequence.png` and `d-sequence.png`. Inspect full-size frames at the weakest transition, the densest decision and the ending. Check the five primary opening sizes plus landscape. Confirm apparent problems in a real viewport.
- Put the strongest earlier phone beside the live phone, then do the same for desktop at matching CSS sizes. If the build lost the best quality of either opening, restore it. Then compare the specs to the live captures. Compare the protected qualities, type, crops, reading order and changes of state. Follow the actual first action to its outcome and back on phone and desktop. Capture any missing steps locally. Never send a message or submit a real form to test a design.
- **Would you put this in front of the client?** Put the desktop opening, the phone opening and a useful outcome side by side. Give each its own verdict. Show the owner what a customer would recognise and which uncertainty the site resolves. Inspect [the control in use](references/interactive-artifacts.md#inspect-the-control-in-use). Fix the least convincing moment. Preserve stronger parts of an earlier proposal.
- Drafts get the same visual edit and a short self-verdict. For full work give a fresh reviewer only the rubric and current evidence when independent review is available. Label self-review. Aim for ≥8/10 overall with every axis ≥7. Return structural problems to direction before polishing details. Repeat affected checks after edits.

## 6. Hand off

Give paths to the site, chosen boards and QA evidence. Show the strongest opening and a useful later view, the visual decision that improved it and remaining uncertainties. For a release, package `dist/` and repeat QA with `--build`. Check its file list, links, metadata and indexing policy. Keep it local unless publishing was requested. Verify any requested deployment at the final URL and report what was actually checked.
