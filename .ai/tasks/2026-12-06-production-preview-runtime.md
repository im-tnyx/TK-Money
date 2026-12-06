# Production preview runtime recovery

| Field | Value |
| --- | --- |
| Status | In progress — focused EAS wiring and fail-closed context diagnostics implemented; CI, independent review and production acceptance pending |
| Objective | Restore verified dedicated Codespace live preview and Ready/Draft native OTA publication while retaining the existing trust boundaries |
| Implementation owner | ChatGPT, GitHub-connected Cloud session; one writer for this infrastructure slice |
| Coordinating owner | Repository owner |
| Approval evidence | Owner instructed reuse of Issue #7, approved root-cause audit and focused correction, then requested a durable .ai task before continuing |
| Branch / base SHA | `fix/production-preview-runtime` / `bf6bdbfb53e29df9561b32593c30483e78e1c75e` |
| Last implementation commit | `b304bba0199b1c55e54b986bbeb835b4f491e8f3` (focused wiring and diagnostics); read current PR HEAD including this documentation handoff before testing |
| PR | [Draft PR #24](https://github.com/im-tnyx/TK-Money/pull/24), target `main`; non-closing reference to Issue #7 |
| Tracking Issue / Project item | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) (canonical, open); no duplicate issue/card |
| Project status / metadata | Actual Project #3 fields unavailable; Issue #7 records P0, Foundation, Task, v0.1.0 |
| Project sync | PENDING_SYNC, 2026-12-06 UTC; intended Blocked until production blockers resolved; prior actual status cannot be verified; retain all other fields |

## Required context

Read [AGENTS.md](../../AGENTS.md), [.ai/current.md](../current.md), [task template](TEMPLATE.md), [Project guide](../../.github/PROJECTS.md), [review guide](../../.github/REVIEW_GUIDE.md), [current production runbook](../../docs/EXPO-PREVIEW.md), [original preview reliability brief](2026-12-05-codespaces-preview-reliability.md), [device follow-up](2026-11-29-expo-validation-follow-up.md), and [native acceptance](../../docs/NATIVE-PREVIEW-ACCEPTANCE.md). This slice has its own brief. The shared current pointer and Currency Settings brief are not edited by this parallel writer. Read this task directly when resuming.

## Verified baseline and failure evidence

- PR #23 merged at `bf6bdbfb53e29df9561b32593c30483e78e1c75e`; source branch retained. Main [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47614029785) passed 58 theme and 150 preview tests, TypeScript and both exports; [fixture CI](https://github.com/im-tnyx/TK-Money/actions/runs/47614029802) and [attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/47614029857) passed. Automatic main Expo Go Projects-card SDK publication succeeded, group `564711b8-3202-44e9-bf0b-ecf01704628d`. This is not native OTA or device acceptance.
- PR #22 remains open Draft, head `9b72bfd64f00fe9098e27269a79a40b12f2a8f31`, base `bf6bdbfb53e29df9561b32593c30483e78e1c75e`; [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47614366477) passed 79 theme and 166 preview tests; [genuine required guards](https://github.com/im-tnyx/TK-Money/actions/runs/47614363280) passed. Preserve Issue #21, its branch, implementation and PR state. No integration or merge authorized for PR #22 by this slice.

| Production run | Result |
| --- | --- |
| [Stop 47614528008](https://github.com/im-tnyx/TK-Money/actions/runs/47614528008) | PASS: already-stopped Shutdown verification; actual running stop not yet proven |
| [Cold Live 47614743007](https://github.com/im-tnyx/TK-Money/actions/runs/47614743007) | FAIL: ACTIVE_CONTROL_FAILED: ACTIVE_CODESPACE_CONTEXT_DENIED |
| [Warm Live 47616665623](https://github.com/im-tnyx/TK-Money/actions/runs/47616665623) | FAIL: same error |
| [Draft OTA 47615421621](https://github.com/im-tnyx/TK-Money/actions/runs/47615421621), [47617846166](https://github.com/im-tnyx/TK-Money/actions/runs/47617846166) | FAIL: empty EXPO_TOKEN at publisher entry |
| [Ready OTA 47615894043](https://github.com/im-tnyx/TK-Money/actions/runs/47615894043), [47617502692](https://github.com/im-tnyx/TK-Money/actions/runs/47617502692) | FAIL: empty EXPO_TOKEN at publisher entry |

### Finding A — confirmed EAS immediate failure

All four OTA publisher logs show an empty EXPO_TOKEN and immediate exit 1. The first shell guard in [eas-preview.yml](../../.github/workflows/eas-preview.yml) requires a nonempty token before any EAS command. Selection, tests, export, signature-verified tooling, immutable artifact download and revalidation passed. None of those four attempts reached the EAS update invocation; verify actual remote records before a new publication. The earlier main-card publisher received a nonempty masked token and published successfully using the same named Environment.

The owner's screenshots confirm existing EXPO_TOKEN and CODESPACES_TOKEN Environment secret entries, exact main-only deployment restrictions and the dedicated preview name/ID variables. No secret values were disclosed or inspected. No new credential is needed merely because the expression resolved empty. The reusable caller in [expo-pr-preview.yml](../../.github/workflows/expo-pr-preview.yml) has no named mapping; the called publication job declares the protected Environment. Secret resolution across that boundary is the leading hypothesis, not an independently proven platform cause. GitHub's [reuse documentation](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) distinguishes caller-passed secrets from job-level Environment secrets. The current [upstream GitHub documentation](https://github.com/github/docs/blob/main/content/actions/how-tos/reuse-automations/reuse-workflows.md) explicitly supports passing an environment-only secret by name and explains that an omitted mapping may resolve empty. The minimal correction is a single named EXPO_TOKEN mapping, a required called-workflow declaration, and an explicit nonempty final publisher guard. Keep the existing Environment-bound publisher, avoid inheritance and duplicate secrets. Older published documentation describes resolution differently; actual production evidence is still required. Do not assume required:true proves a nonempty token. Production acceptance must verify actual token availability without logging its value.

### Finding B — live context denial, exact predicate unproven

Both Live runs passed immutable source policy and dedicated API identity/start; trusted packed controller disarm failed before source sync, Metro startup or observer activation. [assertContext](../../.github/scripts/codespaces/active-preview-session.mjs) collapses platform, CODESPACES, CODESPACE_NAME, validated name/ID and real workspace checks into one denial. Owner direct terminal verified Linux, CODESPACES=true, expected name, canonical path, clean detached checkout at `cf045b2e5850355f83db267916b01d978b86d63c`; separate SSH probe timed out with no context result. Dedicated preview-only Codespace `studious-system-q7wgpqqg9rwp3rqp`, immutable ID `54599444`, API state Available at diagnosis. Existing fixture injects correct context and does not exercise real SSH. Non-interactive environment context is suspected; no proof of which predicate failed. Do not set identity variables from caller arguments merely to satisfy checks. Obtain bounded safe per-predicate diagnostics and confirm trustworthy context and provider-local authentication before changing the predicate or starting an observer.

## Scope and decisions

- First checkpoint: durable brief only. Next: minimal reviewable infrastructure correction, including fixed sanitized denial codes (platform, Codespaces context, name, ID, workspace), redacted missing-token diagnostic and narrowly verified secret resolution; test negative and valid cases. Preserve fail-closed behavior and preexisting recovery/locking. No premature success claim.
- Allowed paths: this brief; `.github/workflows/expo-pr-preview.yml`, `.github/workflows/eas-preview.yml`, `.github/scripts/codespaces/active-preview-session.mjs`, focused fixtures under `tests/preview/`, `docs/EXPO-PREVIEW.md`. Inspect other paths read-only; record and obtain approval for necessary material expansion.
- Existing environments `tk-money-eas-preview-trusted` and `tk-money-codespaces-trusted` retain exact main restrictions; no new/duplicate repo secret, PAT, secret inheritance, credential scope change, token logging, or feature-branch privileged dispatch. Preserve owner-only first-attempt dispatch, source tuple and regular-file allowlist, EAS routing and strict runtime/artifact/CLI verification, API-only no-wake stop, dedicated identity verification, editing Codespace exclusion, private generation/checkpoints and worker-only refresh. Do not touch `automatic-orbit-jjxwq55wqr5gcj7gj`.
- Out of scope: all product/finance/UI files, PR #22, existing merged PR #23 branch, shared task pointer, dependency/lockfiles, guard implementation/rulesets, merge, branch deletion or rewrite, credential or protection changes, production dispatch/build/publication. No additional tracking Issue. Separate approval required for protected merge and actual production operations. No restored privileged candidate workflow or dummy commits.

## Validation and review

- [x] Read repository instructions, canonical issue, remote refs, prior task and relevant trusted main sources.
- [x] Identify immediate EAS failure from four actual run logs; owner supplied configuration presence evidence.
- [ ] Confirm exact SSH predicate and select evidence-backed correction; verify secret resolution strategy.
- [ ] Add deterministic positive/negative regressions; assert no secret exposure outside intended final publisher, preserve existing Environment and authorization. Validate packed controller under Linux fixtures and real remote semantics separately.
- [ ] Verify changed paths, YAML/shell/JS syntax, Markdown links and diff whitespace; run full exact-head mobile and fixture CI and genuine App attribution/integrity checks. Workflow changes can legitimately trigger protected integrity denial; no bypass authorized here. Independent exact-head review: Deferred until candidate exists. Record actual findings, not fabricated review/CI.
- [ ] Separate owner-authorized protected merge; verify actual main SHA and post-merge CI. Do not mark Done on merge.
- [ ] Owner-dispatched production cold/warm live, exact source maps for both platforms, real selected push refresh and unrelated PR exclusion; running stop/repeated stop/interruption recovery/no-wake; fresh devcontainer and another eligible PR when available.
- [ ] Owner-dispatched Ready/Draft native OTA with actual correct routing/runtime evidence, native build and device installation separately. Android/iOS device acceptance and deferred settings/preference checks remain in Issue #7 and existing device brief.

## Handoff

Initial checkpoint written by the implementation owner on 2026-12-06. Remote main and Currency branch verified immediately before work; no local worktree, authenticated Codespace shell, Expo dashboard or Project #3 mutation capability through this connector. Owner retains device/service access and protected merge decisions. Re-read actual branch/PR/Issue #7, verify exact current SHA and check evidence before resuming. Append concise checkpoint after each meaningful commit, test/review or blocker; record commit/CI links, open findings, decisions, intended/observed Project fields and one next action. Preserve this brief until terminal acceptance or explicitly authorized disposition; archive via repository rules afterward.

Next action: inspect fresh exact-head CI and independently review Draft PR #24; reconcile its current HEAD before relying on results. Confirm the SSH predicate using a trustworthy read-only diagnostic when the owner can exercise the same non-interactive context. Do not dispatch failed production operations again until a reviewed correction is on trusted main or an independently authorized diagnostic is needed.

## Implementation checkpoint 2 (2026-12-06)

- Named EXPO_TOKEN mapping only; called workflow declares it required and preserves existing main-only Environment and final-step-only injection. Missing or unset token reports EAS_EXPO_TOKEN_MISSING before any EAS invocation. No new or duplicated credential, no secret inheritance. Production resolution remains unverified.
- Split the SSH context predicate into fixed platform, requested name, ID, Codespaces environment, missing/mismatched provider name and workspace denial codes. A realpath error is normalized to a fixed workspace denial. No identity check removed, fabricated context, or broader credential fallback. Exact production SSH failure still unknown; diagnostics are not a claim of live recovery.
- Extended the packed Linux controller fixture with missing/wrong environment, name and ID, excluded editing Codespace and aliased workspace denials before any state directory exists, then valid disarm. Added workflow structure and Bash entry-guard fixtures for missing, empty and synthetic nonempty token. Tests added, not yet run in repository CI. No local worktree or runner available in this GitHub-only session.
- Updated existing runbook. All changes are within this brief's allowlist. No app/dependency/guard/ruleset/current-pointer change, production dispatch or merge authorization. Issue #7 stays open; Project sync remains PENDING_SYNC. Independent review deferred until exact candidate is available.


## Draft handoff (2026-12-06)

[PR #24](https://github.com/im-tnyx/TK-Money/pull/24) opened Draft at implementation commit `b304bba0199b1c55e54b986bbeb835b4f491e8f3` against `bf6bdbfb53e29df9561b32593c30483e78e1c75e`. Remote regular-file tree comparison verified exactly seven allowed changed paths and 173 unchanged other blobs versus the documentation checkpoint. The source commit has two changed workflow files subject to the existing protected integrity gate. The named secret mapping and context diagnostics are implementation only; actual CI results, formal review, exact SSH predicate, production token resolution, service acceptance and owner merge authorization remain pending. This documentation-only follow-up records the PR and must be included in the final exact-head review. Issue #7 remains open; no additional issue or card. Project #3 actual status unavailable, PENDING_SYNC; intended Blocked. Main and PR #22 unchanged at verified refs. Local worktree and authenticated service shell unavailable.
