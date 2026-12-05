# Feature architecture

Follow the [dumb screen contract](../../docs/architecture/FOUNDATION.md#dumb-screen-contract) and [theme layout contract](../shared/theme/README.md#horizontal-layout-contract).

Keep feature modules together. A nontrivial feature follows this pattern:

- `*-screen.tsx`: presentational view receiving state and callbacks, rendering shared theme roles and UI components.
- `use-*.ts`: feature controller for state, lifecycle, navigation and orchestration.
- Pure TypeScript rules: deterministic decisions and validation; finance rules belong in the domain layer.
- `src/app/`: thin Expo Router composition of controllers and screens. Nested reusable UI can use a container or a dedicated lifecycle hook.

Use existing providers, data repositories and platform adapters. Never call storage, execute business workflows or implement navigation policy inside a screen. Render-only conditions, theme reads, event forwarding and styling are allowed. Do not add controller layers to static screens or placeholder routes without a concrete need.

Settings is the working example: More and App Settings receive controller props; Appearance Options receives a derived option view model. The scaffold hook owns scroll and backdrop lifecycle. Changes to rules require focused behavior tests; new screen views must also respect the source-level boundary check in `tests/preview/dumb-screen-boundary.test.mjs`.
