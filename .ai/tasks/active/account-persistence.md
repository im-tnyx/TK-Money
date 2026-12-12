# Account persistence — current coordination handoff

| Field | Value |
| --- | --- |
| Status | D01–D04.10 delivered for synthetic development; remaining acceptance OPEN/BLOCKED |
| Objective | Resume only the approved next Account delivery slice; retain all original finance, storage, UI and recovery gates |
| Implementation owner | No new implementation assignment here; existing branch/slice owners retain their scope |
| Coordinating owner | Repository owner |
| Approval | Owner-directed documentation separation and lifecycle audit correction in existing PR #36; no feature reassignment, new implementation or production activation |
| Observed main | `ef9cc789bc49069760f47baac423a28107658209` (verified #44 governance delivery; D04.10 implementation receipt remains `aabb7d4816c165476673d498b1aad77c4d67bd3d`) |
| Frozen integration | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31), `feat/finance-domain-foundation`, observed HEAD `a54cb16ba10af48a6aa83e93e71250463505e463` |
| Canonical tracking | [#8](https://github.com/im-tnyx/TK-Money/issues/8), [#9](https://github.com/im-tnyx/TK-Money/issues/9), [#10](https://github.com/im-tnyx/TK-Money/issues/10); preserve [Project #3](https://github.com/users/im-tnyx/projects/3) items |
| Sync | Historical owner CLI: #8/#10 In Progress, #9 Blocked; PR #43 receipt records #9 Blocked; fresh direct read and local sync PENDING_SYNC |

## Required context

Read [root instructions](../../../AGENTS.md), [task routing](../../core/workflow.md), [finance rules](../../core/finance.md), [delivery acceptance](../2026-12-12-finance-account-delivery-acceptance.md) and the [frozen ownership manifest](https://github.com/im-tnyx/TK-Money/blob/a54cb16ba10af48a6aa83e93e71250463505e463/.ai/tasks/2026-12-11-account-delivery-manifest.md). For actual work verify live refs, current branch-specific instructions, applicable contracts/tests and owner approval. The main-line handoff does not reassign the frozen integration.

## Delivered and not delivered

- [PR #37](https://github.com/im-tnyx/TK-Money/pull/37) D01 pure finance/domain; [PR #38](https://github.com/im-tnyx/TK-Money/pull/38) D02 shared UI/toolbar/keyboard; [PR #39](https://github.com/im-tnyx/TK-Money/pull/39) D03 inactive SQLite/runtime. Exact reviewed/delivered trees and CI receipts are in the [delivery acceptance brief](../2026-12-12-finance-account-delivery-acceptance.md).
- D03 itself was inactive. [PR #41](https://github.com/im-tnyx/TK-Money/pull/41) delivered trusted QA baseline/Expo compatibility/locked CI policy at `1aa38a3973aeec83cc4290544ed85317ea568288`; [PR #40](https://github.com/im-tnyx/TK-Money/pull/40) delivered synthetic development V10 at `00b8759f504f28a3d9063368fa3ff31d30ae1ddf`. No production/real-data/retained-file migration authority. A past integrated Cash/Bank/six-group Save report or synthetic V3/V10 selection applies only to its recorded PR #31 revision.
- PR #42's historical normal merge `8a5bef3a4dd2b6e694f50c0b880885f0df9162bd` was removed by the owner. [PR #43](https://github.com/im-tnyx/TK-Money/pull/43) delivered D04.10 Default Cash provisioning and approved synthetic Expo Go preview persistence by signed squash `aabb7d4816c165476673d498b1aad77c4d67bd3d`, matching the reviewed PR #42 tree `c322da3cdf830c53f007e5a1114aca57228f6131`. Preserve the historical reviewed candidate `f141ad987e2c41b7b7da34755f328c173f8fe4c2`. See [delivered task](../../archive/2026/2026-12-12-default-cash-account-provisioning.md). No production, real or retained-data activation. Next: D1 Payment Reminder System → D2 Native and Storage Diagnostics → D05 Mobile QA Delivery Reconciliation → final PR #31 manifest reconciliation. Each requires separate owner approval. Do not repeat D04.10 or merge frozen PR #31.

## Pending acceptance and non-goals

| Area | Retained gate and evidence |
| --- | --- |
| Account and six-group behavior | Preserve all original group-specific contracts, UI/RTL/haptic/keyboard, exact arithmetic, guarded creation, list/detail, operation identity and recovery. See [historical Account record](../../evidence/2026/2026-12-07-account-persistence.md) and [delivery acceptance](../2026-12-12-finance-account-delivery-acceptance.md). |
| Bank | Preserve immutable creation/ledger evidence, exact-zero archive restrictions, metadata-only operation/revision guards, no unauthorized deletion/restore, no optimistic saved state, and recovery admission. Bank lifecycle write/UI/device gates remain separate; [Bank evidence](../../evidence/2026/2026-12-09-bank-lifecycle.md). |
| UI and shell | D02 shared foundations delivered; retain Account consumer/icon, persistent tab toolbar, focus/action invalidation and Android/iOS visual/material/accessibility acceptance. [Icon evidence](../../evidence/2026/2026-12-09-icon-weight-policy.md) and [tab-shell evidence](../../evidence/2026/2026-12-10-persistent-tab-shell.md). |
| Native recovery | Keep retained V3 source/device metadata and conditional recovery gap, alias/file and native close/response-loss proof, unresolved instrumented Kotlin compilation, applicable iOS prerequisites and deferred standalone tests. Preserve data without opening, upgrading, resetting, deleting or copying it. [Preactivation evidence](../../evidence/2026/2026-12-11-account-preactivation-gate-review.md) and [V3 baseline](../../evidence/2026/2026-12-11-account-retained-v3-baseline.md). |
| Security | Five distinct advisories/six moderate package entries, minimatch/css-what and esbuild install-script policy; full script-disabled suite and compatible remediation remain separate. PR #40 has a scoped owner disposition; the historical PR #42 disposition applies only to its original reviewed delivery, expiring 2026-12-26 23:59:59 UTC or earlier material change. PR #42: 31 moderate affected package entries, five inherited advisories, zero high/critical. PR #43 has its own owner disposition for 31 moderate affected entries, five inherited advisories, zero high/critical, synthetic development/public preview only, expiring 2026-12-26 23:59:59 UTC or earlier material change. None of these dispositions transfers to this PR or future PRs; physical acceptance deferred, not PASS; remediation remains required. No blanket waiver, patched-dependency claim or production clearance. [D03 preflight receipt](../../archive/2026/2026-12-11-account-storage-runtime-preflight.md). |
| Related UI acceptance | Issue #28 VR01–VR11 including VR02/VR06 remains open; use [Account Setup acceptance](../2026-12-06-account-setup-foundation.md), not a new tracking card. |

Do not activate native/real data, run device fault injection, build APK/IPA, change signing/dependencies/workflows/rulesets, assign overlapping paths or close issues under this maintenance authorization.

## Validation and handoff

Prior PASS results belong only to the pinned revisions; no new app tests or independent device evidence from this documentation split. The frozen integration is not an executable acceptance of main. Historical 22/22 V3 cases are owner-reported; exact source, model/OS, time and conditional recovery evidence remain missing. No repeat fault just to populate metadata.

Next: the existing [current task router](../../current.md) and [D1 Payment Reminders brief](../2026-12-12-payment-reminders.md) record the already assigned D1 combined scope and owner-directed continued review. The responsible D1 agent verifies its revised exact-head hosted checks and remaining acceptance on its assigned branch; this historical coordination handoff does not claim a fresh D1 PR read, reassign work, authorize publication or merge. D2, D05 and final integration-manifest reconciliation remain separately gated. Do not restart D1 approval or repeat delivered D01–D04.10. Physical Expo Go admission and scoped SQLite isolation, fresh V0/exact V10, Save/Rename/Archive, offline restart, input/font/Fast Refresh, interruption/recovery and standalone Android/iOS acceptance remain PENDING per PR #43; PR #40 APK evidence does not transfer. Keep gates in the [delivery acceptance brief](../2026-12-12-finance-account-delivery-acceptance.md). Use [historical evidence](../../evidence/2026/README.md) selectively. Project/local sync PENDING_SYNC; no implementation or merge authorization.
