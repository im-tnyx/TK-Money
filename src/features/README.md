# Feature architecture

Follow the [dumb screen contract](../../docs/architecture/FOUNDATION.md#dumb-screen-contract) and [theme layout contract](../shared/theme/README.md#horizontal-layout-contract).

Keep feature modules together. A nontrivial feature follows this pattern:

- `*-screen.tsx`: presentational view receiving state and callbacks, rendering shared theme roles and UI components.
- `use-*.ts`: feature controller for state, lifecycle, navigation and orchestration.
- Pure TypeScript rules: deterministic decisions and validation; finance rules belong in the domain layer.
- `src/app/`: thin Expo Router composition of controllers and screens. Nested reusable UI can use a container or a dedicated lifecycle hook.

Use existing providers, data repositories and platform adapters. Never call storage, execute business workflows or implement navigation policy inside a screen. Render-only conditions, theme reads, event forwarding and styling are allowed. Do not add controller layers to static screens or placeholder routes without a concrete need.

Settings is the working example: More and App Settings receive controller props; Appearance Options receives a derived option view model. The settings scaffold hook owns elastic scroll state. The shared ScreenScaffold owns the full-width focused scene canvas, bar placement and safe areas for the static tab, settings and editor profiles, and scroll geometry for settings/editor. All primary tab routes use it directly or through SettingsScaffold; no feature-local TopBar or navigator header may replace that contract. Changes to rules require focused behavior tests; new screen views must also respect the source-level boundary check in `tests/preview/dumb-screen-boundary.test.mjs`.

## Design system enforcement

- Follow the [Design System Contract](../shared/theme/README.md#design-system-contract): reuse existing shared components first, then semantic/component tokens, then exact public primitives. Do not recreate shared material, backdrop, border, radius, typography, button/input states, native modal or blur behavior in feature views.
- Visual literals belong to canonical token owners. Preserve approved geometry; do not introduce per-screen token bags or arbitrary style escape hatches. Structural layout, measured geometry, documented platform constants, icon path data, and domain/interaction rules remain distinct from visual design values.
- Run `npm run preview:test` including `tests/preview/design-system-boundary.test.mjs`. The previous native scene and local selection-material exceptions have been eliminated; use ScreenScaffold, OptionRow and SelectionModeSurface. The guard checks `.ts` and `.tsx`, bounded same-file const aliases and constant expressions, computed/shorthand visual properties, and governed native module import/re-export boundaries. Use named runtime imports from React Native and Expo Blur; type-only imports are allowed. Review imported or mutable aliases, dynamic style expressions and specialized controls that static checks cannot prove. Any new exception requires explicit justification and owner approval.
- For shared UI changes, validate affected consumers under Light/Dark/System, Solid/Liquid, Android native and fallback paths, iOS Reduce Transparency, larger fonts, RTL and relevant keyboard/gesture states. Record actual device coverage separately; passing CI is not visual acceptance.
- The protected repository-wide [AGENTS.md](../../AGENTS.md) and the existing [attribution guard policy](../../docs/commit-attribution-guard.md#changes-to-protected-files) are unchanged by the design-system rules. Follow the existing review and authorization process for any legitimate future protected-file change.
