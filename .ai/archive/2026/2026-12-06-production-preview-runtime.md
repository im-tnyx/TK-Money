# Production preview runtime recovery

## Verified delivery archive checkpoint (2026-12-10 IST)

**Delivery: MERGED / CI PASS. Production acceptance: BLOCKED / OPEN.** This is the completed implementation slice, not closure of the canonical runtime task. The repository owner requested this delivery archive in Draft [PR #36](https://github.com/im-tnyx/TK-Money/pull/36).

| Receipt | Verified value |
| --- | --- |
| Delivery PR | [#24](https://github.com/im-tnyx/TK-Money/pull/24) |
| Source head | `8b65ecc81387f4d445a1839395ce29eefb4d2776` |
| Main squash SHA | [`c6dd6acdab791fae2cab802017e395bf4a55fd74`](https://github.com/im-tnyx/TK-Money/commit/c6dd6acdab791fae2cab802017e395bf4a55fd74) |
| Merge time (UTC) | 2026-12-06T08:16:40Z |
| Changed paths | [7](https://github.com/im-tnyx/TK-Money/pull/24/files) |
| Post-merge mobile CI | [47627039243](https://github.com/im-tnyx/TK-Money/actions/runs/47627039243) PASS |
| Post-merge fixtures | [47627039345](https://github.com/im-tnyx/TK-Money/actions/runs/47627039345) PASS |
| Post-merge attribution audit | [47627039333](https://github.com/im-tnyx/TK-Money/actions/runs/47627039333) PASS |
| Canonical ongoing runtime tracker | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), open; [PR #26](https://github.com/im-tnyx/TK-Money/pull/26), separate blocked implementation |
| Project #3 sync | PENDING_SYNC for fresh direct board read; preserve last recorded Blocked and all other fields; no card mutation or duplicate |
| Local sync | PENDING_SYNC; connector-only, no local checkout or private Codespace terminal |

Named reusable-workflow secret mapping and bounded SSH context error diagnostics were delivered, not a complete Live recovery. [Draft OTA run 47627700875](https://github.com/im-tnyx/TK-Money/actions/runs/47627700875) later succeeded, with owner-reported mobile receipt recorded in PR #25 history. Do not infer all Ready/Draft/native OTA cases passed. [Live run 47628092848](https://github.com/im-tnyx/TK-Money/actions/runs/47628092848) still failed at ACTIVE_CODESPACE_NAME_MISSING before source sync or Metro activation. Historical pre-merge integrity failure remains a failure; PR #24 post-merge record notes no independently found exact exception/authorization event or formal independent approval. Do not infer either from merge. The remaining SSH, isolation and device gates are tracked by Issue #7 / PR #26.

Retain open production and device acceptance in the [Expo/Codespaces validation follow-up](../../tasks/2026-11-29-expo-validation-follow-up.md), with the active PR #26 brief at [inspected HEAD 3c275f1](https://github.com/im-tnyx/TK-Money/blob/3c275f10e82850e1ffd33cca7ba6e2dfaf45f614/.ai/tasks/2026-12-06-codespaces-ssh-login-context.md). No new implementation, provider operation, Environment/credential change, protection change, merge, issue closure or Project write is authorized by this relocation. Review the actual latest PR #26 and Issue #7 before resuming that work. Historical original task at [pre-archive main](https://github.com/im-tnyx/TK-Money/blob/6c855788e280bc59ebf131509cd1788fc3393d8c/.ai/tasks/2026-12-06-production-preview-runtime.md).

## Historical task brief and implementation checkpoints

**Preserved history.** The original status table, pending CI/review statements, old branch refs, approval limits, commands and handoffs below describe their then-current checkpoints, not instructions to reopen or repeat the merged delivery. The verified archive checkpoint and active follow-up above supersede stale delivery status; all unverified acceptance and residual risks remain open unless separately evidenced. Relative documentation links have been rebased for the new directory.

| Field | Value |
| --- | --- |
| Status | Blocked for merge/production acceptance — owner-supplied separate technical review reconciled; P3 test hardening implemented, fresh CI/re-review and service evidence pending |
| Objective | Restore verified dedicated Codespace live preview and Ready/Draft native OTA publication while retaining the existing trust boundaries |
| Implementation owner | ChatGPT, GitHub-connected Cloud session; one writer for this infrastructure slice |
| Coordinating owner | Repository owner |
| Approval evidence | Owner instructed reuse of Issue #7, approved root-cause audit and focused correction, then requested a durable .ai task before continuing |
| Branch / base SHA | `fix/production-preview-runtime` / `bf6bdbfb53e29df9561b32593c30483e78e1c75e` |
| Last implementation commit | Wiring/diagnostics `b304bba0199b1c55e54b986bbeb835b4f491e8f3`; this checkpoint adds P3 regression hardening, read exact current PR HEAD before relying on CI |
| PR | [Draft PR #24](https://github.com/im-tnyx/TK-Money/pull/24), target `main`; non-closing reference to Issue #7 |
| Tracking Issue / Project item | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) (canonical, open); no duplicate issue/card |
| Project status / metadata | Issue #7 records board Status Blocked, canonical item present once; P0, Foundation, Task, v0.1.0. Direct board access unavailable in this connector |
| Project sync | VERIFIED as recorded by owner-side board reconciliation in Issue #7 (2026-12-06); retain Blocked. No direct Project field read/write in this session; recheck if state changes |

## Required context

Read [AGENTS.md](../../../AGENTS.md), [.ai/current.md](../../current.md), [task template](../../tasks/TEMPLATE.md), [Project guide](../../../.github/PROJECTS.md), [review guide](../../../.github/REVIEW_GUIDE.md), [current production runbook](../../../docs/EXPO-PREVIEW.md), [original preview reliability brief](2026-12-05-codespaces-preview-reliability.md), [device follow-up](../../tasks/2026-11-29-expo-validation-follow-up.md), and [native acceptance](../../../docs/NATIVE-PREVIEW-ACCEPTANCE.md). This slice has its own brief. The shared current pointer and Currency Settings brief are not edited by this parallel writer. Read this task directly when resuming.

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

All four OTA publisher logs show an empty EXPO_TOKEN and immediate exit 1. The first shell guard in [eas-preview.yml](../../../.github/workflows/eas-preview.yml) requires a nonempty token before any EAS command. Selection, tests, export, signature-verified tooling, immutable artifact download and revalidation passed. None of those four attempts reached the EAS update invocation; verify actual remote records before a new publication. The earlier main-card publisher received a nonempty masked token and published successfully using the same named Environment.

The owner's screenshots confirm existing EXPO_TOKEN and CODESPACES_TOKEN Environment secret entries, exact main-only deployment restrictions and the dedicated preview name/ID variables. No secret values were disclosed or inspected. No new credential is needed merely because the expression resolved empty. The reusable caller in [expo-pr-preview.yml](../../../.github/workflows/expo-pr-preview.yml) has no named mapping; the called publication job declares the protected Environment. Secret resolution across that boundary is the leading hypothesis, not an independently proven platform cause. GitHub's [reuse documentation](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) distinguishes caller-passed secrets from job-level Environment secrets. The current [upstream GitHub documentation](https://github.com/github/docs/blob/main/content/actions/how-tos/reuse-automations/reuse-workflows.md) explicitly supports passing an environment-only secret by name and explains that an omitted mapping may resolve empty. The minimal correction is a single named EXPO_TOKEN mapping, a required called-workflow declaration, and an explicit nonempty final publisher guard. Keep the existing Environment-bound publisher, avoid inheritance and duplicate secrets. Older published documentation describes resolution differently; actual production evidence is still required. Do not assume required:true proves a nonempty token. Production acceptance must verify actual token availability without logging its value.

### Finding B — live context denial, exact predicate unproven

Both Live runs passed immutable source policy and dedicated API identity/start; trusted packed controller disarm failed before source sync, Metro startup or observer activation. [assertContext](../../../.github/scripts/codespaces/active-preview-session.mjs) collapses platform, CODESPACES, CODESPACE_NAME, validated name/ID and real workspace checks into one denial. Owner direct terminal verified Linux, CODESPACES=true, expected name, canonical path, clean detached checkout at `cf045b2e5850355f83db267916b01d978b86d63c`; separate SSH probe timed out with no context result. Dedicated preview-only Codespace `studious-system-q7wgpqqg9rwp3rqp`, immutable ID `54599444`, API state Available at diagnosis. Existing fixture injects correct context and does not exercise real SSH. Non-interactive environment context is suspected; no proof of which predicate failed. Do not set identity variables from caller arguments merely to satisfy checks. Obtain bounded safe per-predicate diagnostics and confirm trustworthy context and provider-local authentication before changing the predicate or starting an observer.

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

Next action: verify fresh exact-head CI for both P3 test corrections, obtain separate technical re-review of the new exact HEAD and disposition the protected-workflow integrity gate with the owner. Where available, use a separately authorized read-only SSH diagnostic in the same non-interactive context to establish the actual denial. Do not dispatch failed production operations again until a reviewed correction is on trusted main or an independently authorized diagnostic is needed.

## Implementation checkpoint 2 (2026-12-06)

- Named EXPO_TOKEN mapping only; called workflow declares it required and preserves existing main-only Environment and final-step-only injection. Missing or unset token reports EAS_EXPO_TOKEN_MISSING before any EAS invocation. No new or duplicated credential, no secret inheritance. Production resolution remains unverified.
- Split the SSH context predicate into fixed platform, requested name, ID, Codespaces environment, missing/mismatched provider name and workspace denial codes. A realpath error is normalized to a fixed workspace denial. No identity check removed, fabricated context, or broader credential fallback. Exact production SSH failure still unknown; diagnostics are not a claim of live recovery.
- Extended the packed Linux controller fixture with missing/wrong environment, name and ID, excluded editing Codespace and aliased workspace denials before any state directory exists, then valid disarm. Added workflow structure and Bash entry-guard fixtures for missing, empty and synthetic nonempty token. Tests added, not yet run in repository CI. No local worktree or runner available in this GitHub-only session.
- Updated existing runbook. All changes are within this brief's allowlist. No app/dependency/guard/ruleset/current-pointer change, production dispatch or merge authorization. Issue #7 stays open; Project sync remains PENDING_SYNC. Independent review deferred until exact candidate is available.


## Draft handoff (2026-12-06)

[PR #24](https://github.com/im-tnyx/TK-Money/pull/24) opened Draft at implementation commit `b304bba0199b1c55e54b986bbeb835b4f491e8f3` against `bf6bdbfb53e29df9561b32593c30483e78e1c75e`. Remote regular-file tree comparison verified exactly seven allowed changed paths and 173 unchanged other blobs versus the documentation checkpoint. The source commit has two changed workflow files subject to the existing protected integrity gate. The named secret mapping and context diagnostics are implementation only; actual CI results, formal review, exact SSH predicate, production token resolution, service acceptance and owner merge authorization remain pending. This documentation-only follow-up records the PR and must be included in the final exact-head review. Issue #7 remains open; no additional issue or card. Project #3 actual status unavailable, PENDING_SYNC; intended Blocked. Main and PR #22 unchanged at verified refs. Local worktree and authenticated service shell unavailable.

## CI and self-review checkpoint 3 (2026-12-06)

Tested PR head: `967cc92f9b42e83ed80b87a4c47439e1c7fb7437`; base: `bf6bdbfb53e29df9561b32593c30483e78e1c75e`; synthetic PR merge checkout `2f0ec3ff25eb15b6459716a39746f971360cae4a`. GitHub-hosted Linux CI:

- [Mobile CI 47620220368](https://github.com/im-tnyx/TK-Money/actions/runs/47620220368), job 145989390520: locked dependencies, SDK, TypeScript, 58/58 theme and 152/152 preview tests; zero failures, cancellations or skips; Android (1334 modules) and iOS (1339 modules) exports passed. Packed-controller real-flock fixture, explicit named secret contract and missing/empty/synthetic-nonempty token entry-guard regressions passed. Main-only Projects-card publication skipped on this PR as expected.
- [Fixtures 47620220356](https://github.com/im-tnyx/TK-Money/actions/runs/47620220356), job 145989390549: 501/501 attribution and 18/18 integrity tests passed.
- [Required guard 47620219117](https://github.com/im-tnyx/TK-Money/actions/runs/47620219117): App 5032971 published exact-head Commit attribution guard success (145989684652) and Attribution guard integrity failure (145989689952). Runner confirmed current main ancestry and precisely two protected-path changes: `.github/workflows/eas-preview.yml` and `.github/workflows/expo-pr-preview.yml`. This is an enforced integrity blocker, not a regression-test failure. Rulesets 28285552 (active, no bypass actors; attribution required) and 28328823 (active, existing repository-role 5 pull-request-only bypass; integrity required) were read back unchanged. No exception or merge authorized or performed.
- Self-review (implementation owner, not independent): reviewed all seven changed paths at the tested head against exact base. Named mapping and required declaration match [current GitHub reusable-workflow documentation](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows#using-inputs-and-secrets-in-a-reusable-workflow); the mapping requirement does not establish a nonempty token, so the final guard remains necessary. No broad inheritance, new credentials, route/protection or owner-dispatch changes. Context checks remain equivalent fail-closed predicates with fixed codes; the fixture covers invalid/absent context, name, ID, excluded editing Codespace and alias root before state mutation. Existing controller diagnostics do not recover the actual failing SSH condition. No new actionable defect identified in this focused self-review; no independent approval claimed. GitHub review and thread lists were empty at the tested head. Independent review: Pending / unavailable through the implementing session alone. Full local syntax/diff-check and authenticated service context were unavailable; CI evidence above is not service acceptance.
- This documentation-only checkpoint records historical exact-head evidence and changes no implementation. It moves the PR HEAD; re-read the actual new SHA and fresh checks before any merge decision. Avoid repeatedly moving the head just to log CI: record subsequent exact-head CI/review evidence in the PR conversation linked to this checkpoint; update the brief again on a substantive change or final handoff. Issue #7 remains the canonical open blocker; Project #3 PENDING_SYNC, intended Blocked. Preserve PR #22, current pointer and main.

## Review reconciliation and P3 correction checkpoint 4 (2026-12-06)

The owner supplied a separate read-only security/architecture assessment of exact head `517b979402cb8bffe2750fef24a918aa50cd7105` and base `bf6bdbfb53e29df9561b32593c30483e78e1c75e` (seven files; P0:0, P1:3, P2:0, P3:2). Its account was the PR author's account; count it as owner-supplied separate technical review, not a formal independent GitHub approval. Current GitHub reviews/threads were empty. Prior exact-head CI evidence is [PR comment 7453363021](https://github.com/im-tnyx/TK-Money/pull/24#issuecomment-7453363021), 729/729 tests/fixtures, attribution success, integrity failure for precisely the two workflow files.

| Finding | Disposition |
| --- | --- |
| P1-01 protected integrity | Open, required merge blocker. No integrity exception or merge authorization for this PR. |
| P1-02 actual EAS Environment secret resolution | Open, production gate; proposed wiring considered technically appropriate, no new proven defect. Do not claim OTA success. |
| P1-03 exact SSH predicate | Open, production gate; diagnostics are not repair. No spoofed identity or relaxed predicates. |
| P3-01 workspace exception and unsupported platform coverage | Added packed-controller fixtures for a nonexistent controller root with valid dependency roots, and synthetic unsupported platform in isolated child. Verify fixed error, no session-state directory, no creation of missing root; valid Linux disarm still tested. Fresh CI pending. |
| P3-02 secret isolation and authorization conjunction | Strengthened parsed caller and worker structure assertions for absence of EXPO_TOKEN references beyond named mapping and final publisher. Added exact conjunction contracts for all four caller jobs and worker select; synthetic positive/negative scenarios for actor, triggering actor, branch, rerun, event, operation, eligibility and repository where applicable. This is not the real GitHub expression engine. Fresh CI pending. |

This correction changes only two existing test files and this brief. Production workflows/controller/runbook, credentials, protections, app code and dependencies unchanged. No new Issue, branch, PR or workflow dispatch. GitHub Issue #7 now records live board reconciliation VERIFIED, Blocked, unique canonical card; this connector did not independently inspect the board and did not mutate any Project field. Issue #21 and PR #22 remain separate. Earlier PENDING_SYNC observations are retained historically. Keep both P3 findings pending until fresh CI and separate re-review on new head; retain all three P1 blockers. No formal approval claimed.
