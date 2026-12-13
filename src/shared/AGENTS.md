# Shared UI and preference instructions

Scope: `src/shared/` and descendants. Inherit [root agent instructions](../../AGENTS.md). Shared changes affect multiple features; inspect consumers and record coordinated ownership before changing public contracts.

## Shared ownership

- Follow [shared foundation](README.md), [token ownership](theme/README.md#token-ownership-and-public-entry-points) and [design system contract](theme/README.md#design-system-contract). Reuse existing shared components first, semantic/component roles second, exact public primitives third. Introduce a new abstraction or role only for an evidenced reusable contract.
- Preserve stable public token entry points and lower-level dependency direction. Physical values have one canonical owner; do not introduce per-screen token bags, duplicated raw colors, visual dimensions or alternate material policies. Distinguish structural values, measurements, glyph geometry and interaction/domain rules from visual tokens. Preserve rendered geometry unless explicitly approved.
- Respect [horizontal layout](theme/README.md#horizontal-layout-contract): screen, sheet, card and TopBar use their separate semantic roles (currently 16dp); each safe-area edge is handled once at its actual owner. Do not add nested insets or arbitrary full-bleed exceptions.
- Shared UI owns reusable presentation, material, focus/backdrop, sheet/popup, toolbar and input/gesture lifecycles through existing contracts. Reuse Toggle/ToggleIndicator, ScreenScaffold and other existing components rather than parallel implementations. Feature controllers own action selection/confirmation and persistence orchestration; shared controls do not execute financial writes.
- Preserve [font switching](theme/README.md#seamless-typography-switching), preference hydration/recovery, and appearance resolution. Display-only currency formatting and preference transitions belong in shared/currency; actual preference storage and approved quote requests belong in data. No ledger or FX conversion rules in shared. Keep [font](assets/fonts/nunito/README.md) and [icon](assets/material-symbols/README.md) provenance/licenses when changing assets.

## Consumer validation

Use `npm run test:theme`, `npm run preview:test` (including design-system boundary), `npm run typecheck` and affected consumer tests. Check actual impacted screens and overlays across Light/Dark/System, Solid/Liquid, Android native/fallback, iOS Reduce Transparency, larger fonts, RTL, keyboard, gestures and accessibility where applicable. Preserve approved untouched layout, fonts, colors and interaction states; record same-state comparison and any owner-approved exception. Source/AST checks do not establish native rendering or complete absence of visual literals. Keep exact SHA and untested device coverage explicit per [workflow](../../.ai/core/workflow.md).
