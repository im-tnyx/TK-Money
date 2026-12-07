# Shared UI foundation

`shared/` contains app-wide presentation code used by more than one feature. The current Tanik foundation has the following shared modules:

- `theme/` owns appearance modes, semantic color tokens, typography, and shared layout roles. Physical values are defined once and resolved for Light or Dark. The provider follows the system setting by default and delegates [font lifecycle](theme/README.md#seamless-typography-switching) to the session font manager.
- `currency/` owns display-only currency preferences, catalog, pure validation, persistence orchestration and synthetic preview formatting. It formats synthetic examples and optional reference quotes for display only. It does not perform ledger or financial conversion arithmetic; external quote requests belong in `src/data/market/` and are orchestrated by the shared focused Sub list/detail controller hook.
- `ui/` owns reusable presentation components. Components read semantic roles from the theme; routes and features compose them. The shared swipe reveal policy, presentation hook and Delete row provide a controlled trailing action; feature controllers own selection, confirmation and writes. All binary On/Off controls share Toggle/ToggleIndicator and toggleTokens; feature code must not use a separate native Switch or duplicate track/thumb rendering.
- `assets/` holds bundled font faces, pinned SVG icon provenance and accompanying licenses. See [Nunito provenance](assets/fonts/nunito/README.md) and [Material Symbols provenance](assets/material-symbols/README.md).

Follow the Tio-Money pattern as the app grows: add reusable component tokens with the component that needs them. Add `i18n/`, additional shared assets, and generic UI error presentation when a concrete screen uses them. Keep Expo Router routes in `src/app/`, device adapters in `src/platform/`, stored preferences in `src/data/preferences/`, and money or ledger rules in `src/domain/`. A separate navigation layer or financial currency rules in `shared/` would split those contracts across folders. Display-only preferences do not authorize ledger rules.

All standard screen and bottom-sheet content follows the shared 16 dp horizontal gutter contract; use semantic tokens rather than per-feature constants. See [theme guidance](theme/README.md#horizontal-layout-contract) for the current public contract.
