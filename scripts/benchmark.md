# Paired release review

Keep the prototypes, client material and voting records outside the skill. Freeze both skill versions, brief, resources, browser settings, model, reasoning level, image budget and time before generating. Have independent builders work without seeing the other examples. Save the settings and source revisions with the run. Use the same prompt on each side. Repeat hard cases from a clean start. Keep one-off quick pilots separate from any release claim.

Place a navigable offline copy of each prototype at `ROOT/old/CASE/site/index.html` for 1.3.2 and `ROOT/new/CASE/site/index.html` for this checkout. Keep working controls and the existing framework. Use public-safe test data and disable real contact, purchase and submission actions. Inspect the copies for version hints. Keep the table below as the minimal coverage.

| Case | What it tests |
|---|---|
| caydi | Financial advisory redesign from an unpromising existing site |
| service, service2 | Professional service with no images, repeated independently |
| software, software2 | Abstract product, repeated independently |
| framework | Existing framework marketing site with a working task |
| local | Photo-rich local business |
| event | Illustrated event |
| museum | Cultural institution or editorial experience |
| catalogue | Practical information or dense inventory |

```bash
node scripts/benchmark.mjs prepare "$ROOT" 1.3.2
# Run these in separate terminals for each CASE.
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$ROOT/blind/$CASE/A"
python3 -m http.server 4174 --bind 127.0.0.1 --directory "$ROOT/blind/$CASE/B"
node scripts/benchmark.mjs score "$ROOT" "$ROOT/blind/ballot.json"
```

Pass the actual frozen baseline as the final argument when comparing a different release. The first command shuffles A and B per case and copies the prototypes into a new directory. Serve each side as its own origin root. Give the reviewer A at http://127.0.0.1:4173/ and B at http://127.0.0.1:4174/. Restart both servers when changing CASE. Keep `key.json` private until votes are fixed. Enter A, B or tie separately for desktop opening, phone opening, second moment, motion, complete visit and final preference. Compare both openings at the same dimensions, then actually scroll, interact, reverse and reach the end. Write down what earned each choice. Collect votes from users independently of model review.

The scorer rejects incomplete ballots. A candidate needs at least two thirds of decisive second-moment comparisons and two thirds of decisive complete visits, with no net loss on either opening. An all-tie decisive category supplies no evidence. Inspect motion and final preference separately. The historical preferenceThreshold stays comparable across tests. Resolve reviewRequired before release, including a loss on either axis or no decisive votes for it. Passing this numerical threshold alone cannot certify suitability, accessibility, performance, packaging or the quality of the study. Resolve material regressions, repeat the affected comparisons on the actual candidate and run `npm test` and `npm run smoke` before release.
