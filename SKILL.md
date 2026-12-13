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
- In `DESIGN.md` name the most telling detail, the visitor's uncertainty and how the first could resolve the second. Write the opening and the words people will see after acting. Try the longest name, punctuation and numerals in candidate fonts. Hold meaning, key facts and primary action steady across directions.

**When revising existing work**, start with pictures of the current desktop, phone, busiest moment and ending. Ask which one a visitor would miss most. Include it in the comparison. A better later section can coexist with the original opening. Use the [revision pass](references/concept-critique.md#revising-an-existing-direction) and skip broad exploration for a focused repair.

## 2. Explore three genuinely different experiences

Read [concept architecture](references/concept-architecture.md) and [visual craft](references/design-principles.md).

**Treat the hero as a decisive creative commission.** Read [hero planning](references/hero-planning.md) before choosing a layout. For new directions in either mode, make `_work/roughs.html` first. Render a free sheet of small pictures with the command below. Open `roughs.png`. Try several genuinely different scenes, including one conceived for portrait. Push a promising detail far enough to find out what breaks. Keep the surprising rough in sight. **Start without stock styling.** Set aside pill buttons, cream grounds, floating labels, decorative ticks and generic cards while finding the idea. Establish colour, shape and lettering from this subject. Respect a supplied identity. A good later page cannot compensate for a weaker opening.

**Develop the strongest three scenes.** Use six independent canvases in `_work/sketchboard.html` with `concept-a`, `concept-b` and `concept-c` at 1440×900, plus `concept-a-mobile`, `concept-b-mobile` and `concept-c-mobile` at 390×844. Use the [fixed board starter](references/tooling-contract.md#fixed-boards-and-qa-evidence). Give each its real words, action and reason to scroll. Compare what you see first and discover next. Keep at least one idea that took a creative risk. Reject a pitch beside a detachable visual, including disguised splits, and a simple phone restack. If one fails, rescue the idea by recomposing it before letting it go.

```bash
node "$A/scripts/render-board.mjs" "$S/_work/roughs.html"
node "$A/scripts/render-board.mjs" "$S/_work/sketchboard.html"
```

1. **Critique before selection.** Use the [concept critique](references/concept-critique.md) in both modes. Open the shuffled `critique/` pairs one at a time, phone first. Give only that folder and the first-look questions to an independent critic when permitted and available. Otherwise self-critique. Look up `critiqueKey` in `redlines.json` after the verdict. Use `phone-lineup.png` and `desktop-lineup.png` to pick the most memorable phone and desktop independently, **before** judging either as part of a whole site. If they differ, rebuild the weaker view around what the stronger one discovered. Name the best idea even if it has the roughest execution.
2. **Give the strongest idea a fair trial.** Identify its biggest visible fault. Repair it before choosing. Put that revision and the most compelling alternative in `_work/heroes.html` as `a` and `b`. Use the [responsive starter](references/tooling-contract.md#responsive-page-studies) and the same command with that filename. If the whole set plays safe, replace the weakest idea with a genuinely new premise. Check the original, `comparison.png` and `short-comparison.png`. Judge the picture where it is most vulnerable. If one pair wins for imagination and another for clarity, **try keeping the best image while rebuilding the useful parts around it**. Make the join visible in the study. For urgent tasks, a clear answer matters as much as a clear action. Protect what made the winning picture work. Keep both winning files as visual references through production. Do the [interface edit](references/design-principles.md#edit-out-the-defaults) before locking the result and again on the populated page.
3. **Judge the continuation separately.** Compare three quick responsive strips in `_work/sequence.html` using the same renderer. Start below the opening. Mark one consequential moment `data-study-focus` in each. Show the real scale of a busy or populated state and a considered ending. Look at `focus-pairs.png` and `page-pair.png`. Which later screen would someone save or show a friend? Develop it as carefully as the opening. If the strongest middle belongs to a different candidate, try its reading order with the best opening. Recompose the transition and check the whole journey again.
4. For an interactive choice, show the pairs and their continuations, recommend one with a specific tradeoff and wait. When asked to complete autonomously, choose the strongest viable pair. Protect an opening relationship, a phone decision and a later payoff. If several directions are chosen, follow each through to the ending.

## 3. Prove the whole page

Use `_work/sequence.html` and the same renderer for the chosen strip and its rival at actual content lengths. Include the busiest decision, the result, the quietest interval and the last useful detail. **Test a rival for the weakest part** at both sizes using the [visual edit](references/concept-architecture.md#make-a-visual-edit). Recompose a whole screen and the way into or out of it. Change what people can see together, the dominant shape or the reading order. Small inserts and restyling count as polish. If both thumbnail views still tell the same story, try a bolder edit. Keep the more compelling result. Say what you gained and what you lost.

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

Keep reading simple. For a meaningful reversible action follow the [interaction guide](references/interactive-artifacts.md). Compose all states of the primary task with the same care as the opening. For purposeful motion use [scroll choreography](references/scroll-choreography.md) and optionally `assets/atelier-engine.js`. Provide hover, keyboard, touch and reduced-motion behaviour.

## 5. Review the real experience

Run `studio-qa.mjs` on the source. Use [`--against`](references/tooling-contract.md#preserve-an-opening) with the winning numbered folder when available. Open the pairs in `opening-review/` before sign-off. Fix the cause of failed gates, rerun and use only that successful run's manifest. In both modes use the [visual review](references/blind-jury-rubric.md).

- Open `page-pair.png`, `continuations.png` when present, `m-sequence.png` and `d-sequence.png`. Inspect full-size frames at the weakest transition, the densest decision and the ending. Check the five primary opening sizes plus landscape. Confirm apparent problems in a real viewport.
- Put the strongest earlier phone beside the live phone, then do the same for desktop at matching CSS sizes. If the build lost the best quality of either opening, restore it. Then compare the specs to the live captures. Compare the protected qualities, type, crops, reading order and changes of state. Follow the actual first action to its outcome and back on phone and desktop. Capture any missing steps locally. Never send a message or submit a real form to test a design.
- Drafts get the same visual edit and a short self-verdict. For full work give a fresh reviewer only the rubric and current evidence when independent review is available. Label self-review. Aim for ≥8/10 overall with every axis ≥7. Return structural problems to direction before polishing details. Repeat affected checks after edits.

## 6. Hand off

Give paths to the site, chosen boards and QA evidence. Show the strongest opening and a useful later view, the visual decision that improved it and remaining uncertainties. For a release, package `dist/` and repeat QA with `--build`. Check its file list, links, metadata and indexing policy. Keep it local unless publishing was requested. Verify any requested deployment at the final URL and report what was actually checked.
