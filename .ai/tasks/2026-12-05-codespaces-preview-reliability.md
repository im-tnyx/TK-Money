# Codespaces preview reliability and label-free manual selection

| Field | Value |
| --- | --- |
| Status | In progress; candidate not accepted |
| Objective | Reliably select and verify one owner-approved source PR in the dedicated Codespace, without a GitHub label |
| Implementation owner | ChatGPT, GitHub-connected Cloud session (handoff only after recorded) |
| Coordinating owner | Repository owner |
| Approval evidence | Owner requested a separate branch, removal of label requirement, iterative refinement and no merge before full testing |
| Branch / base SHA | `fix/codespaces-preview-reliability` / `d913fd0a07476af38700cc7f7dafe1dee9e8002e` |
| Last implementation commit | Label-free candidate, Git diagnostics, indexed maps and isolated branch-dispatch CI; verify live branch head and exact-head CI before review |
| PR / tracking | Draft PR #23; related open PR #22 and device follow-up #7 are separate and must remain intact |
| Project status / metadata | Project #3 not readable through current connection; no metadata inferred |
| Project sync | PENDING_SYNC: intended In Progress; canonical draft PR/item and status need reconciliation; preserve other fields |

## Required context

- [Repository instructions](../../AGENTS.md), [current task pointer](../current.md), [preview guide](../../docs/EXPO-PREVIEW.md), [device follow-up](2026-11-29-expo-validation-follow-up.md), [prior preview archive](../archive/2026/2026-11-29-preview-validation-and-recovery.md), [Project guide](../../.github/PROJECTS.md).
- Verified remote main and open Draft PR [#22](https://github.com/im-tnyx/TK-Money/pull/22), exact source SHA `9a79707ec31f304fa51c5eba0223fbc7d04a8c0a`. Keep its branch, labels, source and pending validation intact. No local working-tree or authenticated Codespace shell access in this connector session. Do not overwrite shared current-task pointer while Currency Settings has an active slice.

## Evidence and scope

- [Run 47530648284](https://github.com/im-tnyx/TK-Money/actions/runs/47530648284): authorization failed; label missing at repository level before owner created it.
- [Run 47531799475](https://github.com/im-tnyx/TK-Money/actions/runs/47531799475): stale record recovery and bundle import succeeded; generic Git failure. Owner reflog confirms checkout reached selected SHA at 14:41:52 UTC. Exact failed command and post-checkout hook hypothesis unconfirmed.
- [Run 47532514540](https://github.com/im-tnyx/TK-Money/actions/runs/47532514540): install, Git sync and Metro tunnel succeeded; both source probes failed with generic zero counts. Owner diagnostic returned undefined top-level sources/sourcesContent; indexed map or another response shape is suspected, not proven. Later port closed; owner confirmed boot ID changed, consistent with Codespace restart rather than a proven Metro crash.
- Phase 1: replace mandatory GitHub label and automatic PR trigger with explicit owner-only manual dispatch for all four modes. Preserve exact trusted main, first attempt, repository/owner identity, source-only immutable comparison, rechecks, shared live concurrency, environment and dedicated preview-only Codespace identity. Do not remove the Codespace display-name gate, EAS routing branch/channel `tk-preview`, or Git bundle ref.
- Phase 2: implemented fixed sanitized Git operation and source-probe stage diagnostics plus bounded flat/indexed map parsing; confirm the actual live map shape and behavior with strict bounded validation, exact per-module Git content and platform-specific affected evidence. Diagnose checkout without disabling hooks or ignoring Git failures. Preserve stale recovery, lock and listener/process ownership.
- Allowed writes: preview workflow, existing preview scripts, focused tests under tests/preview, owner-run candidate tester under scripts/codespaces, preview documentation and task briefs (dependency reference only in the old device follow-up). No app UI/finance, credentials, protection changes, dependency or native config changes, Tio-Money writes, EAS publication, shared Projects-card changes, branch deletion, merge or bypass.
- Design choice: automatic PR sync/wake is deliberately disabled rather than allowing unlabeled PRs to auto-select a shared preview. Re-dispatch with the new PR number or revision. A future automatic selected-PR mechanism requires an explicit owner decision and independent security review.

## Acceptance and validation

- Owner manual selection of unlabeled Draft and Ready source-only PRs; deny automatic events, wrong owner/ref/attempt/repo, fork/closed/stale or moved PR, unsafe paths, malformed/truncated compare and wrong Codespace ID/name/display/owner/repo. Both selected platforms and existing EAS state rules preserved.
- Test fresh boot/no process, stale record, same SHA manual refresh, same PR new commit, second PR selection, concurrent manual dispatch, dirty tree/foreign listener, failed checkout including partial checkout; exact SHA, no lost work, no unsafe process termination.
- Verify Android and iOS live maps with actual safe structural metadata, exact current app and affected source counts; negative fixtures for stale/deleted/duplicate/untracked/malformed maps, platform overrides and bounded responses. Phone smoke/Fast Refresh and stop/resume evidence separately record device/version/SHA.
- Run focused and full `preview:test`, syntax/YAML/shell checks, typecheck, test:theme, Expo SDK dependency check, Android/iOS exports, diff/link checks, and genuine required attribution checks on exact candidate head. Independent review required. Regression fixtures added for partial checkout after a failing hook, sanitized Git failure, flat/indexed maps, malformed/duplicate/untracked/stale sources and affected counts; execution and exact-head CI evidence pending. No test pass claimed.
- Trusted production dispatch is main-only, and tooling PRs are intentionally ineligible as privileged source. Before merge, use isolated credential-free fixtures/integration harness and owner-authorized dedicated test session for actual candidate probe/checkout behavior. Do not point a privileged workflow at feature code or weaken main restrictions to claim a pre-merge pass. Full live evidence is a blocker until verified; post-merge operational smoke remains separate. Owner explicitly requires candidate-branch testing before merging this same branch, including PR #22 as the live source target.

## Handoff

Keep this task active (not archived) through every refinement; record exact commit, check results, review findings and any owner-approved scope changes. Draft PR only. Separate explicit owner merge approval after complete applicable acceptance; no merge or issue closure now.

## Candidate acceptance path

- Owner requires testing the same infrastructure branch before any merge, using PR #22 as the initial live source target. `scripts/codespaces/test-preview-candidate.mjs` provides owner-local validation of the exact reviewed candidate in the dedicated Codespace with actual owner/repository/Codespace identity and immutable PR source checks. No feature-branch access to trusted Actions secrets or Environment is authorized. See [pre-merge preview acceptance](../../docs/EXPO-PREVIEW.md#pre-merge-preview-reliability-acceptance).
- The local helper and GitHub PR CI are distinct evidence. Both remain pending until executed. If local GH identity access is unavailable, record a blocker; do not bypass the gate or broaden token scopes automatically. Do not merge even if synthetic tests pass while live acceptance remains incomplete.

## Owner-reported acceptance on previous exact candidate (2026-12-05)

- Candidate `1ea26c56a8c6ea4b8f32ffccb4eff1a0a56bccb0`, source PR #22 `9a79707ec31f304fa51c5eba0223fbc7d04a8c0a`: [first live acceptance](https://github.com/im-tnyx/TK-Money/pull/23#issuecomment-7440874575) and [unlabeled same-SHA restart](https://github.com/im-tnyx/TK-Money/pull/23#issuecomment-7441048210). Android/iOS each verified 77 current modules and 25 affected with INDEXED maps; verified owned SIGTERM, tunnel restart and stale recovery. Main-only run [47539325213](https://github.com/im-tnyx/TK-Money/actions/runs/47539325213) still failed the old verifier; the candidate probe passed on that running Metro.
- Previous candidate [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47538727718) and [attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47538727719) passed. Protected workflow change intentionally fails integrity, as recorded in [guard run](https://github.com/im-tnyx/TK-Money/actions/runs/47538727916). Revalidate all changed areas on the new candidate.
- Owner explicitly declined additional branches/PRs. Do not generate dummy source changes. Use actual future eligible source revision/PR when available; live new-commit/cross-PR evidence remains pending.

## Isolated branch CI validation

- Owner requests CI testing before merge without another branch. Added a manual `candidate_validation` job on the existing repair branch only, using operation `codespaces_live`, the existing target PR #22 (or another independently eligible PR), and requested platform. Uses only scoped Actions read access, no protected Environment, no Codespaces or Expo tokens. Validates exact source tuple, runs regression suite, checks out source with no persisted credentials, revalidates, exercises real base-to-head Git switching and starts offline localhost Metro on a fresh GitHub-hosted runner. The same candidate map verifier checks exact source content. This job is not a tunnel, device test, production dispatch or cross-PR live acceptance.
- Manual run is pending. Current GitHub connector cannot dispatch new workflow runs. Owner must select existing branch and run `codespaces_live`; inspect job logs and exact tested SHAs. Physical device acceptance, independent review, original checkout failure diagnosis and Project sync remain pending; no merge or bypass.

### Optional actual pre-merge Actions live test (owner configuration required)

- Owner wants a manual CI rerun to stop the verified old Metro/tunnel and start the selected PR's replacement. Candidate helper already demonstrated this on unlabeled PR #22. No new branches or PRs; no merge until acceptance.
- Fixed missing candidate regression dependencies. The repair branch can optionally continue from successful isolated validation to the same serialized `codespaces_live` job, but only for an owner-approved exact candidate SHA through repository variable `TK_MONEY_CANDIDATE_LIVE_SHA`. It uses a distinct `tk-money-codespaces-candidate` Environment and `CANDIDATE_CODESPACES_TOKEN`; production `tk-money-codespaces-trusted` remains main-only. All immutable PR, dedicated Codespace identity, manual-refresh and revalidation gates remain. No Environment, credential or protection configuration has been modified; owner must explicitly set up the separate test Environment before real CI live access. Use a separate scoped short-lived credential, not the production secret. Restrict deployment to the exact existing repair branch; required independent deployment approval if supported. Remove opt-in variable and revoke test credential after acceptance. Review whether to remove temporary candidate live path before merge.
- Exact candidate CI, remote live dispatch, device checks and independent review remain unverified on this new head. Do not claim the prior candidate live test as validation of the changed workflow. The protected workflow integrity result must remain a failure; no bypass or merge authorized.

## Candidate CI startup correction (2026-12-05)

- [Run 47541210289](https://github.com/im-tnyx/TK-Money/actions/runs/47541210289) on `4ab3fda74c7b383aa167f94ee1d4e47bfef356aa`: unlabeled immutable selection, regression tests, exact source checkout/revalidation, detached Git switching and installation of 557 packages passed. Offline Metro startup failed before map requests. Both [mobile checks](https://github.com/im-tnyx/TK-Money/actions/runs/47541085730) and [attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47541085781) passed at that revision; protected integrity remained red.
- Found conflicting `--offline` and `--localhost` flags in candidate-only launch. Expo CLI's resolveHostType rejects multiple host options (https://github.com/expo/expo/blob/main/packages/@expo/cli/src/start/resolveOptions.ts). Use only `--localhost` with documented `EXPO_OFFLINE=1` (https://docs.expo.dev/more/expo-cli/#environment-variables). Previous job suppressed CLI stderr, so exact emitted startup exception was not observed. Added bounded diagnostic classification and focused regression for launch args, allowlisted child env and safe error categories.
- Retest by fresh manual dispatch on existing repair branch at the new exact head; no production changes, Environment creation, credentials, merge or bypass. Live CI remains separately opted in. Final candidate cleanup is required before merge.

## Isolated Metro integration and cleanup correction (2026-12-05)

- [Run 47541650601](https://github.com/im-tnyx/TK-Money/actions/runs/47541650601), candidate `8692472371e0816d3394f2bd21d196e443d6ae2a`, source PR #22 `9a79707ec31f304fa51c5eba0223fbc7d04a8c0a`: exact unlabeled PR selection, regression suite, Git switching, offline Metro and real Android/iOS maps passed (77 modules, 25 affected, INDEXED per platform). Job failed after verification in Node 24.22.3 rmSync with EACCES on the private /tmp HOME. The underlying filesystem permission cause has not been confirmed. Do not record the overall run as passed.
- Candidate-only correction creates the isolated HOME under the hosted runner's owned RUNNER_TEMP; uses scoped native removal after verified child exit, rejects unexpected paths/ownership/symlinks, fails on cleanup error, and emits overall PASS only after cleanup. Added regression for scoped deletion and preservation of external targets. No app, production starter, authorization, protection, credentials, main, or PR #22 changes.
- New exact-head CI and manual dispatch remain pending; optional actual Actions live Environment is not configured or verified. Preserve production restrictions and remove temporary candidate testing changes as appropriate before final review. Project #3 PENDING_SYNC; no merge or bypass authorized.

## Simplify disposable runner lifecycle (2026-12-05)

- [Run 47542566503](https://github.com/im-tnyx/TK-Money/actions/runs/47542566503) on `61e2c23baf3c1f9cd9e98d1972277ff659f3329a`: regression suite, exact Git switching, dependency install, Metro and Android/iOS source verification again passed (77 modules, 25 affected, INDEXED each); native recursive HOME removal/cleanup still failed. The exact second cleanup error was not emitted. The overall run remains failed. [Main run 47542882860](https://github.com/im-tnyx/TK-Money/actions/runs/47542882860) failed old authorization on unchanged main; it did not execute candidate code.
- Temporary HOME is now intentionally job-lifetime state on an owned, private directory in `RUNNER_TEMP` of the GitHub-hosted disposable VM. No credentials, caches, uploads or persistent runner access. Removed recursive removal rather than broadening permissions or masking a deletion exception. The runner lifecycle, not an application-level delete, owns filesystem reclamation (https://docs.github.com/en/actions/reference/workflows-and-actions/variables; https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax). The job still requires Metro child exit and local port release before success; it refuses self-hosted runners. Regression checks containment, privacy, uniqueness and shutdown gate. This change does not weaken actual Codespace process ownership/cleanup.
- Fresh manual dispatch on the exact new head is required; previous passes are functional stage evidence, not overall CI acceptance. Optional actual pre-merge live Environment still unverified and must be explicitly configured/reviewed; no production credential or protection changes. Remove temporary testing-only paths at final cleanup as appropriate. No new branch, merge or bypass. Project #3 PENDING_SYNC.
