# Persistent tab shell (2026-12-10 IST)

- Status: Review candidate; exact-head Mobile CI and physical Android/iOS acceptance pending.
- Scope approval: owner requested one Top Bar and one Bottom Navigation across all bottom tabs on existing [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31).
- Implementation: ChatGPT; coordinating owner: repository owner. Branch: `feat/finance-domain-foundation`; baseline `166cb0adfdd2ed42de24b8b3eb9d8f0028312b0b`. GitHub-only source inspection; local checkout and declared locked toolchain unavailable.
- Baseline: [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48554280086) and [Attribution fixture](https://github.com/im-tnyx/TK-Money/actions/runs/48554279979) both completed successfully.

## Scope and decisions

Keep the existing JS Tabs navigator, its one BottomNavigation, and existing tab route identities, animation policy and state. Mount one existing TopBar outside animated scenes via TabToolbarProvider within TabsLayout's existing BackdropTargetProvider. The focused scene publishes committed title, Back and right-action metadata; the host retains its visual snapshot during handoff but invalidates stale callbacks on blur or replacement. Primary tab and nested More settings scenes use the host; standalone detail/editor and isolated scaffolds without the provider retain their existing local toolbar. Keep existing 50dp tokens, content clearance, safe areas, Solid/Liquid material, focused Android backdrop, scroll/refresh, sheet overlays and action handlers. No changes to finance, storage, native selection, dependencies, protected workflows, Metro, identity or signing.

The scope is limited to tabs layout, shared scaffold, two toolbar ownership modules, two existing preview tests, one pure ownership test and this brief. The current C8d task pointer and existing native diagnostic work remain untouched.

## Validation and review

- Added focused source contracts and pure ownership cases: one persistent TopBar, no route-key remount, local standalone fallback, late old-owner release, unfocused updates, old action invalidation, disabled action and refocus. Record validation separately against the exact candidate. Exact-head locked CI, independent review and actual Android/iOS Expo Go and standalone APK checks remain required.
- Device check: switch all four tabs rapidly in Solid and Liquid; confirm chrome remains stationary, titles/actions update, content alone animates, Account/Manage Add and nested More Back remain guarded, scroll/refresh and sheets work, and Add/Detail standalone bars remain independent. Check Android target handoff and iOS material, safe areas, reduced motion and accessibility.
- Project #3: PENDING_SYNC; current board status unavailable via connector, no board write or metadata inference. Intended handoff of this slice is In Review subject to CI/device checks; do not alter the native activation task or mark it Done. Existing PR/security/activation gates remain unchanged.
- No main write, merge, new PR, new branch or protection changes.

## Exact-head CI regression correction (2026-12-10 IST)

Owner authorized the focused correction on existing Draft PR #31. Verified remote HEAD `ac251a3cad8d4670881415c2bb83d95b48a5a579` on `feat/finance-domain-foundation`; local checkout/working-tree and locked toolchain execution unavailable in this connector-only session. Agent: ChatGPT, continuing the existing tab-shell slice. [Failed mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48590647134/job/149309281544): theme 273/273, domain 282/282, data 855/855, preview 528/529. The sole failed keyboard integration source assertion expected an unconditional local TopBar after ScrollBackdrop, superseded by the intended conditional standalone fallback in the persistent tab shell. Preserve all prior residual inset, focus, scroll, accessibility and overlay checks. Replace only that stale assertion with explicit tab/settings eligibility, conditional local TopBar placement and null-store/boolean fallback assertions. No runtime source change.

Focused in-memory execution of the exact four keyboard source-contract test bodies against seven files from the verified baseline with equivalent read/assert adapters reproduced the original 3/4 result; corrected candidate 4/4 PASS. Three negative source mutations (editor eligible, local fallback suppressed, eligibility ignored) were independently rejected. These are source checks, not a locked npm suite or device evidence. Fresh exact-head Mobile CI pending; physical Android/iOS acceptance and all C8d activation/advisory/Integrity Guard gates remain unchanged. Scope: this brief and `tests/preview/editor-keyboard-integration.test.mjs` only. Project #3 PENDING_SYNC (board capability unavailable); intended slice In Review after CI, no native task pointer or board mutation. No main write, merge, new PR, dependency/workflow/protection change or activation.
