# Developing Atelier

The repository contains the website skill, its tools, tests, reusable fixtures and short evaluation reports. The separate `$atelier-iterate` coordinator is optional. Its own Git history and the private experiment archive stay outside this checkout.

## Pick the right baseline

- `main` tracks stable releases. Check the package version in the checkout you actually use.
- `dev` holds accepted changes and is the starting point for the next experiment.
- `experiment/<batch>` isolates one hypothesis or maintenance change.
- `release/<version>` freezes a candidate. Annotated tags such as `v3.0.0-rc.6` identify exact snapshots. A candidate tag does not imply release approval. Local refs may not be available on the public remote.

Check `git status -sb` and `git worktree list` first. Use a clean checkout with the required refs. Leave unrelated work in place. For a maintenance change, validate the affected commands, links or tests directly. Visual experiments need a paired comparison.

## Run a paired pilot

1. Choose one recurring failure and a contrasting holdout. Record the hypothesis, acceptance criteria and budget. Freeze the clean dev revision and note its SHA. Start `git switch -c experiment/<batch> dev` with a fresh batch name.
2. Change the general workflow or implementation. Add regression coverage where appropriate. Run focused tests, inspect the staged diff, commit the candidate and freeze that exact revision. Record the dependency lockfile, browser, model, effort and asset budget.
3. Build both versions with identical briefs, resources and limits. Keep private materials, snapshots, generated sites and raw evidence outside Git. On Debian the coordinator uses `~/atelier-lab/iterations/<batch>/`. Existing dated directories are historical trials.
4. Run [draft QA and paired studies](references/tooling-contract.md#compare-working-studies). Give the independent reviewer only the blind packet. Lock the opening verdict before showing later views. Test real interactions and record losses individually. Label self-review and incomplete evidence.
5. On acceptance, commit a short sanitized report in `audit/` with both revisions, method, results, regressions, cost and limitations. Only the report should differ from the tested candidate. If dev still matches the original base, switch to dev and use `git merge --ff-only experiment/<batch>`. If dev advanced, retest against the new incumbent. Keep rejected work off dev.

## Release checklist

Create a release branch from dev. Match the package and lockfile versions and verify the installed skill metadata. Record the exact revision under test and create an annotated candidate tag for that commit. Follow the [installation steps](README.md#install) in that checkout, then run `npm test` and `npm run smoke`. Run the full [paired release review](scripts/benchmark.md) on the candidate. A pilot score cannot substitute for the release ballot. Resolve creative losses, accessibility problems, functional regressions and missing evidence before promotion.

For an approved final version, verify the final tree, fast-forward main only from the validated revision and create a fresh annotated version tag. Keep dev current. Never move an existing release tag. Publishing and pushing are separate decisions.
