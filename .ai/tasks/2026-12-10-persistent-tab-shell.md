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
