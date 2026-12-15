# Verification of the 96 audit findings

Reviewed the [audit](../AUDIT.md) against the working tree on 15 December 2026. **All 96 findings have executable checks or measured local fixtures.** The 10 P1 cases are in [audit.test.mjs](../scripts/audit.test.mjs). The [original reproducer](reproduce.mjs) expects the old bugs.

The earlier complete suite passed 52 tests. The earlier smoke run covered source, packaged draft and local framework preview. This follow-up reused those results for unchanged paths and ran focused checks for the remaining cases. It did not repeat the whole pipeline. Each job ran at reduced priority on one logical CPU. The viewport pool itself uses two pages.

## Evidence by finding

Numbers in ranges are inclusive. The test names below refer to files in [scripts](../scripts). The additional checks are in this folder. [probes.mjs](probes.mjs) exercises selected source ranges from the local CLI scripts with fixture inputs. The gate checks use simulated gate outputs and LCP samples. The browser checks use Chromium and local HTTP servers.

| Finding | What was verified | Evidence |
|---|---|---|
| 1 | Form owner checks prevent external submitters from firing. A POST was blocked while a local toggle worked. | audit.test, engine.test |
| 2 | Neither a consent choice nor an unrelated offer was activated. The inspector recorded the obstruction. | captures, audit.test |
| 3–4 | Copy performed a clipboard write without opening a window. Separate submit, repeated clicks, denial and label restoration worked. | audit.test, engine.test |
| 5–7 | Query strings survived, hash variants shared a request, redirects reached their final responses, loops failed, and encoded, literal and missing fragments were distinguished. | routes.test, audit.test |
| 8 | A cancelled long link failed. Smooth, instant and reduced-motion travel were classified separately. | journey.test |
| 9–12 | A broken second flow failed. Tab traversal rejected an unreachable control. Arrow-key selection returned to the original tab. An unchanged value with a ticking clock failed. A reversible toggle passed. | engine.test, browser_checks, visual.test |
| 13 | Only the phone reported the initial unnamed button. | browser_checks |
| 14–15 | Hidden and script-only content failed without JS. Opacity on a heading’s ancestor failed in both reduced viewports. Inactive content was excluded. | browser_checks |
| 16 | Two independent tablists selected their own panels and restored selection. An unrelated open dialog did not satisfy the named opener. | browser_checks |
| 17 | A preview redirect to another local route failed. Credentialed and remote preview inputs were rejected. | routes.test, journey.test |
| 18 | A growing page stopped with a truncation warning. A stalled child was killed and reaped with a shortened test deadline. | browser_checks, gate_checks |
| 19–20 | Each of five isolated gate failures preserved its reason and logs. Misspelled, duplicated and missing-value options failed. | gate_checks, static_checks, fast.test |
| 21–24 | Missing secondary imports failed. A reachable module cycle shipped without unrelated tooling. Unrelated declarations failed under two asset directories. A shared script retained both page-relative images. | static_checks, audit.test |
| 25–28 | Base paths selected the nested image over a decoy. Both homepage spellings worked. Protocol-relative CSS, srcset and metadata changed origins without changing ordinary prose. A malformed optional percent string did not abort publication. | static_checks, publish.test |
| 29–32 | The download shipped without an unrelated PDF. Invalid manifest JSON and missing icons failed. Inert robots tags were ignored and live noindex blocked production. The refreshed ZIP matched all draft files. | publish.test, static_checks |
| 33–34 | A second 200 route with meta noindex blocked production. Draft headers with none passed. Build smoke served 404.html at a deep missing URL. This simulates the local fallback only. | routes.test, smoke |
| 35–37 | Transparent movement, an autonomous spinner, a one-way reveal and an incidental hidden video failed. A reversible visible scene passed. | audit.test, browser_checks, journey.test |
| 38–40 | Fake, disabled and duplicate primary actions failed. A real link passed. An opening marker and duplicate same-size spec panels failed. Later decisions passed. | browser_checks, captures, sequence.test |
| 41–43 | Failed QA and missing critique keys were rejected. Mutating a shared stylesheet during capture failed. A second origin received no image request. | browser_checks, captures, continuity.test |
| 44–45 | Two blind copies served distinct root-relative stylesheets and nested pages. The fixture excluded workshop files, rejected revision hints and preserved an existing key. | static_checks |
| 46–47 | Two long URLs with a shared prefix kept distinct files. A 500 response was excluded from success. An all-error run exited nonzero. | captures |
| 48–49 | Slash and comma transparency and malformed RGB failed. Opaque equivalents passed. Out-of-range white on black was capped at 21. | static_checks, audit.test, qa.test |
| 50–53 | Missing and body-only root tokens failed. Root, body and media overrides stayed distinct. Defined, fallback and cyclic variables were tested. Human and JSON check modes failed on low contrast. | static_checks, fast.test, qa.test |
| 54–58 | Comments could neither satisfy required CSS nor trigger forbidden transitions. Radio, checkbox, empty button names, label references, invalid dimensions, nested imports and dormant styles were exercised. Fast preview with zero gates failed. | static_checks, gate_checks, qa.test |
| 59 | Three compressed transfers, including a duplicate and a second origin, produced 77 KiB in each viewport. Decoded bytes exceeded 1.5 MB. The cross-origin byte count matched one response plus headers. | browser_checks |
| 60 | Missing LCP samples required a retry. Exhaustion failed. A valid retry gave the expected median. Invalid run counts failed and navigation status was reported. | gate_checks, static_checks |
| 61–63 | The 23, 24, 35, 36 and 44 px controls produced one blocking result and three chrome advisories. Inline and hidden exemptions worked. Build warnings excluded workshop documents. Stacked and overlapping bars occupied 120 px. A translated bar was excluded and a tall overlay counted separately. | browser_checks, static_checks |
| 64 | A heavy scrim and split layout remained review items while measurable clipping and blocked controls failed. | gate_checks, visual.test |
| 65–68 | Negative drift reversed around zero. Initially open and programmatic dialogs hid the bar. Escape, padding and backdrop clicks behaved correctly. Nested SVG and a live label retained their listeners. | performance, engine.test |
| 69 | A local two-card fixture captured the blue second card at 640 × 480 with the selector .card:nth-child(2). | Earlier local Chromium fixture |
| 70–72 | CSS and Next preserved weight ranges. Identical bytes retained separate styles and stretches. A site-relative font won over a corrupt working-directory file. A corrupt replacement left the old icon intact. | fast.test, gate_checks, earlier local Chromium font fixture |
| 73–75 | WebP kept transparency, JPEG was opaque, opposite focus points selected different colours and 81 valid images plus a corrupt input yielded two sheets and a structured error. | fast.test, static_checks |
| 76–78 | A four-colour EXIF fixture returned the expected rotated crop. Duplicate basenames required disambiguation. Multiple crops kept the distinct file count. Invalid options left no partial output. | static_checks, fast.test |
| 79 | Both 1 and 101 pages used one parser process. Source and staged digests matched, including CSS and SVG. Rollback and ownership tests passed. | resource_checks, publish.test |
| 80–83 | Static, sticky and delayed captures matched the baseline pixels and crop reports. Metadata page reuse yielded 12 distinct study views. Four secondary viewports produced identical findings twice. A 500-row fixture preserved interface details and warnings. | performance, captures, sequence.test |
| 84–85 | The browser reported short-lived changes with 10, 100 and 1,000 descendants. Long 2× proof sheets matched the previous pixels and retained no previous label. | performance |
| 86 | Twenty delayed routes ran with at most four requests active. A stalled route timed out without hiding the redirect loop or broken fragment. | routes.test |
| 87–88 | The provisional path used one context. Release required three valid samples. Each distinct mocked font URL was fetched once and a failed request left no partial font files. | gate_checks, fast.test, smoke |
| 89–90 | Word updates remained correct after reversal and reduced motion. Twelve crops retained the same per-crop palette values. A larger batch paginated. | performance, resource_checks, static_checks |
| 91–92 | Browser-free naming, ordering and option tests ran separately. Full rendering retained end-to-end coverage. Cleanup preview left all runs intact. Applying it removed eligible previous and failed runs while keeping latest, pinned and unknown folders. | fast.test, sequence.test, qa.test |
| 93–96 | Alternate directories, preconnect hints, CSS escapes and percent-encoded equivalents, parsed escaped JSON URLs, unrelated hosts and two distinct social images were checked in dist. | static_checks, publish.test |

## Resource measurements

These are local observations, not release thresholds. The comparison revision was 8c1449a. RSS for browser jobs sums sampled resident memory across the process tree and can count shared pages more than once.

- A one-page build took 0.162 s and a 101-page build took 0.195 s.
- The 12-crop palette process peaked at 48,240 KiB versus 61,828 KiB previously. The comparison used the same 960 × 640 source.
- On a 1,000-word page the old engine made 41,000 class toggles over 41 callback ticks. The updated engine made 1,082 toggles over 46 ticks. Both ended with 433 lit words.
- With 1,000 descendants the diagnostic scene sample was 23,039 bytes and the summary was 47 bytes. The two repeated viewport passes peaked at 1,215,736 KiB combined RSS. The long proof fixture peaked at 1,009,580 KiB.
- Earlier complete runs took 300.2 s for 47 tests and 287.7 s for 52 tests. Both passed. They used different test sets. The serial follow-up passed 16 browser-free tests in 8.85 s.

| Two-frame fixture | Original | Adaptive | Conservative |
|---|---:|---:|---:|
| Static | 2,280 ms | 2,319 ms | 1,535 ms |
| Sticky | 2,196 ms | 1,225 ms | 1,413 ms |
| 320 ms delayed reveal | 2,242 ms | 1,218 ms | 1,440 ms |

Timings include screenshot and proof generation. The static adaptive run was 39 ms slower. All three fixtures produced identical frames, crops and warnings. Set `ATELIER_CONSERVATIVE_SCROLL=1` to retain the full dwell for slower reveals.

## Repeating focused checks

Run one command at a time from the repository root. These Linux examples select one permitted logical CPU. The historical comparison scripts need the original Git revision. The Python checks need Pillow. Browser checks use Chromium.

```bash
cpu=$(python3 -c 'import os; print(max(os.sched_getaffinity(0)))')
nice -n 15 taskset -c "$cpu" python3 audit/static_checks.py
nice -n 15 taskset -c "$cpu" python3 audit/resource_checks.py
nice -n 15 taskset -c "$cpu" node audit/gate_checks.mjs
nice -n 15 taskset -c "$cpu" node audit/browser_checks.mjs
nice -n 15 taskset -c "$cpu" node audit/captures.mjs
nice -n 15 taskset -c "$cpu" node audit/performance.mjs
nice -n 15 taskset -c "$cpu" node --test --test-concurrency=1 scripts/{audit,engine,fast,impeccable,ledger,publish,qa,routes}.test.mjs
```

These fixtures do not certify deployed fallback routing, external font provider behavior, or every dynamically generated asset URL. Manual visual review remains necessary for custom scrollers and media.
