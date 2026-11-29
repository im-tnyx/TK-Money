# Keep the Expo Go Projects card aligned with main

| Field | Value |
| --- | --- |
| Status | Merged in PR #4. Device acceptance is tracked separately. |
| Objective | Automatically publish verified Android/iPhone SDK previews after successful main validation, keeping the Projects card on current main source |
| Implementation owner | Codex |
| Approval evidence | Owner requested automatic EAS Projects-card refresh after a work branch merges into main, while branch testing continues independently |
| Branch / base SHA | `feat/codespaces-expo-preview` / `19886587d7d275d7ebfa433ff68fe30856e0fb31` |
| PR | [PR #4](https://github.com/im-tnyx/TK-Money/pull/4) |

## Required context

- [Repository instructions](../../../AGENTS.md), [iPhone card repair](2026-11-29-iphone-project-card-reopen.md), [preview guide](../../../docs/EXPO-PREVIEW.md).
- Owner confirmed the repaired iPhone Projects card is now working. Native APK/IPA acceptance remains separate; the earlier Android launch inference was withdrawn.

## Scope and decisions

- Extend existing `mobile.yml`, retaining the four manual preview operations. On exact repository `push` to `main`, successful validation prepares both SDK-runtime platform bundles without Expo credentials and uploads a SHA-named same-run artifact. PR events perform validation only.
- A main-only publication job uses existing Environment `tk-money-eas-preview-trusted`. Install locked app/CLI dependencies without scripts or Expo token, download this run's artifact, and expose `EXPO_TOKEN` only to the final publisher. Do not start Codespaces, native builds, stores, or branch-preview publication on PR pushes.
- Reserve the SDK Projects card for clean current-main source. Manual publication also requires local HEAD to equal current remote main; PR testing uses the existing label-gated live flow. Offline dry checks remain usable on a feature checkout.
- Validate GitHub push identity/ref/SHA, repository origin and clean checkout; recheck remote main before/after publication. Skip obsolete main jobs before installation. Serialize main publishers without canceling active writes; already-current SDK updates skip duplicate publication. Post-check latest selected updates' exact main commit, clean-tree flag and SDK runtime.
- Prepared artifacts bind source commit, SDK and project identity; verify both platform bundles and containment before `--skip-bundler` publication. Emit safe main SHA, branch, runtime, update/group IDs in the Action summary.
- This is the owner-authorized exception to the earlier manual-only SDK publication rule. Native build/OTA modes and live label gates retain their behavior. No automatic PR SDK publication, keepalive, merge or protection change is authorized.
- "Aligned" means the latest successfully published main revision, visible after Expo Go refresh/reopen. A newer main push during publication is detected, and its separate run must complete. New native/Draft branch creation can still change Expo Go's first-branch order; explicit publication from current main repairs that condition. Do not claim instantaneous/permanent client ordering or bypass failed checks.
- Allowed writes: mobile workflow, Expo Go publisher/source/artifact helpers, focused tests, guide and current/task records. No UI/native inputs/dependency locks/secret values/protection or merge changes.

## Validation and review

- Test current-main admission, PR/fork/ref/dirty/stale refusal, stale-before/during-write races, idempotent current publication, artifact SHA/SDK binding, prebundled publication, summary validation and workflow token/event boundaries.
- Run full preview tests, TypeScript, Actionlint, SDK artifact preparation/verification, documentation links and whitespace checks. Record exact tested/published tree/SHA and remote CI in PR #4.
- Self-review only; independent review unavailable. Actual trusted-environment automatic publication requires authorized setup merge and a main push; no live publication/merge is performed in this change.
- Linux Node 24.22.3/npm 11.19.1: all 107 preview tests pass, including source admission, stale races, clean main update metadata, duplicate skipping, artifact binding and workflow secret boundaries. TypeScript, Actionlint 1.7.7 on all three preview workflows (ShellCheck/Pyflakes disabled), 11 relative documentation links and whitespace checks pass. Actual SDK export/artifact checks and final published SHA/tree are recorded in PR #4.

## Implementation handoff before merge

Codex retains ownership. Publish tested changes to existing PR #4. After separate owner-authorized merge, verify the main workflow summary and card update IDs against the merged main SHA, then reopen Tanik from Projects on Android/iPhone.

### PR #4 pre-merge security follow-up

Codex owns the owner-requested P1/P2 changes. All three EAS operations must reject protected tree differences against the selected current base and require regular files. Repository tests run on a dedicated runner. OTA preparation checks out the selected head again after tests pass, and publication consumes that preparation job's immutable artifact ID. Regression fixtures cover stale app configuration and the workflow's runner and artifact boundaries.

## Verified delivery

Owner-approved PR #4 head `974b759` was squash-merged into main as `bf83ecf55fde0a587d4a1e7a6895db08d4203d2b`. The [merged change](https://github.com/im-tnyx/TK-Money/pull/4/files) includes the preview workflows, tooling, project configuration, tests and guides. [Main validation and publication](https://github.com/im-tnyx/TK-Money/actions/runs/46303239359), [fixture tests](https://github.com/im-tnyx/TK-Money/actions/runs/46303239344) and [attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/46303239356) passed. The SDK 58 publisher verified Android update `01a228de-9d0d-7363-9ea2-f015b04b6a45` and iOS update `01a228de-9d0d-7dd8-8429-3ad8b3dd8338`. Record post-merge phone results in the [device follow-up](../../tasks/2026-11-29-expo-validation-follow-up.md).
