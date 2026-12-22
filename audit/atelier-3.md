# Atelier 3 design trials

19–20 December 2026 · Exploratory release candidate

Keep Atelier. Retain the best original opening for each commission until a challenger beats it on phone and desktop. The new workflow is a better way to explore and repair a design. The trials do not justify replacing every existing design or claiming award quality.

## What was compared

The starting point was Atelier 2.0.1 at `947f7b6`. Seven complete Astra Low builds covered a tailor with copy only, a print product with two sample tickets, a bakery with ten photographs, an existing advisory site, a working React hire flow, a 16-item catalogue and a listening archive. An event build and an extra service build were interrupted and excluded. Only three of the briefs have matched three-way votes.

Two shorter variants tried designing the consequential interaction first or making the artwork first. Both got useful individual wins. The original won two of three overall, and the two new bakery openings looked too alike. Keep these exploratory votes separate from the later tests. A first revision on the print brief subsequently beat the original for the phone and whole visit but lost for desktop, emotion and art.

The second round paired Atelier 2.0.1, [Taste Skill 2.6](https://github.com/Leonxlnx/taste-skill/tree/bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb/skills/taste-skill) and a frozen Atelier 3 RC2. Independent GPT-6.3 Astra Low builders had the same task, local resources, Chromium, offline constraints and 14-minute cap. Each skill kept its own instructions, tools and checks. No external research, image generation, publishing or live submissions. The original service run used a different service tier. The builds ran concurrently and faced variable CPU load.

Each brief got a fresh GPT-6.3 Astra High reviewer. The reviewer saw anonymous openings first, recorded the creative rankings, inspected motion and later screens, and exercised the sites on phone and desktop before seeing the brief. The reviewer could revise the recommendation after the reveal. Cost and provenance stayed hidden. Hero across both formats, feeling, artwork and originality came first, with interactions and the visit next. Time came last.

## Second round

| Brief | Overall, first to third | Desktop | Phone | Feeling | Art | Originality | Whole visit | Motion |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tailor | RC2, original, Taste | RC2 | RC2 | Original | RC2 | RC2 | RC2 | Original |
| Print | RC2, original, Taste | RC2 | Original | Original | RC2 | RC2 | RC2 | Original |
| Bakery | Original, RC2, Taste | Original | RC2 | Original | Taste | Original | RC2 | Original |

Each cell records the preferred version on that question. The complete-visit winner also won the second moment in each case. The print win was close. RC2 came last on phone for print, and last on desktop and artwork for the bakery. The original won immediate feeling and motion on **every** brief. No reviewer judged a complete site ready for an international award.

A separate reviewer saw three anonymous portfolios of the same nine builds. RC2 won both range and art direction. Taste came second for range, the original second for art direction. Across unrelated businesses the original kept returning to yellow, ruled mastheads and walking characters. Taste varied typography and mood but usually kept the same left pitch, button and right subject. RC2 still repeated cream backgrounds, large serif names and fine rules. The strongest exceptions made a real relationship legible, such as a stitch connecting the wordmark to the hem. A leader pointing to the missing millimetre in print worked on desktop and disappeared on phone.

### Effort

Medians across the same three briefs, including checks within the build. Measurements exclude the independent evaluation. Token counts are provider telemetry. Uncached input subtracts cached input from total input. Output includes reasoning. These are effort measures, not a price quote.

| Workflow | Seconds | Tool calls | Uncached input | Cached input | Output |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2.0.1 | 370.4 | 44 | 32,497 | 1,388,938 | 9,220 |
| Taste 2.6 | 148.1 | 12 | 17,954 | 289,627 | 4,469 |
| 3 RC2 | 273.9 | 24 | 22,152 | 637,178 | 6,630 |

RC2 used about 26% less elapsed time and 28% fewer output tokens at the median than 2.0.1. The tailor was slower than its original. Taste was fastest on all three. Variation in checks, service tier and machine load prevents attributing the differences to any one change.

## Follow-up experiments

**Plan the design before producing it.** For print, a Low designer explored six visual ideas and made three responsive, interactive studies. The work included a self-critique and repairs. A High critic saw the three studies anonymously, picked the flying swallow and identified a trim guide cutting through the title on a passing job. A fresh Low builder used the chosen working study and critique as the specification. A second High critic then reviewed the finished work against the original and RC2, without seeing the process.

| Phase | Seconds | Output |
| --- | ---: | ---: |
| Six propositions, three working studies and self-review | 304.7 | 9,001 |
| Independent critique | 194.5 | 3,892 |
| Production and checks | 184.1 | 4,231 |
| Total before external evaluation | 683.3 | 17,124 |

The intent was to settle almost every design choice in planning. The two planning phases actually used 73% of measured effort by time, including reusable implementation. This was about 2.5 times the elapsed time of the ordinary RC2 print build. The final reviewer ranked deep planning first, RC2 second and the original third. The deep version won phone, artwork, originality, second moment and whole visit. RC2 retained desktop and feeling. The original still won motion. The reviewer would shortlist the new art direction but wanted the wing detail to teach resolution in close-up. The winning study had placed last on originality within its own field of three. An unusual sketch and a strong final commission are different judgments.

**Use the art to explain a consequence.** A separate 124-second Low revision let visitors magnify the feather lines at two simulated resolutions, added individual undo and carried the verdict into the recap. The next blind critic tied the openings and preferred this revision. The full-sheet change outside the magnifier was now hard to see. Make a change legible at the scale where the visitor acts, even when a close-up is available.

**Keep the strongest existing direction and repair it.** For the bakery, a Low builder spent another 156.7 seconds and 4,118 output tokens on the original. The edit retained the shopfront, added illustrated loaf stamps to the receipt, gave the everyday loaf equal prominence and prevented silent substitutions across bake days. A fresh blind review ranked the edit ahead of the original and RC2. The two shopfronts were effectively tied for visual character. RC2 still had the strongest phone opening and won feeling in this review. A change of judge and comparison set can affect close calls. The edit benefited from the previous review and inherited work. Including the base build took 505.4 seconds, excluding judgment.

These are one-off follow-ups. Use the intensive approach for a flagship commission or a stalled concept. When an opening already works, try a tightly scoped repair first.

## Decisions for the skill

- Protect the most important relationship across both hero sizes and a later view. If the route is good but the opening is weaker, edit the stronger version in place. A better visit cannot cancel a first-impression loss.
- Compare genuinely separate working openings before polishing. A static rival can have different art, words, markup and behaviour. CSS alternatives are useful when the underlying subject stays the same. Inspect the geometry without names or colour while ideas are cheap to change. Check earlier work only when authorised.
- Use the strongest findings from Taste. Compare real photos at their destination sizes. Explain the decision where someone needs advice, such as why a higher-resolution source must be used at the same print size or how to tell if a skirt is lined. Avoid importing a house style. No upstream skill files were copied into Atelier.
- Keep visual approval separate from functional QA. A completed screenshot, a safe click and a clean audit cannot establish feeling or originality.

## Limits

These are single-model aesthetic judgments on fictional briefs, with single builds per method in the main round. The original artifacts are reused. The repetitions are correlated and give no evidence of real conversion, awards, cross-browser behaviour or production latency. The readout is exploratory. The [full release protocol](../scripts/benchmark.md) still requires the other paired cases, repeat trials and review of individual losses. Keep the candidate designation.

The RC3 tools added independent directory rivals, an earlier geometry sheet, an offline image comparison and a fix for results whose action disappears. Keep client files, private judgments, runtime evidence and cost records outside the installable skill.

## Second day of trials

### What went wrong in the process

The earlier public task transcripts, commands, working studies, QA logs and ballots tell different parts of the story. Some builders had implemented the site before they looked at the first pictures. In one print comparison the alternative merely swapped the columns. On the tailor's small screen the second pose turned the familiar legs upside down. Those images did test staging, but neither trial could change the subject. In other cases the maker cited reach of a button or ease of scanning hours when dropping a stronger picture. In deep planning a fold problem led to a smaller poster. A later handoff carried the functional repairs more clearly than the creative losses.

Several routine fixes were predictable. Every RC2 draft came back for missing skip navigation and a missing ground colour definition. Starting with the real colours, keyboard treatment and navigation left those decisions out of the creative vote. The board test also incentivised empty distance before a later element. Check in-place decisions with a marked action instead. Never add scroll space for a test.

Six independent print experiments still opened with near-identical promises about catching a mistake before printing. Different drawings, a blanket veto of predictable ideas and a request for more experimentation did not reliably change the structure. Use the actual language and consequences of the work as source material. A distinctive illustration needs a distinctive relationship to the rest of the picture.

### Separate craft from selection

Two independent Astra High critics each saw five archived pairs, with labels reversed and cases reordered for the second. They were shown only the three opening sizes. **Both chose the builder's rejected idea for further development in all five pairs.** Immediate favourites sometimes differed from the development vote. One reviewer thought two contests were uneven. These were five available pairs, selected from an exploratory lab, with related judges using the same model. This does not imply a general rejection rate or that every alternate was ready to ship.

Two discarded studies were finished with the existing interaction code and compared blindly against their respective sources and earlier winners. A real job status interrupting the print page won first impression, desktop, feeling, originality and overall. It came last on phone and artwork. On the bakery, the revived photograph beat the split opening it replaced but lost to the refined original and a new cover. This is a reason to challenge an early selection, never an instruction to choose the losing study by default.

### Controlled changes

Independent Astra Low builders used the same offline brief and time allowance for first passes. Each comparison below used a new anonymous Astra High review. The reviewer recorded the immediate pull, then separate judgments on each screen, emotion, artwork and originality before seeing the full visit. A separate ranking for each format gives detail about a single hero priority. Reviewers tested phone and desktop interactions before the brief was revealed. Reused entries and extra development are identified separately.

| Intervention | Observed strength | Important loss |
|---|---|---|
| A cover before the site | First on desktop for print and bakery, second overall in both five-way fields | Print finished last on phone. Most of the illustration was outside the short frame. |
| A still from the most charged moment | Best phone and art on bakery | Last overall for print. A detailed illustration could still sit in a generic frame. |
| Custom fabrication before UI | First on print artwork and originality, first on lighting at a distance and on desktop | Lost the overall vote to deep planning on print and to the original on lighting. |
| Veto the expected answer | A credible working print tool | Last across all five opening judgments. A list of prohibitions is not art direction. |
| Short phone composition first | First on desktop art direction and artwork for the bakery | Last overall in the print field. The short-phone framing improved the subject without dislodging the standard pitch. |

On the new lighting commission the only visual sources were two engineering sections. Original Atelier won phone, feeling, originality, motion and the whole visit. A single fitting moved to the side to admit a second, equal-scale fitting. Taste 2.6 came third overall again, but first for artwork and the second moment. Its room, tabletop and shadows conveyed scale and separated the finishes. Borrow the idea of a point of physical reference. Do not prescribe a room or panel as the layout. No top overall award was recommended in these fields.

### Checking the candidate

The shorter RC5 entry sends implementation to a second document once the visual idea exists. The new sound exhibition beat the original for both hero formats, feeling, artwork, originality and overall. The close spacing of a drawn curve produced the sense of a turning surface without pictures or animation. The original won the second moment and the full visit. In the new version visitors had to open several entries to see their listening prompts. Preserve the expressive shape and surface the prompts.

On the print product the short RC5 workflow came **fourth of four**, behind deep planning, the original and the experiment that opened inside a working ticket. That last experiment won the second moment but missed key visible details at the final handoff. On the catalogue the short RC5 workflow came **third of three**. The first-place revision preserved an existing catalogue and rebuilt the opening from the stock palette. Its phone composition changed the number and placement of shapes. The illustration could still imply the shop sold patterns it did not stock. The original won feeling and the full visit. RC5 won the second moment.

**Decision.** Keep deep planning for ambitious original launches, keep strong existing work for targeted changes, and use the short path for exploration and smaller commissions. The short workflow is not an across-the-board upgrade. Its three Low builds took a median of 411 seconds, 36 tool calls, 24,769 uncached input tokens and 8,028 output tokens, excluding review. Cases and concurrent load differ from the earlier round. These figures do not establish savings.

A final Low repair inherited the recovered print site and the strongest alternate drawing. It kept the desktop pixels exactly and changed only the two phone openings under review. A new High critic received only three anonymous sets of stills and chose the repair for combined hero, feeling and originality. The earlier illustration still won close artwork. The critic would shortlist the new phone, but missed that relationship on desktop. This was an opening-only judgment with inherited work, not a new whole-site win.

The blind fields measure frozen copies. Final editing added specific guidance about comparing the coloured field, keeping context around an object, testing the task as the opening, bringing back a promising loss and preserving one breakpoint while changing another. Those edits have different amounts of evidence. A reviewer's shortlist is a subjective recommendation. No public award submission, conversion test or real client review took place.

## RC6 release test

The candidate combined RC2’s rival working openings and flagship critiques with RC5’s attention to source material, short phones and targeted repairs. The new study tool shuffles real sites for comparison, separates opening frames from later views and keeps the selected reference available during production.

Twenty fresh Astra Low builds covered eight briefs and two repeat trials, with the same prompt and resources on each side of a pair. Ten separate Astra High reviewers saw shuffled stills and used the sites on phone and desktop. They locked the creative votes before using the sites and recorded a provisional judgment before reading the brief. The ordinary and flagship versions of the print tool had different scope, identically specified within each pair.

| Criterion | RC6 | RC5 | Tie |
| --- | ---: | ---: | ---: |
| Desktop opening | 5 | 5 | 0 |
| Phone opening | 5 | 5 | 0 |
| Feeling | 4 | 6 | 0 |
| Artwork | 5 | 5 | 0 |
| Originality | 4 | 6 | 0 |
| Second moment | 7 | 3 | 0 |
| Motion | 5 | 2 | 3 |
| Whole visit | 9 | 1 | 0 |
| Overall | 5 | 5 | 0 |

**Keep RC6 as a candidate.** The historical numerical threshold passed. Creative review remains open. Every candidate lost at least one opening criterion. Completing the visit helped the bakery and both tailor sites, yet all three lost overall. The strongest new result was the flagship print site, which won eight of nine votes against fresh RC5. It placed third of six in a separate field that included earlier multi-stage designs. The event and bakery were second of three and fourth of four in their wider fields. No paired reviewer recommended an overall international website award.

**Selection narrowed the range.** All ten RC6 builds left a production reference traceable to a working study across the three opening sizes. Nine final desktop layouts triggered the left-copy and separate right-art warning, up from seven on RC5. All nine had another study without that warning. This is a geometric clue. A separate blind portfolio review also narrowly preferred RC5 for range and found better visual continuity on RC6. A reviewer given only the original RC6 studies preferred a different starting point in five cases. One of those was a woven label on an alterations brief where all four paired builds chose walking trousers. The alternatives were judged as openings only.

Median build time was 345 seconds on RC6 and 314 seconds on RC5. Median tool calls rose from 25.5 to 30.5. Median uncached input rose from 25,094 to 28,852 tokens and median output from 8,207 to 8,885.5. Half of the RC6 builds finished sooner. These figures exclude judging. Concurrent browser jobs, a shared model family, fictional material and one judge per pair limit the conclusions. The test established no cost saving, human preference or conversion effect.
