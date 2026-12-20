# Paired release review

Keep the prototypes, client material and voting records outside the skill. Freeze both skill versions, brief, resources, browser settings, model, reasoning level, image budget and time before generating. Have independent builders work without seeing the other examples. Save the settings and source revisions with the run. Use the same prompt on each side. Repeat hard cases from a clean start. Keep one-off quick pilots separate from any release claim.

Place a navigable offline copy of each prototype at `ROOT/old/CASE/site/index.html` for the frozen baseline and `ROOT/new/CASE/site/index.html` for this checkout. Keep working controls and the existing framework. Use public-safe test data and disable real contact, purchase and submission actions. Inspect the copies for version hints. Keep the table below as the minimal coverage.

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
# Set ROOT to an absolute path outside the checkout.
# Set BASELINE to the actual version or commit used to build old/.
node scripts/benchmark.mjs prepare "${ROOT:?set ROOT}" "${BASELINE:?set BASELINE}"
CASE=caydi
# Run these in separate terminals for each CASE.
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$ROOT/blind/$CASE/A"
python3 -m http.server 4174 --bind 127.0.0.1 --directory "$ROOT/blind/$CASE/B"
node scripts/benchmark.mjs score "$ROOT" "$ROOT/blind/ballot.json"
```

Run from the candidate checkout. The command reads the candidate version from package.json. Omitting the baseline argument uses the historical 2.0.1 default. Use a fresh root for each round. The [pilot workflow](../CONTRIBUTING.md) has a different ballot format. The first command shuffles A and B per case and copies the prototypes into a new directory. Set ROOT and CASE in both server shells. Serve each side as its own origin root. Preparation rejects symbolic links and skips private directories and unsupported extensions. Check the resulting routes and assets before reviewing. Give the reviewer A at http://127.0.0.1:4173/ and B at http://127.0.0.1:4174/. Restart both servers when changing CASE. Keep `key.json` private until votes are fixed. Collect votes from users independently of model review.

Enter A, B or tie for each judgment. Keep the builder, system, costs and brief hidden.

1. Compare only the openings at matching sizes. Lock `phone` and `desktop` for the hero, then `feeling`, `artwork` and `originality`. All four creative qualities matter equally. Record what you remember and what you would refuse to lose. A tie means the two are comparable. Missing evidence is incomplete.
2. Visit both sites on both screens. Scroll, act, interrupt, correct a choice and reach the end. Vote on `second`, `motion`, `visit` and `final`. See [the blind guide](../references/blind-jury-rubric.md) before revealing the brief. Keep the initial votes even if suitability changes the recommendation.
3. Reveal the key. Inspect `firstLookLosses` per case. A loss on either hero format or any of the other creative qualities requires review, even when other clients win. Keep the stronger treatment through any repair. Consider speed only after the creative and functional decisions.

The scorer rejects incomplete new ballots. Legacy six-axis votes still produce the historical comparison with `firstLookComplete: false` and require review. The historical `preferenceThreshold` requires at least two thirds of decisive second-moment and whole-visit votes separately, with no net loss on either opening. All ties supply no decisive evidence. Resolve `reviewRequired` before release, including net losses, individual creative losses and missing decisive motion or final votes. A numerical threshold cannot certify suitability, accessibility, performance, packaging or the quality of a study. Resolve material regressions, repeat affected comparisons on the actual candidate and run `npm test` and `npm run smoke` before release.

## Check the range and the cost

After freezing individual votes, compare anonymous groups of unrelated sites. Show the opening, decision and end. Mask copy and colour using [the structure comparison](../references/tooling-contract.md#recognise-a-repeated-composition). A repeated way of telling the story can survive an entirely new palette. Have the critic name which real details make each commission different, where the design could be swapped and whether the same formula appears with new decoration.

Track elapsed build time, calls, cached and uncached input, output and any asset-generation spend separately from judging and reruns. Keep draft and release checks distinct. Report paired outcomes and outliers. Note service tiers, competing browser jobs and failures. Avoid inferring price from a single token total.
