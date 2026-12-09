# Unified account detail summary and credit card controls

| Field | Value |
| --- | --- |
| Status | In progress: read-only UI candidate; payment and notification delivery blocked |
| Objective | Owner-approved single scrolling account card, monthly movement summary, credit utilisation and reminder editor |
| Implementation owner | ChatGPT |
| Coordinating owner | im-tnyx |
| Approval evidence | Owner approved four-column summary, Bank Link row, Credit Card limit/status/gauge, due/Pay/Bell row and one-row reminders; requested same PR #31 |
| Branch / base SHA | feat/finance-domain-foundation / ace25a59fa1b7bcc0d4e4d432df7d63fcd563230 |
| PR | [Draft #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking | [Project #3](https://github.com/users/im-tnyx/projects/3), [#9](https://github.com/im-tnyx/TK-Money/issues/9) |
| Project sync | PENDING_SYNC; no available Project item read/write capability; preserve all metadata |

## Scope and decisions

- Use existing outline Card, screen gutters, theme and non-sticky detail scaffold. Preserve Bank mode interactions, shared sticky components, daily history and ledger reconciliation.
- Calendar month uses local device year/month, compares stored effective civil dates. Exclude opening positions from monthly movement (not new deposits/spending); keep all-time gross totals, exact signed ledger and daily history. Credit Card net is withdrawals minus credits; outstanding is positive magnitude of nonpositive verified position. No month selector in this slice.
- V7/V8 isolated history returns the verified limit and due-day preference from the same snapshot; V7 runtime reconciles against list metadata. Native V3/V5 owner stays unchanged per all-six-group roadmap. Explicit synthetic sample limit only for preview.
- Read-only utilisation permits an over-limit display without widening posting or creation admission; exact BigInt ratio, status from exact comparison, bar capped at 100%. Green/amber/red are app-only status semantics. No invented issuer availability.
- Statement payable stays unknown; Pay disabled pending billed payable allocation and repayment contracts. Bell opens the editor; draft add/edit/delete are session-only with duplicate prevention, Save disabled until per-account persistence, permissions, platform scheduling and recovery are implemented. No notifications sent or payment posted. No Auto Pay or Payment From.
- No native activation, migrations, dependency/lockfile, other group writes, workflow/protection change, new branch/PR or merge. Existing Bank acceptance and current-task pointer preserved.

## Validation and review

Source checked against exact remote baseline, no local working tree or locked Expo toolchain available through connector. Added monthly, reconciliation, over-limit and isolated metadata regression assertions; updated superseded sticky screen assertions. Exact-head Mobile CI, dependency compatibility, independent review and Android/iOS visual/accessibility verification remain pending. Existing security/integrity and Project sync gates remain.

## Handoff

Verify candidate CI and physical layout (four values at narrow widths, status/Pay/Bell and single-row reminder controls). Complete all-six-group runtime/native activation according to existing roadmap. Separately implement verified statement/repayment, reminder persistence and native notification scheduler with permission/failure/restart/reconciliation tests; no claim of completion or delivery before those gates.

## Reference layout refinement and TypeScript correction

Owner requested the three supplied Cash/Bank/Credit Card reference layouts and the existing full-width BottomSheet Save pattern. Exact baseline `6b42a526611332cb3e40abe01dfff1d8c463abc7`: [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48316576490/job/148347482300) failed TypeScript TS2551 (`StyleSheet.absoluteFillObject` is absent in RN 0.88); dependency installation and Expo compatibility passed; all tests and bundles skipped. Attribution fixtures passed. Scope: AccountDetailScreen, CreditCardDetailSection, focused preview assertions and this brief. Keep the vertical separator only for non-credit summaries, retain the existing Bank count/disclosure and Link behavior, place Save in the shared fixed footer using filled md full-width Button, preserve disabled payment/reminder write gates. Use explicit absolute positioning for gauge overlay. No shared component modifications, finance changes, new dependencies, activation, other branch/PR or merge. Source checks only; fresh exact-head CI and narrow-width/native accessibility visual acceptance pending. Local locked execution and independent review unavailable; Project #3 PENDING_SYNC unchanged.

## Theme contract CI correction

Owner Go Next authorizes the prerequisite CI repair on the existing Draft PR #31. Exact baseline `75021a8e6bc74b7e61d8d2db29b2cf13c6e75830`: [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48317961304/job/148352396629) passed locked dependency installation, Expo compatibility and TypeScript; failed two theme token deep-equality tests (`theme-token-contract.test.ts`) because the approved utilisation semantic colors and accountCard geometry were absent from the expected objects. Later test suites and bundles were skipped. Attribution fixtures passed. Scope only the existing theme contract tests and this brief. Extend exact expected light/dark colors and accountCard geometry (4/6/46dp); retain all original expected values and accent invariants, assert minimum reminder touch height. No application source, finance/storage, dependency, workflow, native activation or merge change. GitHub-only source/whitespace review; local working tree and locked suite unavailable. Fresh exact-head CI required before reminder domain implementation. Project #3 PENDING_SYNC and previous acceptance gates unchanged.

## R1: isolated monthly payment reminder domain candidate

Owner Go Next authorizes the proposed Reminder Domain Engine after exact baseline `82b6be6048d0f9ad595632191ddfe6988ec1744b`. [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48318634342/job/148354796976) passed TypeScript, Expo compatibility, 250 theme + 164 domain + 489 data + 352 preview = 1255/1255 tests, and both bundles; attribution fixtures passed. Three moderate dependency warnings remain. Same Draft PR #31, coordinating owner im-tnyx; [#9](https://github.com/im-tnyx/TK-Money/issues/9) remains open. Project #3 item status not accessible; PENDING_SYNC, no board mutation. Bank current-task pointer and existing native activation deferral preserved.

Scope: [pure reminder module](../../src/domain/reminders/payment-reminder.ts), [12 deterministic tests](../../tests/domain/payment-reminder.test.ts), this brief. Match the editor's initial day/time choices (0, 1, 3, 7, 15 days; six current times), 30 unique combinations and the approved 7-days-before / due-day 09:00 defaults. Empty rules mean disabled, never silently reinitialize. Exact field/range/account-ID validation, detached immutable canonical rules, unique per-account occurrence keys and deterministic civil-time ordering. The monthly preference remains independent of issuer billing dates. Proposed short-month policy clamps to the last valid day for that month only; original due-day preference is retained. Offsets cross month/year boundaries; Gregorian leap rules and 0001-9999 bounds apply. Explicit 1-12 due-month horizon, strictly after caller-supplied civil-minute cutoff, including prior-month reminders for future due months. These bounds/calendar choices are implementation decisions for the isolated initial reminder candidate, not a new billing policy. No implicit device time, timezone/DST conversion, delivery guarantee or OS scheduling. Scheduler must resolve timezone and reconcile pending notifications in its later slice. Account existence/status and due-day/revision evidence remain application/storage gates.

No existing UI edit or wiring yet, database or migration change, dependency/lockfile, billing/payable/repayment, ledger write, native provider activation, actual notification, workflow/protection, new PR/branch or merge. No financial records touched. GitHub-only source/whitespace review; local locked toolchain and independent review unavailable. New exact-head CI required. Next after green: account-scoped durable reminder persistence design and guarded implementation; then scheduling adapter, permissions, cancellation/reconciliation, restart and device tests. Reminder Save and Pay remain disabled until their respective runtime gates. Existing security/integrity and all-six-group native acceptance gates remain.
