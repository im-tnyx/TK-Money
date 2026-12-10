# Account Setup Foundation — post-merge acceptance follow-up

| Field | Value |
| --- | --- |
| Status | PR #29 Account Setup and PR #32 navigation/keyboard correction delivered; detailed device acceptance and Project reconciliation pending (open) |
| Objective | Preserve unverified native regression scenarios for the merged Account Setup UI; no new implementation |
| Implementation owner | Unassigned for new implementation; repository owner supplies device evidence |
| Coordinating owner | Repository owner |
| Approval evidence | Owner authorized PR #29 and #32 squash deliveries; requested Account archive reconciliation on 2026-12-07 and PR #32 delivery archive on 2026-12-10; no new implementation or issue closure authorized |
| Delivered SHA | PR #29 `02557f7405c7634c2f8c5c3b72a9f4479374ca89`; PR #32 `b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3` |
| PR / tracker | [PR #29 (merged)](https://github.com/im-tnyx/TK-Money/pull/29), [PR #32 (merged)](https://github.com/im-tnyx/TK-Money/pull/32), [Issue #28 (open)](https://github.com/im-tnyx/TK-Money/issues/28), broader [Issue #10](https://github.com/im-tnyx/TK-Money/issues/10) untouched |
| Project status / metadata | Last recorded authenticated readback after PR #32 merge in Issue #28: In Review; current item/status unavailable |
| Project sync | PENDING_SYNC (2026-12-10T18:45:41Z (2026-12-11 IST)): intended retain In Review and all other fields; last recorded verified board read-back after PR #32 merge, current item unavailable; no field mutation or duplicate |
| Local sync | PENDING_SYNC: connector-only, local worktree unavailable |

## Required context

- [Archived delivery and full historical brief](../archive/2026/2026-12-06-account-setup-foundation.md), [VR01-VR11 device regression matrix](../../docs/architecture/ACCOUNT-SETUP-VISUAL-REGRESSION.md), [foundation](../../docs/architecture/FOUNDATION.md), [AGENTS.md](../../AGENTS.md), [post-merge guide](../../.github/POST-MERGE-SYNC.md).
- [Historical detailed pre-merge handoff](https://github.com/im-tnyx/TK-Money/blob/02557f7405c7634c2f8c5c3b72a9f4479374ca89/.ai/current.md) and [Expo follow-up](2026-11-29-expo-validation-follow-up.md). Historical PR #29 preview instructions are not an instruction to reactivate the closed PR. Use a verified current main or separately authorized open candidate and record its actual SHA.

## PR #32 delivered navigation and keyboard correction (2026-12-10 IST)

The [navigation visual regression archive](../archive/2026/2026-12-07-navigation-visual-regression.md) preserves the full historical brief, exact-head review and owner-authorized squash receipts. Reviewed source 9bcf151645a6cdf62a1ff9a0f106da7785e79c4f and actual main b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3 have identical Git tree 6016be6a2cc050e187c182b93402c80cc2d0e075. [Main mobile/Projects card](https://github.com/im-tnyx/TK-Money/actions/runs/47880235592), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47880235675) and [attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/47880235613) all PASS (211 theme + 292 preview + 501 attribution + 18 integrity = 1022 tests/fixtures). Required pre-merge App checks passed; the later old-event-base runner rejection is explained in the archive. Owner reported the UI correct on the preceding candidate and supplied a separate source-only final delta review. These are not an exact-final-head native matrix. No new device result is claimed.

## Remaining acceptance

- Record Android/iOS device, OS/API, Expo Go version, tested SHA, viewport, font scale, theme/material and accessibility settings per matrix. Preserve owner-reported acceptance of Close/Group reopening, Calendar swipe and unaffected UI; do not infer that every VR01-VR11 case or platform was tested.
- VR01 route origin/fallback/duplicate taps, initial picker admission and repeated reopen; VR02-VR06 safe-area/keyboard, TopBar, overlay material, all six forms and linked payment-mode controls; VR07-VR08 Calendar layout, continuous paging, year boundaries, reversal/RTL/Reduce Motion; VR09 direct Sub Currency swipe, failures and confirmation boundaries; VR10 typography/icons/accessibility; VR11 independent drafts, currency reset and disabled Save. Use the matrix for the exact expected behaviors and evidence schema.
- PR #32 VR02: verify actual served SHA, all primary tabs and More/App settings with Light/Dark x Solid/Liquid, full-width real backdrop, single bottom surface without rectangular patch/shadow, TopBar and content safe-area ownership, Android three-button/gesture modes and native/fallback blur (API below/above 31), iOS Reduce Transparency, tab transitions, theme changes, editor entry and unchanged More/Account behavior.
- PR #32 VR06: verify lower Loan Processing Fees/Interest Rate and Investment Tenure first, then Cash/Bank/Wallet/Credit Card; switch inputs with IME open, hide/reopen, manual drag concurrent with show/hide, no stale bottom gap/focus jump, 16dp Android clearance, fixed TopBar, iOS parity, sheet/popup isolation, Back/Close and no unwanted scroll. Include resize/non-resize/OEM geometry, floating/split keyboard limits and Reduce Motion. Unavailable individual cases remain NOT_RUN; earlier UI confirmation does not establish the final P2 runtime result.
- Test remaining Light/Dark, Solid/Liquid, older/modern Android and iOS Reduce Transparency variants, large text, RTL, VoiceOver/TalkBack and applicable failure recovery. Unavailable scenarios stay NOT_RUN; installed native builds and OTA remain separate acceptance.
- No real account persistence, financial balance, payment linking, ledger, FX conversion or Save enabling authorized. Broader Issue #10 remains open; do not convert this follow-up into the next implementation task.

## Validation and handoff

[Final review](https://github.com/im-tnyx/TK-Money/pull/29#issuecomment-7484316890) and [device acceptance](https://github.com/im-tnyx/TK-Money/pull/29#issuecomment-7484122659) are owner-supplied evidence, not formal approval or an independent native matrix. Exact-head and merged-main checks passed (487 mobile tests + 519 fixtures, both bundles, main attribution audit and Expo Go card). See archive for exact evidence. Collect remaining applicable results or explicit owner disposition, then reconcile canonical Project #3 item and request separate issue-closure authorization when warranted. Keep Issue #28 open with VR02/VR06 and the original VR01-VR11 acceptance. Main persistent Android QA smoke results do not substitute for this exact feature matrix. No Done, closure, production release or PR #26/#31 mutation inferred.

## Project #3 sync checkpoint

2026-12-10T18:45:41Z (2026-12-11 IST): [Issue #28](https://github.com/im-tnyx/TK-Money/issues/28) remains OPEN; PR #29/#32 delivered. Recorded authenticated read-back after PR #32 merge on 2026-12-07 verified In Review (also retained in Issue #9). PENDING_SYNC for fresh Project read/write: GitHub connection exposes no Project item operations; connected browser tab inventory has no Project board open. No live membership/Status read, attempted field mutation or read-back; no inferred permissions or duplicate items. Intended Status In Review while VR01-VR11, VR02/VR06 and detailed device acceptance remain open. Preserve existing fields and owner; do not add a duplicate PR #32 card or change broader Issue #10. No Done or Issue closure. See [coordination checkpoint](../current.md#project-3-reconciliation-checkpoint).
