# Automated governance checker

| Field | Value |
| --- | --- |
| Task / historical implementation assignment | AI-GOV-CHECKER / GOV6-R3 |
| Status | Original checker delivered via #44; future #45 automation on hold, live coordination acceptance NOT_RUN |
| Objective | Verify actual committed path scope, shared reservations and safe writer transfer evidence, retaining existing read-only checks |
| Historical implementation owner / coordinator | ChatGPT GOV6-R3 bounded checker correction / repository owner |
| Historical implementation approval evidence | Owner explicitly requested resolution of PC-01 through PC-03 after the Phase 7.3 audit. Existing checker scope only; no new PR/branch, other assignment takeover, close/delete, consolidation, merge, bypass, access or Project change. |
| Historical branch / base / prior head | `ci/ai-governance-validation` / `aabb7d4816c165476673d498b1aad77c4d67bd3d` / `712dff2555657a4fbeaae77b930b9734671fcd79` |
| Historical prior implementation | `712dff2555657a4fbeaae77b930b9734671fcd79` (GOV6-R2); verify published head by read-back |
| Checkpoint publication sync | Original implementation delivered in #44; #36 relocation receipt verified at `7fd1619ed7c032eae82ffca2e2160b12f0d8137e`; follow the current canonical #36 brief and live PR for this documentation correction |
| Project / local sync | PENDING_SYNC: direct Project read-back and full repo checkout unavailable; isolated Git fixtures only |

## Current checkpoint — checker delivered; future automation on hold

The original five-path #45 checker scope (source, fixtures, README, read-only fixture workflow, existing task brief) was delivered through [PR #44](https://github.com/im-tnyx/TK-Money/pull/44) in signed main squash `ef9cc789bc49069760f47baac423a28107658209`; all five original source path contents were verified identical on that main revision before this documentation reconciliation. Main [60/60 checker fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/49023219598/job/150789548481) PASS. No duplicate implementation is needed. Snapshot v2 remains supplemental, not a required merge gate, startup gate or proof of real concurrent ownership.

Actual Phase 7.3 coordination acceptance remains NOT_RUN until the first real applicable parallel assignments. Existing [Draft #45](https://github.com/im-tnyx/TK-Money/pull/45) is reserved unchanged for a separately authorized, evidence-based automation improvement; no new assignment or implementation is authorized now. Existing #36 records this delivery and checkpoint only. See the [canonical governance brief](2026-12-12-ai-governance-v2.md). No change to checker code, workflow, schema, required checks, access or protections. Local/Project synchronization PENDING_SYNC.

**Current next action:** Keep #45 on hold; no candidate publication, checker reimplementation, transfer or automation work under GOV6-R3. Continue only separately owner-authorized future improvements; collect actual Phase 7.3 evidence during applicable real work. For the current #36 documentation reconciliation, follow the canonical governance brief and verify its fresh exact-head checks and review. No merge or new assignment is implied.

## Historical checkpoint — Phase 7.3

> **HISTORICAL — not current instructions.** All implementation, assignment, scope, validation and next-action statements below describe the earlier checker candidate, including the retained Phase 7.2 and validation headings. They do not reactivate GOV6-R3 or authorize changes to #45. Original evidence remains available at the [exact #45 revision](https://github.com/im-tnyx/TK-Money/blob/ba7f11bf438ce2f5d74866805c49b52b3062fcc2/.ai/tasks/2026-12-12-ai-governance-checker.md).

PC-01: [checker](../../scripts/governance/check.mjs) now reads NUL-delimited committed Git diff paths, comparing cumulative delivery (base to head) and current assignment (assignmentBase to head) against their separately approved literal scopes. Checks deletion, rename endpoints, mode changes, component prefixes, invalid path bytes, baseline ancestry and unavailable evidence. Older approved changes can be outside a narrower current assignment; they still must be in the delivery scope. No net-tree check can prove absence of transient reverted edits or semantic authorization.

PC-02: version 2 temporary snapshot adds coordinator provenance and explicit exclusive shared-path reservations for the root router, package files and CI, plus other declared shared paths. Detect missing, overlapping or orphan reservations and conflicting claims; report cumulative candidate path/prefix collisions independently of current reservations. No new permanent task registry. Current overlapping branch-owned router evidence needs coordinator reconciliation; do not overwrite other branches, including the frozen Finance reference and active D1 work. This code does not claim actual live exclusive reservations are established.

PC-03: require revision-bound assignment baseline, current writer and workspace evidence, and prior release/owner replacement with distinct superseded assignment ID for transfer. Unknown/conflicting workspace evidence requires Blocked/BLOCKED. Preserve competing work, recheck expected head before non-force publication and verify read-back. Actual independent incoming transfer in AI-GOV-36 remains pending; released GOV36-R7 is not reclaimed here. No technical lock or permission separation is claimed.

Context continuity and publication acceptance are independent. An incoming agent may recover repository context and perform authorized isolated preparation/testing without representing unknown workspace evidence as CLEAR or activating a remote writer. Preserve Snapshot v2, PC-01/02/03 and all existing fixture and security gates. The prior independent transfer blocker applies to affected publication, not to context discovery or unrelated authorized development.

### Phase 7.2 — continuity documentation checkpoint

| Field | Value |
| --- | --- |
| Previous agent | ChatGPT GOV6-R3 |
| Previous agent work | PC-01/02/03 actual Git diff, shared reservations and writer-state validation |
| Last commit agent / SHA before correction | ChatGPT GOV6-R3 / `8b14c73f995a909f922e39c51428c19138e53a27` |
| Current agent | ChatGPT, current bounded documentation correction |
| Current agent work | Clarify checker boundary for routine Agent switching; no executable or schema changes |
| Next action | Verify published revision and fresh hosted checks; integrated acceptance remains open |
| Publication / security | Candidate preparation; prior unknown workspace and actual live coordination/security acceptance remain unresolved, not claimed PASS |

The 60-test evidence below belongs to the prior tested blobs. This documentation correction does not reactivate GOV36-R7 or GOV6-R3, waive a security gate, or claim fresh CI. The live branch HEAD and existing PR receipt must be read back after any authorized publication.

Snapshot contract version 2 intentionally rejects version 1; regenerate from verified evidence rather than only changing the version. See [usage and schema](../../scripts/governance/README.md#assignment-snapshot-version-2) and [coordination contract](../../scripts/governance/README.md#actual-committed-diff-and-coordination). No external dependency, workflow or new required check.

Allowed paths: [checker](../../scripts/governance/check.mjs), [fixtures](../../scripts/governance/check.test.mjs), [usage contract](../../scripts/governance/README.md), this brief. No root policy, application, dependency, fixture workflow, access, ruleset, other branch or Project mutation. Existing governance policy candidate at `5cc695b37489113eab71977406a969cb2cdc82c5` is design evidence only; do not write under its released assignment.

## Validation — current revision

> **HISTORICAL validation checkpoint.** Heading retained for existing links; the results and pending checks below refer only to the original candidate revision, not the current #36 or #45 state. Refer to the current checkpoint above for the delivered checker and follow-up disposition.

Exact local prior source blobs verified: checker `1ac7f52ec20ab3789206b90da1147acc5e29154e`, tests `ffd74be574bd71096a1b6648ec0a39a31b3e9dcc`. Baseline 45/45 PASS. Expanded Node v22.16.0 / Git 2.47.3 fixture suite 60/60 PASS (15 additional cases), using disposable repositories with actual Git operations. Exact tested candidate blobs: checker `3a3870c03ec1d31ff92e8655265bf528979c109e`, tests `0f6b0486b9ee82ca17a71bd5859abd99e119ae0f`. Tests include unauthorized additions, deletion/mode/rename, invalid and non-UTF8 paths, unavailable evidence, historical scope baseline, baseline hiding attempts, malformed writer evidence, required shared reservations, orphan/conflicting reservations, exact/prefix delivery collisions, unknown workspace, previous assignment presence and stale expected-old-ref rejection. Local synthetic fixture operations do not modify the real repository; no independent review, full live snapshot, live simultaneous Agent run or complete Project verification. Fresh hosted exact-head checks were pending at that historical observation.

Historical next action (superseded, not current authority): verify candidate publication and fresh hosted fixtures, then coordinator reconciles actual shared-file reservations/overlapping delivery evidence and owner-operated actual transfer. Do not mark PC-02/03 live acceptance PASS from fixtures. Human/agent technical separation remains open for Phase 7.4; no change to access controls. Full integrated validation remains Phase 7.5. Preserve all existing branches and PRs. Prior scope and tests are immutable historical evidence, not current authorization.

## Current checkpoint — Phase 7.1 GOV-06

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/712dff2555657a4fbeaae77b930b9734671fcd79/.ai/tasks/2026-12-12-ai-governance-checker.md#current-checkpoint--phase-71-gov-06).

## Scope

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/712dff2555657a4fbeaae77b930b9734671fcd79/.ai/tasks/2026-12-12-ai-governance-checker.md#scope).

## Validation and remaining limits

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/712dff2555657a4fbeaae77b930b9734671fcd79/.ai/tasks/2026-12-12-ai-governance-checker.md#validation-and-remaining-limits).

## Handoff

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/712dff2555657a4fbeaae77b930b9734671fcd79/.ai/tasks/2026-12-12-ai-governance-checker.md#handoff).
