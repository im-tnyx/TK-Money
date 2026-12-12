# Current task

Routing only: not authorization, product truth, a backlog or a live CI/Project snapshot. Read [AGENTS.md](../AGENTS.md), [context routing](README.md) and the assigned brief. Verify live refs, ownership and applicable checks before writing.

## Current coordination checkpoint (2026-12-12 IST)

| Field | Value |
| --- | --- |
| Observed main | `00b8759f504f28a3d9063368fa3ff31d30ae1ddf` (checkpoint, not a live ref) |
| Primary new feature on main | D04.10 recovery pending separate owner authorization; D1 follows only after verified delivery |
| Maintenance | [Draft PR #36](https://github.com/im-tnyx/TK-Money/pull/36), `docs/task-lifecycle-reconciliation`: [AI governance v2 / lifecycle reconciliation](tasks/2026-12-12-ai-governance-v2.md) |
| Coordinator / writer | Repository owner / ChatGPT, assignment GOV36-R2, owner-directed PR #42 isolation only |
| Next action | Verify cleaned documentation-only PR #36, fresh exact-HEAD/base CI, and technical review. Keep PR #42 recovery separate. |
| Boundary | No source, dependency, CI workflow, signing, native activation, release, cross-branch write or merge authorized by this pointer. Owner separately approved the bounded AGENTS.md upgrade in the maintenance brief. Bypass is human-owner-only; no merge permission exists. |

## Separate active implementation branches

| Assignment | Resume here |
| --- | --- |
| [PR #26](https://github.com/im-tnyx/TK-Money/pull/26) / [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) | Codespaces Live: verify branch-owned brief and live PR (last observed `d05e15b391f5f308670dbb79e1badf59487231c7`); production/security gates open, no reassignment. |
| [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) / [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) | Frozen finance integration: read its branch-specific pointer, ownership manifest and [delivery acceptance](tasks/2026-12-12-finance-account-delivery-acceptance.md). D01–D04.9 development delivered; D04.10 recovery pending; remaining delivery, native/production acceptance separately gated. |
| [Issues #8](https://github.com/im-tnyx/TK-Money/issues/8) / [#10](https://github.com/im-tnyx/TK-Money/issues/10) | Persistence and Accounts retain their existing assignments and trackers; no new scope inferred. |

The main-line pointer does not replace branch-owned assignments. PR #31 owns its Account checkpoint; PR #26 owns its Live brief. Reconcile shared paths only on separately authorized integration.

## Latest delivered baseline

[PR #41](https://github.com/im-tnyx/TK-Money/pull/41) delivered trusted QA baseline/Expo compatibility/locked CI policy at `1aa38a3973aeec83cc4290544ed85317ea568288`; [PR #40](https://github.com/im-tnyx/TK-Money/pull/40) delivered synthetic development V10 at `00b8759f504f28a3d9063368fa3ff31d30ae1ddf`. No production/real-data/retained-file migration authority.

PR #42's historic normal merge is no longer in main; the owner requires squash-only recovery separately. Next planned: D04.10 separately authorized recovery → D1 Payment Reminder System → D2 Native and Storage Diagnostics → D05 Mobile QA Delivery Reconciliation → final PR #31 delivery manifest reconciliation. See [Account handoff](tasks/active/account-persistence.md) and [acceptance](tasks/2026-12-12-finance-account-delivery-acceptance.md). Issue #9 remains open per prior receipt; fresh Project read pending.

## Retained acceptance follow-ups

| Brief | Open evidence / boundary |
| --- | --- |
| [Expo/Codespaces](tasks/2026-11-29-expo-validation-follow-up.md) | Live security/runtime and detailed device/Expo acceptance |
| [Currency](tasks/2026-12-05-currency-settings.md) | Issue #21 device/recovery evidence |
| [Account Setup](tasks/2026-12-06-account-setup-foundation.md) | Issue #28 VR01–VR11, including VR02/VR06; no Save activation |
| [Mobile QA](tasks/active/mobile-qa-build.md) | Signing-switch reset PENDING_CONFIRMATION, QA versionCode, same-certificate upgrade and remaining device/platform/release evidence |
| [Finance/Account](tasks/2026-12-12-finance-account-delivery-acceptance.md) / [Account handoff](tasks/active/account-persistence.md) | Integration, recovery, security and native activation gates; historical receipts indexed separately |

## Delivered history and synchronization

See [archive index](archive/2026/README.md) for delivered history and the [historical evidence index](evidence/2026/README.md). Delivery does not establish full task acceptance. Local sync and fresh Project read-back remain PENDING_SYNC. Do not infer Done, release, issue closure or authority to merge.

## Project #3 reconciliation checkpoint

[Historical 17-item owner CLI receipt](evidence/2026/2026-12-12-task-lifecycle-checkpoint.md#project-3-reconciliation-checkpoint): owner subsequently reported existing PR #33 moved Blocked → In Review; post-change read-back pending, not permission to repeat the write. Preserve canonical cards, all other fields and unresolved gates; verify live fields under [PROJECTS.md](../.github/PROJECTS.md) when capability and authorization permit.

## Final integrated review handoff

[Earlier exact-revision review evidence](evidence/2026/2026-12-12-task-lifecycle-checkpoint.md#final-integrated-review-handoff) is historical; fresh exact-head checks, review and owner merge decision remain separate.

## Delivery 01–04.9 lifecycle reconciliation (2026-12-12 IST)

[Preserved delivery receipt](evidence/2026/2026-12-12-task-lifecycle-checkpoint.md#delivery-0103-lifecycle-reconciliation-2026-12-12-ist) and [acceptance brief](tasks/2026-12-12-finance-account-delivery-acceptance.md). No remaining acceptance waived.

## Resume protocol

Follow [task routing and handoff](core/workflow.md), [review](../.github/REVIEW_GUIDE.md) and [post-merge sync](../.github/POST-MERGE-SYNC.md) for the assigned scope. Read history only for a concrete evidence question. If live refs, authority or ownership cannot be reconciled, stop writes and record the blocker.
