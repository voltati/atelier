---
name: atelier
description: >-
  Art-direct, build and verify responsive static websites. Use for distinctive landing pages,
  portfolios, product launches, event sites and editorial or business sites when the user wants
  visual directions, desktop and phone studies, a working static build or visual QA.
---

# Atelier

Design for one visitor, one question and the evidence that answers it. Inspect the rendered images. A passing script cannot decide whether a page is good.

Use the requested workspace. `A` means the absolute directory containing this file, `S` the site root. Read the [tooling contract](references/tooling-contract.md) for setup, markup, commands and evidence. Keep experiments in `$S/_work/`, sources in `img/src/` and runtime assets in `css/`, `js/`, `fonts/` and `img/`. Adapt to existing structure for a focused edit. Run the relevant stages only for critiques, partial deliverables or revisions to an approved direction.

**Full** includes visual exploration, implementation, technical QA and a blind critique when available. **Draft** keeps the same concept work, copy, usability and responsive checks. Use `--draft` for QA, skip the jury and limit cosmetic refinements. A draft can stay entirely local.

## 1. Find the evidence

- Record the audience, intended action, verified facts with sources, approved assets, constraints and open questions in `BRIEF.md`. Respect the language, writing system and voice of the audience. Never invent claims, logos, reviews, credentials or functionality. Label assumptions in the handoff.
- Inspect original material before collecting references. With photos, view the contact sheet and likely originals at detail size. Map subject, proof, usable resolution after cropping and focus per device. Sample colours from a deliberate crop. With thin material, work from a name, process, catalogue, specimen, schedule or other genuine detail.
- Write the exact opening in `DESIGN.md`. Try the longest name, punctuation and numerals in candidate fonts. Hold the meaning, key wording and primary action steady across directions.

## 2. Explore three pairs

Read [concept architecture](references/concept-architecture.md) and [visual craft](references/design-principles.md). Sketch more arrangements than needed with real asset proportions. Let one take a risk with the order of information. Change the point of entry, relationship between elements, method of proof or path into the next section. A typeface swap or mirrored grid alone does too little.

Create `_work/sketchboard.html` with `concept-a`, `concept-b` and `concept-c` at 1440×900, plus `concept-a-mobile`, `concept-b-mobile` and `concept-c-mobile` at 390×844. Mark essential words with `data-hero-detail`, the actual primary control with `data-hero-cta` and custom artwork with `data-hero-media`. Render the six boards.

1. Inspect each pair separately, phone first. Reject a generic pitch next to detachable media, including decorated splits, and a phone layout that merely restacks it. What relationship depends on this subject? What breaks if a competitor takes its place? Can a visitor read the premise and reach the next step? Fix the weaker screen and render again.
2. Open `comparison.png` small only after the individual reviews. Replace any reskin of another candidate in this brief. Record the visible gain and tradeoff of each pair.
3. For an interactive choice, show the pairs, recommend one and wait for selection. When asked to complete the site autonomously, choose the strongest viable pair. Protect two visible qualities, including one phone decision.

## 3. Prove the whole page

Sketch narrow full-length strips of both layouts, from the first view through evidence to the last useful action. Redesign the least specific transition. In `_work/spec-board.html` set real copy, local photos, fonts, reusable CSS tokens and the four views below.

| Board | View |
|---|---|
| `spec-hero` | 1440×900 opening |
| `spec-mobile` | 390×844 opening with deliberate crop, breaks and controls |
| `spec-artifact` | 1440×900 pivotal task in context, with initial and result states or a key reading section |
| `spec-mobile-flow` | 390×844 result of the task or the equivalent lower section on the phone |

Render and inspect all four PNGs and `redlines.json`. Verify headline breaks, loaded type, spacing, focus and the two protected qualities. Test fluid layouts at 320×568, 768×1024 and 1280×720 using real viewports. Keep the successful run paths, revision, copy, asset map, tokens and section plan in `DESIGN.md`. Record short `Concept:`, `Desktop:`, `Mobile:`, `Sequence:`, `Type:` and `Palette:` lines. If working in a known collection, use the advisory ledger after the design is recorded. Similarities with other projects never require changes or block delivery.

## 4. Build

Promote the chosen CSS into `css/site.css`, with semantic `index.html`, the correct language and direction, one h1, a skip link, focus styles and accessible navigation. Retain the hero markers. Serve assets locally. Check font coverage, permission to embed, responsive crops, image dimensions and meaningful alt text. Preserve essential content without scripts. Provide appropriate metadata, icons, sharing image and a useful `404.html`. Use verified origins and facts for canonical links, sitemap and structured data.

Keep reading simple. For a meaningful reversible action follow the [interaction guide](references/interactive-artifacts.md). For purposeful motion use [scroll choreography](references/scroll-choreography.md) and optionally `assets/atelier-engine.js`. Provide hover, keyboard, touch and reduced-motion behaviour. Verify destinations without sending messages or submitting real forms.

## 5. Verify the translation

Run `studio-qa.mjs` on the source. Fix the cause of failed gates, rerun and use only that successful run's manifest. Inspect `phone-short.png`, `mhero.png`, `tablet.png`, `laptop.png` and `dhero.png`, scroll frames, both overviews and available interaction frames. Compare the four specs against live captures at matching CSS sizes. Check legibility, first-fold continuity, subject crop, feedback, return path and the weakest section. Test the primary action by hand, including any external handoff up to the point of leaving the page.

In full mode give a fresh reviewer only the [blind review rubric](references/blind-jury-rubric.md) and current evidence when independent review is available. Aim for ≥8/10 overall with every axis ≥7. If working alone, apply the rubric and identify it as self-review. Return structural problems to direction before polishing details. Repeat affected checks after edits.

## 6. Hand off

Give paths to the site, chosen boards and QA evidence, plus remaining uncertainties. For a release, package `dist/` and repeat QA with `--build`. Check its file list, links, metadata and indexing policy. Keep it local unless publishing was requested. Verify any requested deployment at the final URL and report what was actually checked.
