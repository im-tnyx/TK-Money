# Account Setup Foundation — post-merge acceptance follow-up

| Field | Value |
| --- | --- |
| Status | Delivered; detailed device acceptance and Project reconciliation pending (open) |
| Objective | Preserve unverified native regression scenarios for the merged Account Setup UI; no new implementation |
| Implementation owner | Unassigned for new implementation; repository owner supplies device evidence |
| Coordinating owner | Repository owner |
| Approval evidence | Owner authorized PR #29 squash merge and on 2026-12-07 requested post-merge archive reconciliation only |
| Delivered SHA | `02557f7405c7634c2f8c5c3b72a9f4479374ca89` |
| PR / tracker | [PR #29 (merged)](https://github.com/im-tnyx/TK-Money/pull/29), [Issue #28 (open)](https://github.com/im-tnyx/TK-Money/issues/28), broader [Issue #10](https://github.com/im-tnyx/TK-Money/issues/10) untouched |
| Project status / metadata | Historical In Progress; intended In Review after source/device verification; actual item unavailable |
| Project sync | PENDING_SYNC (2026-12-07): preserve/reconcile In Review while acceptance remains pending; no field mutation or duplicate |
| Local sync | PENDING_SYNC: connector-only, local worktree unavailable |

## Required context

- [Archived delivery and full historical brief](../archive/2026/2026-12-06-account-setup-foundation.md), [VR01-VR11 device regression matrix](../../docs/architecture/ACCOUNT-SETUP-VISUAL-REGRESSION.md), [foundation](../../docs/architecture/FOUNDATION.md), [AGENTS.md](../../AGENTS.md), [post-merge guide](../../.github/POST-MERGE-SYNC.md).
- [Historical detailed pre-merge handoff](https://github.com/im-tnyx/TK-Money/blob/02557f7405c7634c2f8c5c3b72a9f4479374ca89/.ai/current.md) and [Expo follow-up](2026-11-29-expo-validation-follow-up.md). Historical PR #29 preview instructions are not an instruction to reactivate the closed PR. Use a verified current main or separately authorized open candidate and record its actual SHA.

## Remaining acceptance

- Record Android/iOS device, OS/API, Expo Go version, tested SHA, viewport, font scale, theme/material and accessibility settings per matrix. Preserve owner-reported acceptance of Close/Group reopening, Calendar swipe and unaffected UI; do not infer that every VR01-VR11 case or platform was tested.
- VR01 route origin/fallback/duplicate taps, initial picker admission and repeated reopen; VR02-VR06 safe-area/keyboard, TopBar, overlay material, all six forms and linked payment-mode controls; VR07-VR08 Calendar layout, continuous paging, year boundaries, reversal/RTL/Reduce Motion; VR09 direct Sub Currency swipe, failures and confirmation boundaries; VR10 typography/icons/accessibility; VR11 independent drafts, currency reset and disabled Save. Use the matrix for the exact expected behaviors and evidence schema.
- Test remaining Light/Dark, Solid/Liquid, older/modern Android and iOS Reduce Transparency variants, large text, RTL, VoiceOver/TalkBack and applicable failure recovery. Unavailable scenarios stay NOT_RUN; installed native builds and OTA remain separate acceptance.
- No real account persistence, financial balance, payment linking, ledger, FX conversion or Save enabling authorized. Broader Issue #10 remains open; do not convert this follow-up into the next implementation task.

## Validation and handoff

[Final review](https://github.com/im-tnyx/TK-Money/pull/29#issuecomment-7484316890) and [device acceptance](https://github.com/im-tnyx/TK-Money/pull/29#issuecomment-7484122659) are owner-supplied evidence, not formal approval or an independent native matrix. Exact-head and merged-main checks passed (487 mobile tests + 519 fixtures, both bundles, main attribution audit and Expo Go card). See archive for exact evidence. Collect remaining applicable results or explicit owner disposition, then reconcile canonical Project #3 item and request separate issue-closure authorization when warranted. No Done, closure, production release or PR #26 mutation inferred.
