# Account persistence — current coordination handoff

| Field | Value |
| --- | --- |
| Status | D01–D03 delivered; integration, production/native activation and remaining acceptance OPEN/BLOCKED |
| Objective | Resume only the approved next Account delivery slice; retain all original finance, storage, UI and recovery gates |
| Implementation owner | No new implementation assignment here; existing branch/slice owners retain their scope |
| Coordinating owner | Repository owner |
| Approval | Owner-directed documentation separation in Draft PR #36; not permission to implement D04/D05/D1/D2 |
| Observed main | `933575c8d042f4158f301c0ae948f58e2ea8d7cc` |
| Frozen integration | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31), `feat/finance-domain-foundation`, observed HEAD `a54cb16ba10af48a6aa83e93e71250463505e463` |
| Canonical tracking | [#8](https://github.com/im-tnyx/TK-Money/issues/8), [#9](https://github.com/im-tnyx/TK-Money/issues/9), [#10](https://github.com/im-tnyx/TK-Money/issues/10); preserve [Project #3](https://github.com/users/im-tnyx/projects/3) items |
| Sync | Historical owner CLI: #8/#10 In Progress, #9 Blocked; fresh direct read and local sync PENDING_SYNC |

## Required context

Read [root instructions](../../../AGENTS.md), [task routing](../../core/workflow.md), [finance rules](../../core/finance.md), [delivery acceptance](../2026-12-12-finance-account-delivery-acceptance.md) and the [frozen ownership manifest](https://github.com/im-tnyx/TK-Money/blob/a54cb16ba10af48a6aa83e93e71250463505e463/.ai/tasks/2026-12-11-account-delivery-manifest.md). For actual work verify live refs, current branch-specific instructions, applicable contracts/tests and owner approval. The main-line handoff does not reassign the frozen integration.

## Delivered and not delivered

- [PR #37](https://github.com/im-tnyx/TK-Money/pull/37) D01 pure finance/domain; [PR #38](https://github.com/im-tnyx/TK-Money/pull/38) D02 shared UI/toolbar/keyboard; [PR #39](https://github.com/im-tnyx/TK-Money/pull/39) D03 inactive SQLite/runtime. Exact reviewed/delivered trees and CI receipts are in the [delivery acceptance brief](../2026-12-12-finance-account-delivery-acceptance.md).
- No selected Account database owner in D03, no active persistent Save, retained/real migration, live financial posting or production data writes. A past integrated Cash/Bank/six-group Save report or synthetic V3/V10 selection applies only to its recorded PR #31 revision.
- D04 Account UI integration and development-only V10 selection, D05 protected validation lane, D1 Payment Reminders and D2 Native Diagnostics need their separate scope/approval. Do not repeat D01–D03 or merge the frozen PR #31 directly.

## Pending acceptance and non-goals

| Area | Retained gate and evidence |
| --- | --- |
| Account and six-group behavior | Preserve all original group-specific contracts, UI/RTL/haptic/keyboard, exact arithmetic, guarded creation, list/detail, operation identity and recovery. See [historical Account record](../2026-12-07-account-persistence.md) and [delivery acceptance](../2026-12-12-finance-account-delivery-acceptance.md). |
| Bank | Preserve immutable creation/ledger evidence, exact-zero archive restrictions, metadata-only operation/revision guards, no unauthorized deletion/restore, no optimistic saved state, and recovery admission. Bank lifecycle write/UI/device gates remain separate; [Bank evidence](../2026-12-09-bank-lifecycle.md). |
| UI and shell | D02 shared foundations delivered; retain Account consumer/icon, persistent tab toolbar, focus/action invalidation and Android/iOS visual/material/accessibility acceptance. [Icon evidence](../2026-12-09-icon-weight-policy.md) and [tab-shell evidence](../2026-12-10-persistent-tab-shell.md). |
| Native recovery | Keep retained V3 source/device metadata and conditional recovery gap, alias/file and native close/response-loss proof, unresolved instrumented Kotlin compilation, applicable iOS prerequisites and deferred standalone tests. Preserve data without opening, upgrading, resetting, deleting or copying it. [Preactivation evidence](../2026-12-11-account-preactivation-gate-review.md) and [V3 baseline](../2026-12-11-account-retained-v3-baseline.md). |
| Security | Five distinct advisories/six moderate package entries, minimatch/css-what and esbuild install-script policy; full script-disabled suite and compatible remediation remain separate. No blanket waiver, patched-dependency claim or production clearance. [D03 preflight receipt](../../archive/2026/2026-12-11-account-storage-runtime-preflight.md). |
| Related UI acceptance | Issue #28 VR01–VR11 including VR02/VR06 remains open; use [Account Setup acceptance](../2026-12-06-account-setup-foundation.md), not a new tracking card. |

Do not activate native/real data, run device fault injection, build APK/IPA, change signing/dependencies/workflows/rulesets, assign overlapping paths or close issues under this maintenance authorization.

## Validation and handoff

Prior PASS results belong only to the pinned revisions; no new app tests or independent device evidence from this documentation split. The frozen integration is not an executable acceptance of main. Historical 22/22 V3 cases are owner-reported; exact source, model/OS, time and conditional recovery evidence remain missing. No repeat fault just to populate metadata.

Next: owner/coordinator confirms the next separately gated delivery scope, owner and allowed paths from the manifest, after live ref and gate reconciliation. Keep all open acceptance in the canonical [delivery acceptance brief](../2026-12-12-finance-account-delivery-acceptance.md). Use the [evidence index](../../evidence/2026/README.md) for specific historical questions; do not load every old task. Project/local sync PENDING_SYNC; no write/merge authorization.
