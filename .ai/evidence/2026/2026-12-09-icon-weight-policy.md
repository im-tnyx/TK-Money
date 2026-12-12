# Account icon weight normalization

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-09-icon-weight-policy.md); earlier path-retention statements refer to their original checkpoint. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). Preserve unresolved gates and all original evidence; only documentation link destinations are rebased.

> **HISTORICAL EVIDENCE — 2026-12-12 IST classification.** For current coordination and remaining acceptance start with the [compact active handoff](../../tasks/active/account-persistence.md). This legacy path and all original headings/text are retained to preserve existing links, decisions and receipts. Historical status, assignments, commands, next steps and test results below apply only to their recorded revisions; they are not authorization or current acceptance. [Immutable pre-classification record](https://github.com/im-tnyx/TK-Money/blob/36aa9ff9488e1f596d8fc463d359bad91284455f/.ai/tasks/2026-12-09-icon-weight-policy.md); [evidence index](README.md).

> **Delivery 02 scope note:** This document preserves the frozen design policy and historical PR #31 evidence. Delivery 02 stages the shared UI, theme, toolbar and keyboard primitives plus the approved Manage Accounts icon alignment. References to later Account-specific consumers, saved-account detail/history, native activation, and prior integration/device validation are historical or future-scope, not capabilities or acceptance delivered by this slice. Existing preview consumers remain active; no storage or production activation is included.

| Field | Value |
| --- | --- |
| Status | In progress; full CI and device acceptance pending |
| Objective | Apply owner-approved icon weights without layout or financial changes |
| Implementation owner | ChatGPT |
| Coordinating owner | Repository owner |
| Approval evidence | Owner instruction in active PR #31 conversation, including clarification that every Linked Payment Modes icon remains weight 200 |
| Branch / base SHA | `feat/finance-domain-foundation` / `899fd41ce3378226bc1cf53b599b29cd25c5183c` |
| Last implementation commit | `93be68fb79f37019c523d002facc0caf40bcc39a` |
| PR | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking Issue / Project item | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), open; Project #3 item unavailable |
| Project status / metadata | Live Project fields unavailable; no status or metadata inferred |
| Project sync | PENDING_SYNC, 2026-12-09T11:40:59Z implementation checkpoint; direct Project access unavailable; preserve existing item, no transition requested |

## Scope and decisions

- Bottom navigation remains 200 inactive / 300 selected. TopBar and More row icons remain 200.
- Ordinary Add Account field and disclosure glyphs remain 300. All linked payment mode icons (including Add, overflow, menu, saved Edit/Delete and list disclosure) are 200 in both Add and saved Bank detail; no new 300-weight payment variants.
- All six AccountGroupIcon glyphs use the exact pinned Google weight-200, optical-size-20 SVG paths. Account, Manage Accounts, Account Groups and Choose Account Group reuse that mapping. Shared sheet selection controls and calendar navigation use 200. Archived Accounts uses a light 20dp disclosure; its previous size, expansion, RTL and haptic behavior are unchanged.
- The existing compact Toggle check is outside this change. Retained unused medium radio paths are not selected by shared sheet controls. Currency symbols and labels remain text.
- Preserve all existing icon canvases, color, layout, typography, safe-area behavior, financial calculations, persistence, native activation, dependencies, workflows and protection settings. No main write, new PR or merge. [Pinned glyph provenance and policy](../../../src/shared/assets/material-symbols/README.md).

## Validation and review

- Baseline exact-head GitHub Actions mobile and attribution fixture runs reported success.
- Candidate `93be68fb79f37019c523d002facc0caf40bcc39a`: all nine new 200-weight SVG paths fetched from the already pinned Google revision and checked against the source catalog; existing viewBox and optical sizes retained. The 10-path candidate diff is limited to six UI source files, three preview tests and the glyph provenance document. No weight-400 path remains in the MaterialSymbol registry.
- 18/18 focused source-contract test bodies passed against exact candidate contents using a synchronous in-memory JavaScript assertion adapter: five group/navigation/disclosure, ten form/icon/sheet/calendar, and three saved Bank detail checks. This is not locked Node/TypeScript/React Native execution. No local working-tree check, full suite, device visual test or independent review performed.
- Existing integrity/security and native acceptance gates remain outside this scope; no merge authorization. Independent review deferred pending full CI and device verification.

## Handoff

Publish the reviewed implementation and this evidence-only brief on the existing Draft branch with the base-head lease. Verify the final tree preserves the tested source blobs, then inspect exact-head CI and check the requested screens in Expo Go. Preserve the current-task pointer and other agents' work. Project #3 PENDING_SYNC; no board write.
