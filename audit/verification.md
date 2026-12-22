# Verification of the 96 audit findings

This record covers the 2.0.x audit. See the [Atelier 3 trials](atelier-3.md) for RC6 results and the [current release checklist](../CONTRIBUTING.md) for new work.

Reviewed the [audit](../AUDIT.md) against the working tree on 15 December 2026 and consolidated all remediation work (R1–R22) into the standard `node:test` suite under [scripts](../scripts). **All 96 findings are addressed and covered by automated `node:test` suites or measured local fixtures.** The legacy standalone audit harness scripts have been retired and migrated into real CLI, module, and Chromium tests.

- **Fast non-browser suite (`npm run test:fast`)**: runs `fast.test.mjs`, `impeccable.test.mjs`, `ledger.test.mjs`, `publish.test.mjs`, `source-contrast-lint.test.mjs`, `utilities-engine.test.mjs`, and `audit-static.test.mjs`.
- **P1 regression suite (`scripts/audit.test.mjs`)**: runs all 10 high-priority audit cases (`#1, #2, #3, #5, #6, #21, #23, #24, #35, #48`) as individual `node:test` cases against loopback servers and Chromium.
- **Browser & CLI regression suite (`scripts/audit-browser.test.mjs`)**: exercises real CLIs (`inspect-ref.mjs`, `render-board.mjs`, `layout-check.mjs`, `studio-qa.mjs`, `core-qa.mjs`, `lcp.mjs`, `icons.mjs`, `look.mjs`) and exported Playwright helpers with zero source slicing or eval shims.
- **Complete suite (`npm test`)**: runs every `scripts/*.test.mjs` file end to end.

## Evidence by finding

Numbers in ranges are inclusive. Every test file name below lives under [scripts](../scripts).

| Finding | What was verified | Evidence |
|---|---|---|
| 1 | Form owner checks prevent external submitters from firing. A POST was blocked while a local toggle worked. | audit.test, engine.test |
| 2 | Neither a consent choice nor an unrelated offer was activated. The inspector recorded the obstruction. | audit.test, audit-browser.test |
| 3–4 | Copy performed a clipboard write without opening a window. Separate submit, repeated clicks, denial and label restoration worked. | audit.test, engine.test |
| 5–7 | Query strings survived, hash variants shared a request, redirects reached their final responses, loops failed, HEAD→GET fallback and PDF fragments worked, and encoded, literal and missing fragments were distinguished. | routes.test, audit.test, browser-qa-cli.test |
| 8 | Cancelled long links (including targets already in viewport) and headings covered by fixed headers failed; padded sections, smooth, instant and reduced-motion travel were classified separately. | journey.test, browser-qa-cli.test |
| 9–12 | A broken second flow failed. Tab traversal rejected unreachable controls and handled Tab-only, roving horizontal/vertical, and >80-focusable pages. Opacity disclosure, `<picture>` swaps, DOM replacement, clock-only noise rejection, and reversible toggles were verified. | engine.test, browser-qa-cli.test, audit-browser.test, visual.test |
| 13 | Only the phone viewport reported the initial phone-only unnamed button in `core-qa.mjs`. | audit-browser.test |
| 14–15 | Hidden and JS-only `<main>` failed without JS. Opacity on a heading’s ancestor failed in both reduced-motion viewports while `[hidden]`, `aria-hidden="true"`, and `inert` modals were excluded. | audit-browser.test, browser-qa-cli.test |
| 16 | Two independent tablists selected their own panels and restored selection; zero/two selected tabs, unsafe link tabs, invalid selectors, and unrelated open dialogs were handled accurately. | audit-browser.test, browser-qa-cli.test |
| 17 | Preview redirects to another local route failed (while same-origin trailing-slash redirects in `look.mjs` were allowed); credentialed, external, and malformed preview inputs were rejected. | routes.test, journey.test, browser-qa-cli.test |
| 18 | Growing pages stopped with a bounded truncation warning. Stalled child and grandchild process groups were killed and reaped via `runWithTimeout`. | audit-browser.test, browser-qa-cli.test |
| 19–20 | Gate failures preserve per-gate status, reasons, and logs; unknown, duplicate, and missing-value options fail cleanly across CLIs. | fast.test, audit-static.test, browser-qa-cli.test |
| 21–24 | Missing secondary imports failed. A reachable module cycle shipped without unrelated tooling. Unrelated dynamic asset declarations failed (including non-`img` directories, suffix enforcement, and spaces). A shared script retained page-relative images across depths. | audit.test, audit-static.test, publish.test |
| 25–28 | Base paths selected nested assets over decoys (ignoring `<base target>` without `href`). Both homepage spellings worked. Protocol-relative CSS, `image-set()`, `srcset`, metadata, and JSON-LD changed origins without altering comments or prose. Malformed optional percent strings did not abort publication. | audit-static.test, publish.test |
| 29–32 | Downloads shipped without unused strings or template contents. Invalid manifest JSON/shapes and missing icons failed clearly. Inert/commented/template robots tags were ignored while live noindex blocked `--index`. Refreshed ZIPs matched all draft `dist` files atomically. | publish.test, audit-static.test |
| 33–34 | Spec-aware robots parsing in `check-robots.mjs` and `publish.mjs --index` distinguished unscoped/major-crawler noindex from `max-image-preview:none` and unrelated bots. Build smoke served `404.html` at a deep missing URL (local fallback simulation). | publish.test, routes.test, smoke |
| 35–37 | Transparent movement, clipped subtrees, autonomous spinners (including `required: false`), one-way reveals, and hidden/undeclared media failed. Reversible transitions, below-fold `overflow-x: hidden`, visible `[data-qa-renderer]`, and touch `[data-sc-pan]` behaved accurately. | audit.test, audit-browser.test, boards-scenes.test, journey.test |
| 38–40 | Fake, disabled, and duplicate primary actions failed while real links passed. Opening markers on multi-screen sequences and duplicate same-size spec panels failed; compact directions, single-view sequences, and later decisions passed. | audit-browser.test, boards-scenes.test, sequence.test |
| 41–43 | Failed QA manifests, missing/corrupt critique keys (absolute and relative), and spec-boards without `redlines.json` were rejected. Cached snapshots preserved consistent bytes on reverted CSS edits while persistent mid-capture mutations failed. Second-origin requests were blocked before network. | audit-browser.test, boards-scenes.test, continuity.test |
| 44–45 | Isolated `serve.py` blind roots served distinct root-relative stylesheets and nested routes. Dot/underscore files, workshop docs, and QA sidecars were excluded; revision hints (including in `.svg` and `.webmanifest`) aborted prepare; stale `key.json` was rejected. | audit-static.test, utilities-engine.test |
| 46–47 | Long URLs with a shared 48-character prefix kept distinct capture files. HTTP 500 responses were excluded from success and all-error runs exited 1. | audit-browser.test |
| 48–49 | Slash and comma transparency, malformed RGB, and negative alpha failed. Opaque equivalents (including alpha ≥ 1 clamped to opaque) passed. Out-of-range white on black capped at 21 and flagged `fgInGamut: false`. | audit.test, audit-static.test, source-contrast-lint.test, qa.test |
| 50–53 | Missing and body-only root tokens failed `--require-root` while `@layer`-wrapped `:root`/`html` passed. Conditional/inherited scopes stayed distinct, non-color scopes avoided duplicate failures, and cyclic custom properties with fallbacks failed as invalid. Human and JSON `--check` modes exited non-zero on failure. | audit-static.test, fast.test, source-contrast-lint.test, qa.test |
| 54–58 | Inline CSS comment stripping prevented comments from satisfying required rules or triggering `transition: all` while preserving quoted strings and unquoted `url()`. Form labels (`type=button`, `type=image`, explicit vs wrapping `<label>`), image dimensions, nested `@import` cascade order, symlink safety, dormant stylesheets, and `--fast --preview` zero-gate rejection were verified. | audit-static.test, source-contrast-lint.test, qa.test |
| 59 | Compressed transfers (including duplicate same-origin and cross-origin fetches) reported accurate encoded KiB, decoded bytes (> 1.5 MB), and third-party totals across desktop and phone in `core-qa.mjs`. | audit-browser.test |
| 60 | Missing LCP samples triggered bounded retries, valid retries recovered, retry exhaustion failed (and forced `phoneLcp` FAIL in `core-qa.mjs` even with partial samples), raw runs were preserved without mutating median, and invalid `--runs` values failed. | audit-browser.test, audit-static.test, browser-qa-cli.test |
| 61–63 | Hit-target boundaries (23, 24, 35, 36, 44 px), inline/hidden exemptions, `dist` warning suppression for `.md` docs, stacked/overlapping/offscreen fixed chrome union (120 px), and tall overlays were verified via `layout-check.mjs`, `studio-qa.mjs`, and `design-lint.mjs`. | audit-browser.test, audit-static.test |
| 64 | Heavy scrims and split layouts remained review items while measurable clipping and blocked controls failed. | visual.test |
| 65–68 | Negative drift reversed around zero. Programmatic dialogs hid `.mbar`; Escape, interior padding, and backdrop clicks behaved correctly. `data-split-hover` preserved nested element children and event listeners while wrapping direct text nodes. | engine.test |
| 69 | `look.mjs` captured `.card:nth-child(2)` at 640 × 480 in desktop mode without splitting selector colons into `:m`. | audit-browser.test, browser-qa-cli.test |
| 70–72 | `font.mjs` preserved weight ranges, distinct styles/stretches, deduplicated `--next` entries, and validated all weights/downloads before creating output directories. `icons.mjs` resolved `--dir`-relative fonts over corrupt `cwd` collisions, wrote valid `favicon.svg` and 180 × 180 `apple-touch-icon.png`, and preserved prior icons when a font failed to load. | fast.test, audit-static.test, utilities-engine.test, audit-browser.test |
| 73–75 | WebP preserved alpha, OG JPEG applied `--focus` and stayed opaque, and `triage-photos.py` skipped corrupt slots cleanly, avoided empty trailing sheets, and reported all saved sheets. | fast.test, audit-static.test, utilities-engine.test |
| 76–78 | EXIF orientation-6 rotated crops sampled the expected quadrant, duplicate basenames required disambiguation, malformed `--crop` exited cleanly via argparse, extra crops did not inflate merged palette rank, and invalid `prep-images.py` options left no partial output. | audit-static.test, fast.test, utilities-engine.test |
| 79 | Publisher uses one batched parser invocation per build; source and staged digests, rollback, and ownership checks pass. | publish.test, audit-static.test |
| 80–83 | Adaptive scroll settling handles `ScrollTimeline` animations without stalling, proof-page recovery prevents poisoned state, metadata page reuse and secondary viewport pooling run cleanly. | boards-scenes.test, sequence.test |
| 84–85 | Scene instrumentation aggregates summaries inside the browser; proof sheets match expected pixels with no label leakage. | boards-scenes.test, sequence.test |
| 86 | Twenty delayed routes ran with bounded concurrency (≤ 4 active), and stalled routes timed out without masking redirect loops or broken fragments. | routes.test |
| 87–88 | Provisional `--runs 1` LCP mode reported explicitly while release runs required full valid samples. Font fetches shared bytes per URL and cleaned up on failure. | audit-browser.test, fast.test, utilities-engine.test, smoke |
| 89–90 | Scroll-engine updates remained accurate after reversal and reduced motion; multi-crop palette runs retained identical values and paginated large batches. | engine.test, journey.test, audit-static.test |
| 91–92 | Browser-free tests run independently via `npm run test:fast`. Retention dry-run and `--apply` preserved latest, pinned, and unknown runs, rejected flag-like site args, and handled missing `.qa/`. | fast.test, utilities-engine.test, qa.test |
| 93–96 | Alternate directories, preconnect hints, CSS escapes and percent-encoded equivalents, real JSON-LD parsing and origin rewriting (including `\u002f` and `\/` escapes), unrelated hosts, and distinct `og:image:url` / `og:image:secure_url` assets were verified in `dist`. | publish.test, audit-static.test |

## Remediation summary (R1–R22)

- **R1–R4 (`source-contrast-lint.test.mjs`)**: Fixed `@import` cascade order, cycles, symlink containment, `<base>` selection, inline CSS comment stripping, `@layer` / conditional contrast scopes, cyclic custom properties with fallbacks, positional gamut/alpha checks, and accessible-name resolution in `design-lint.mjs`.
- **R5–R8 (`publish.test.mjs`)**: Hardened dynamic asset family filtering and suffix enforcement, AST/parser-based preview rewriting (CSS `@import`/`image-set`, `srcset`, real JSON-LD parsing and escaping, JS comment preservation), spec-aware `X-Robots-Tag`/meta robots parsing, `<template>` isolation, resource-vs-nav link resolution, and manifest structure validation.
- **R9–R13 (`boards-scenes.test.mjs`)**: Snapshot-cached board capture bytes with mid-capture mutation detection, strict critique/spec-board provenance validation, below-fold `overflow-x: hidden` sticky scene handling, declared renderer / touch pan review notes, `ScrollTimeline` early settling and proof-page error recovery, and compact directions/sequence focus validation.
- **R14–R18 (`browser-qa-cli.test.mjs`)**: Expanded keyboard traversal (Tab-only, non-wrapping horizontal/vertical roving tablists, >80 focusables), opacity/picture/re-render interaction proofs, strict multi-positional CLI option parsing, tablist/dialog error reporting, external iframe/POST blocking, HEAD→GET fallback, process-group reaping (`runWithTimeout`), `aria-hidden`/`inert` reduced-motion exemptions, and `lcp.mjs`/`look.mjs`/`anchor-motion.mjs` fixes.
- **R19–R21 (`utilities-engine.test.mjs`, `engine.test.mjs`)**: Atomic font validation before directory creation and `--next` deduplication, benchmark exclusion of dot/underscore/sidecar files and `.svg`/`.webmanifest` hint scanning, `palette.py` argparse validation and rank fairness, `triage-photos.py` corrupt-slot compaction, `retention.mjs` arg validation, and `data-split-hover` child/listener preservation.
- **R22 (`audit.test.mjs`, `audit-static.test.mjs`, `audit-browser.test.mjs`)**: Converted `audit.test.mjs` to 10 individual `node:test` P1 cases, migrated all remaining unique assertions from the legacy audit harnesses into real CLI/Chromium/module tests (including `icons.mjs` and `look.mjs`), wired all fast non-browser suites into `npm run test:fast`, and retired the standalone harness scripts.

## Historical resource observations

These local baseline observations (comparing revision `8c1449a` against the remediated pipeline) remain informational rather than hard release thresholds:

- A one-page publish took 0.162 s and a 101-page publish took 0.195 s with batched parser invocation.
- A 12-crop palette run peaked at 48,240 KiB RSS versus 61,828 KiB previously (960 × 640 source).
- On a 1,000-word page, class toggles dropped from 41,000 to 1,082 while ending with the same 433 lit words.
- With 1,000 scene descendants, browser-side aggregation reduced per-sample payloads from 23,039 bytes to 47 bytes.
- Set `ATELIER_CONSERVATIVE_SCROLL=1` to retain full dwell waits for slower delayed reveals.

## Running verification

Run from the repository root after [installing the dependencies](../README.md#install), with the Python environment active:

```bash
# Fast non-browser suite (no Chromium required)
npm run test:fast

# P1 regressions + migrated browser/CLI audit suite
node --test scripts/audit.test.mjs scripts/audit-browser.test.mjs

# Complete test suite
npm test

# End-to-end smoke check (source, draft build, and loopback preview)
npm run smoke
```

These fixtures do not certify deployed host fallback routing, external font provider behavior, or every dynamically generated runtime URL. Manual visual review remains necessary for custom scrollers and media.
