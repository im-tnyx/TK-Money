# Tanik Mobile QA Build

Status: QA1b admission-only candidate. This workflow does not yet create an APK. See the [task roadmap](../.ai/tasks/2026-12-09-mobile-qa-build.md). This is not an EAS build or production release.

## Manual workflow

Once separately reviewed and delivered to the default branch, open Actions > Tanik Mobile QA Build > Run workflow. Use the workflow from main. Only a fresh dispatch by the repository owner is admitted; reruns, other actors and non-main workflow refs are rejected by the reviewed workflow. Dispatch again when the selected source moves.

| Input | Main build | PR build |
| --- | --- | --- |
| platform | android | android |
| source | main | pr |
| pr_number | empty | open owner PR number, for example 31 |
| expected_sha | empty or exact current main SHA | exact full lowercase 40-character PR head SHA |

Main selection resolves the immutable dispatch commit, verifies it is still current main, and rejects conflicting inputs. PR selection checks numeric PR identity, owner account ID, both repository IDs and names, open state, base branch main, exact expected head and base SHA, and merge-base equality with current main. The PR must be ahead of and not behind main. The selector checks the PR and main again after the comparison. Explicitly admitted owner drafts are permitted for synthetic QA; this is not independent review or production approval. Forks and arbitrary refs are not admitted. If any check fails, reconcile or dispatch again.

## Trust boundaries

- The workflow runs admission logic from the trusted main dispatch SHA, not from the selected PR. Actions are pinned, checkout does not retain credentials, and only contents/pull-requests read permissions are granted. The ephemeral GitHub token is scoped to the metadata step; no EAS token, protected Environment, release credentials, build secrets or artifact publishing are involved in QA1b.
- The runner receives user inputs via environment variables, not shell interpolation. The selector validates before constructing API paths, uses fixed repository and GitHub host, bounded read-only metadata requests, validates response fields and writes only validated numeric/SHA/enum outputs. No selected source is checked out or executed.
- The checks in a reviewed workflow are not an authorization boundary against a separately modified workflow run on another ref. Repository permissions and secret/environment protections must remain enforced independently. The QA build lane must never have privileged secrets or write tokens.
- QA1c must revalidate live admission and exact checked-out SHA immediately before executing any selected source, use separate disposable workspace, no persisted credentials or untrusted shared cache; any later PR code runs without privileged credentials. Admission success is neither compile success nor proof of device acceptance.
- Expo Go, its Projects card, existing EAS build/OTA and Codespaces Live are unchanged. Future QA identity/signing and encrypted financial storage remain separately gated; use synthetic data only, never release credentials or real financial records.

## Verification

The focused source-admission tests are in [tests/preview/mobile-qa-source.test.mjs](../tests/preview/mobile-qa-source.test.mjs), included by the existing preview test glob without changing existing CI. Run:

```bash
node --test tests/preview/mobile-qa-source.test.mjs
```

The protected-workflow integrity check will intentionally report failure when this new workflow is in a PR. Follow the existing [attribution guard policy](commit-attribution-guard.md); no bypass is performed here. Independent exact-head review, owner authorization, and the existing policy must precede delivery. No workflow dispatch or device acceptance is implied by this candidate.
