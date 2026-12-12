# Compact Account Detail sticky summary and docked divider

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-09-account-detail-compact-sticky-summary.md); earlier path-retention statements refer to their original checkpoint. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). Preserve unresolved gates and all original evidence; only documentation link destinations are rebased.

> **Delivery 04 extraction context (2026-12-11):** This document preserves historical integration evidence from the immutable PR #31 source `20428930fd8c8161a150db8ca1838a23587fa453`. It is not the active task pointer or fresh acceptance evidence. D01-D03 are merged through `933575c8d042f4158f301c0ae948f58e2ea8d7cc`; D04 is an unpublished development-only candidate, with candidate validation, native device acceptance, security disposition and merge authorization pending. Deferred reminders, diagnostics, retained-file migration and production storage are outside this delivery. Historical repository links are pinned to source snapshots; dated status and approval statements below apply only to their recorded revisions.

| Field | Value |
| --- | --- |
| Status | Implementation candidate; full CI and native acceptance pending |
| Objective | Compact cardless Deposit / Withdraw / Total header, edge-to-edge divider visible only while docked |
| Implementation owner | ChatGPT |
| Coordinating owner | Repository owner |
| Approval | Owner's explicit refinement in active PR #31 conversation |
| Branch / base SHA | `feat/finance-domain-foundation` / `69e54b2f508657e21891f5f4a988471e0c38206a` |
| Implementation commit | `8cebf064931440894e3310d5e8606d98af5a7ec5` |
| PR | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9); Project #3 direct reconciliation unavailable, PENDING_SYNC; no transition |

## Scope and decisions

- Keep one native sticky ScrollView, existing toolbar clearance, balance Card and Bank-only payment modes in the leading scroll child. Totals are the second child and remain cardless. Compact summary uses token-owned 6dp vertical padding per edge and 2dp label-to-amount gap; existing financial typography, horizontal text insets and daily-card tokens are preserved.
- The detail scaffold offers opt-in full-width content and a native scroll-event callback. Balance Card and history keep their original horizontal gutters and section spacing. The summary's outer sticky container spans the safe viewport, with the three-column layout on an inner View. Only while docked, one noninteractive absolute hairline uses the existing resolved divider color across that viewport; no layout-height change or added Card.
- The shared dock tracker compares current scroll offset with the measured leading child's content-coordinate bottom plus the shared section gap. No hardcoded Bank height, scroll-state-driven position animation or nested scrolling. It publishes only dock/undock transitions; reverse scrolling and re-layout recompute visibility. Other scaffold profiles, history contents, empty states, Bank actions, haptics, icon weights, finance, persistence and dependencies remain unchanged.
- Preserve prior scroll viewport behavior below the toolbar. Full width is bounded by the existing horizontal safe-area edges on devices with side cutouts.

## Validation and review

- Baseline `69e54b2f508657e21891f5f4a988471e0c38206a`: Expo mobile checks 48301712006 and attribution fixture checks 48301711774 both succeeded.
- Candidate `8cebf064931440894e3310d5e8606d98af5a7ec5`: 20/20 focused source-contract bodies passed (13 detail, four navigation and three payment/haptic/icon checks). Three deterministic dock tracker tests passed against exact candidate source with TypeScript annotations removed in a JS harness; compact token values also passed one direct contract check. These 24 focused checks are not the locked Node/TypeScript CI or native rendering.
- Remote diff includes two presentation files, one compact token extension, one shared presentation hook and three test files. Existing history content was checked against baseline modulo wrapper indentation. No local worktree or independent review available. Full candidate CI and Android/iOS native verification pending, particularly actual scroll/layout events, exact divider boundary during fling and reverse scroll, short histories, larger Bank cards, large text, light/dark/glass and safe areas.

## Handoff

Publish on the existing Draft branch with the observed base-head lease, verify final HEAD and evidence-only delta, then inspect exact-head CI. Do not advance the existing finance task pointer or merge. Project #3 PENDING_SYNC; existing wider acceptance and security/integrity gates remain.
