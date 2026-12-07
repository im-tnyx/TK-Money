# PR #29 account setup visual regression

Scope: Account setup foundation (Issue #28), including the A1–A4 shared UI corrections. This record defines the A5 acceptance gate and owner-reported visual acceptance. It does **not** mark every physical-device scenario complete or authorize merge, EAS publication, persistence, or release.

## Verified source and automated evidence

Runtime source reviewed: `dd33dfdf5a019e2e5ca6028681172b7df8bf3fb1` on `feat/account-setup-foundation`, compared with pre-correction `67113fb885e6bcc41eeb84543b12e2333fd45ff5`. Target `main` is `f2c4247441f05cd25581ffbcb60a9053c6930391`.

| Evidence | Result |
| --- | --- |
| [Expo mobile checks](https://github.com/im-tnyx/TK-Money/actions/runs/47812941081/job/146607770469) | Locked dependencies, Expo SDK compatibility, TypeScript, 189/189 theme tests, 283/283 preview tests, both Android and iOS bundles passed; zero failures/skips in both test suites |
| [Attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47812941057) | Passed |
| [Trusted guard](https://github.com/im-tnyx/TK-Money/actions/runs/47812934520) | Passed |
| [Required attribution check](https://github.com/im-tnyx/TK-Money/runs/146608233763) and [required integrity check](https://github.com/im-tnyx/TK-Money/runs/146608247196) | Both success; active main rulesets 28285552 and 28328823 require these contexts from App integration 5032971 |
| Source comparison | The 11 changed runtime files since the pre-correction SHA are the shared material, screen scaffold, option row and calendar mode surface migrations and their adapters. Token component files, BottomSheet, PopupMenu, theme provider, financial draft/controller rules, calendar paging/grid and swipe policy remain unchanged by blob comparison. No changes to data/domain, dependencies or protected paths in this correction series. |
| Native screen rendering | Owner reports device UI looks correct and requests Ready for Review (2026-12-07 IST). No connected native test device/emulator, detailed OS/platform/scenario results or exact-head screenshot/session evidence available to this reviewer; PR mobile job has no device screenshots or native installation artifacts. |

This is a targeted source self-review and verified automated run, not an independent approval or an exhaustive security audit. The main Projects-card publication is intentionally skipped on the PR workflow. Use a PR-specific live preview, not the shared main card, for A5. The documentation-only follow-up does not alter the reviewed runtime tree; record its new HEAD and fresh checks separately.

## Reproduce the correct preview

Follow [the live preview procedure](../EXPO-PREVIEW.md). In the authorized Codespace, use **Pull Latest PR**, enter **29**, ensure the preview source and Metro lifecycle checks succeed, then use its current Development Server/QR in Expo Go. Record the actual checkout with `git rev-parse HEAD`. Do not treat a cached History item or the main Projects card as proof of the PR revision. If a clean checkout cannot be synchronized, stop and record the blocker; preserve dirty work. Do not change signing, publish EAS updates or bypass a preview/protection guard for this audit.

Use synthetic names and amounts only. Do not enter real payment identifiers, account records, credentials or sensitive data. Do not publish signed QR/tunnel links.

## Device coverage

At minimum compare the same screen/state on the same device and record platform, OS/API, logical viewport, font scale, theme, material and accessibility settings. Run all applicable scenarios on iOS and Android; use Android API 31+ for the native scene-target bar and an older supported API for the translucent fallback. For iOS test Reduce Transparency off/on and Reduce Motion off/on. Cover Light/Dark, Solid/Liquid, ordinary and narrow viewport, normal and enlarged text, and RTL where available. Missing coverage is NOT_RUN, not PASS.

| ID | Scenario and expected result | Android | iOS |
| --- | --- | --- | --- |
| VR01 | Account and More > Manage Accounts Add open the same root editor; rapid taps do not stack editors; closing returns to origin; the initial picker opens after scene readiness; Manage Accounts remains empty. | NOT_RUN | NOT_RUN |
| VR02 | Settings and editor scroll beneath TopBar with existing safe areas, 16dp horizontal content gutters, editor 8dp top/16dp bottom padding and no duplicate inset; tab switching and route focus update the real backdrop without stale targets. | NOT_RUN | NOT_RUN |
| VR03 | Compare Linked Payment Modes Edit/Delete popup with the approved BottomSheet in Light/Dark Solid/Liquid using the same synthetic background. Solid and Reduce Transparency use canvas, iOS Liquid uses native blur when permitted, Android Liquid overlays share the translucent sheet role (not spatial blur), bars retain their native-target behavior. Check anchor placement near edges, dismiss, Back and accessibility isolation. | NOT_RUN | NOT_RUN |
| VR04 | Account Group, Currency and Appearance option sheets preserve labels, selected radio, disabled/busy state, font preview, feedback, typography and row shape; currency confirmation remains a button with no radio. Test rapid selection and preference retry without duplicate writes. | NOT_RUN | NOT_RUN |
| VR05 | All six transient account forms retain existing 46dp input minimum, 24dp outline radius, 0.5dp unselected border, shared leading icons, spacing, currency selection and no unintended default padding. Save remains disabled and no financial records are created. | NOT_RUN | NOT_RUN |
| VR06 | Bank Add/payment modes retain compact geometry, metadata-only editor, Edit/Delete semantics, keyboard show/hide, no hidden or clipped text; account/sheet keyboard viewport has one bottom inset. Cancel/Back, reduced motion and repeated opening must not leave an overlay or keyboard gap. | NOT_RUN | NOT_RUN |
| VR07 | Calendar keeps Date icon first (logical start), 32dp visual circle/pills and 44dp navigation touch slots, 20dp weight-200 Date icon, 24dp outside arrows, equal Month/Year widths, 0.5/1dp neutral/selected strokes, no extra visible year-range line. Date grid resolves eight columns from 316dp measured content at normal scale, seven from 276dp, respects larger fonts, uses 40dp minimum height and aligned partial rows. | NOT_RUN | NOT_RUN |
| VR08 | Date, Month and Year paging: grid and changing header values move together continuously during drag and settle, with no flash or snap on commit; Year stays visible and centered on every same-year Date swipe (especially Jan→Feb and Dec→Nov), changes only on Dec→Jan and Jan→Dec, and reverses smoothly on cancellation; swipe and arrows move exactly one page; short/cancelled or reversed swipes return; rapid reversal or dismissal rejects stale choices. Verify RTL, year boundaries and Reduce Motion. Selecting Month/Year does not commit a date; day tap commits only the active draft. Recurring credit-card day picker stays independent. | RETEST_REQUIRED | RETEST_REQUIRED |
| VR09 | Sub Currency short swipe reveals; crossing strictly over 70% completes movement before direct guarded removal; releasing at/below threshold never auto-deletes; tap/accessibility direct action and failed-write recovery retain controller behavior; Detail/custom Group confirmation stays separate. Use disposable synthetic currency preferences, restore them afterward; simulate failure only in a controlled test environment. | NOT_RUN | NOT_RUN |
| VR10 | More rows, TopBar Save/Back/Add and form icons preserve approved weight/size/alignment. Large text, VoiceOver/TalkBack, RTL and narrow layouts keep labels, chevrons and focus order usable; underlying editor is hidden from accessibility while the payment popup is active. | NOT_RUN | NOT_RUN |
| VR11 | Group switching preserves independent drafts; currency change with entered amount requires confirmation and cancellation preserves it; confirmed/observed currency changes clear only the affected draft amount, editor close discards session. Credit Card Auto Pay stays disabled. No ledger, FX conversion, account persistence or real payment. | NOT_RUN | NOT_RUN |

## Evidence and acceptance

For each executed scenario record ID, tested SHA, OS/API, device/viewport, font scale, theme/material, accessibility settings, synthetic steps, expected/observed result and PASS/FAIL/NOT_RUN. Attach only sanitized screenshots or recordings (same screen state for material comparisons). State explicitly if failure injection or older platform coverage is unavailable. A code correction requires fresh affected tests, source review and retest on the new exact revision.

A5 general visual acceptance is **OWNER_REPORTED** (2026-12-07 IST); the owner requests Ready for Review after policy verification. The per-scenario matrix remains NOT_RUN by this reviewer until detailed device evidence is supplied; the owner report does not establish which rows, platforms or exact SHA were exercised. Ready for Review is permitted with these documented limitations; keep Issue #28 open, retain applicable detailed native checks and formal review as merge gates. Project #3 intended In Review remains PENDING_SYNC because the canonical item cannot be read or updated here. Reconcile actual board state and review threads before handoff; code-owner review policy and separate owner merge authorization still apply. Installed APK/IPA, Codespace-off launch and native OTA are distinct gates in [native preview acceptance](../NATIVE-PREVIEW-ACCEPTANCE.md); this UI matrix does not satisfy them.

## Review-readiness evidence (2026-12-07)

The latest pre-handoff documentation-only candidate `ef5891a0bb657f0f45fc89de52fce21868c2fd01` was verified in [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47815652521/job/146617041385): all 472 tests passed, Expo SDK, TypeScript and both bundles passed. [Fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47815652508), [trusted runner](https://github.com/im-tnyx/TK-Money/actions/runs/47815643392) and required App checks [attribution](https://github.com/im-tnyx/TK-Money/runs/146617576028) and [integrity](https://github.com/im-tnyx/TK-Money/runs/146617596978) succeeded. Targeted policy self-review found no new blocking issue; formal review has not been submitted. This acceptance-record edit is documentation only and needs its own fresh CI evidence. No source runtime change, new account limit or financial contract is introduced.

## Owner follow-up: Calendar swipe (2026-12-07 IST)

The owner reports the rest of the checklist is satisfactory and identifies VR08 smoothness as the only remaining observed UI issue. Record general owner-reported acceptance of unaffected scenarios, not independent platform-specific results; exact device/OS and tested SHA were not supplied. This focused correction coordinates the changing navigation labels and grid on one normalized track with stable page identity. The prior revision `d358c2d53f56c67fb8130c93cadfa5d2b2e522fd` passed all 472 theme/preview tests and both bundles; the new revision requires fresh CI and exact-device VR08 retest before merge. All prior independent-review and separate merge-authorization gates remain. No unrelated runtime, financial, token, persistence or protected-file changes.

### VR08 year-label follow-up

Owner reports Year sometimes disappears during Date-mode swipe and should change only at the December/January boundary. The prior `cee62655c31bc06a9e21390770c3be0bc236415e` mobile run failed a stale source assertion for the shared DateChoiceGrid after the previous track refactor; this correction updates that assertion and adds span/interpolation tests for every month, both rollover directions, reversal and RTL. Keep unaffected owner-reported acceptance; exact device retest of VR08 and fresh CI remain required.
