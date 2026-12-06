# Expo foundation boundaries

TK Money uses Expo Router with routes under `src/app/` and the `expo-router/entry` package entry. Routes compose screens and navigation. On launch the Tanik splash waits for saved appearance preferences, the selected font's bounded loading result and its 1.2 second interval, then replaces itself with Transactions. Remaining custom faces preload after startup; runtime font switches retain the applied family until the selected faces and preference write succeed. See the [font lifecycle contract](../../src/shared/theme/README.md#seamless-typography-switching). The tab group owns Transactions, Stats, Account, and More. More's nested Stack owns the More hub, Account Groups, Manage Accounts preview, App settings, Main Currency, Sub Currency and saved Sub Currency Detail while keeping the bottom tab bar visible. More presents Account Groups and Manage Accounts together in the Accounts card above the existing Currency and Settings sections. App settings contains the existing Theme and Surface style card, Accent color and Font card, and Haptic feedback card. Appearance rows retain their own modal bottom sheets. The standalone `/home` route is available for future reuse. The effective Expo slug is `tanik`, supplied by [the Expo project configuration](../../config/expo-project.json) through `app.config.js`.

The More Stack uses the existing Reduce Motion adapter to suppress its route transition when requested; otherwise it retains the platform's default animation and back gesture. The More hub shows the grouped Currency card above App settings and shares one navigation gate for both. The Sub Currency list reuses the gate for details. Each gate resets on focus, preventing duplicate route pushes from rapid taps. An open appearance sheet dismisses before route removal, and an in-progress preference write blocks that dismissal until it settles.

`src/platform/` owns adapters to device APIs. The current adapters cover system status bar, Reduce Motion, blur capability/Reduce Transparency, and haptic feedback; the root layout composes the applicable providers. Future file sharing, export, notifications, and other native capabilities belong here when implemented and verified on Android, iOS, and the supported Expo Go version. Local financial persistence belongs behind `src/data/sqlite/`, rather than in a second platform storage wrapper.

The current foundation persists only non-sensitive appearance, haptic feedback and currency display preferences in AsyncStorage. It stores no financial records. **More → App settings → Appearance** exposes System, Light, and Dark themes alongside Solid and Liquid surfaces, accent colors, and System/Inter/Nunito fonts. Interaction retains the saved Haptic feedback control. In Liquid mode, each focused More or App settings route owns its scrolling backdrop target; a route clears only its own target on blur. Both routes keep top and bottom scroll padding so content stays reachable. Standard screen and bottom-sheet content use the shared 16 dp horizontal gutter inside device safe areas, and card rows use a separate 16 dp internal inset. The TopBar action inset aliases the screen token. Future content screens must follow the [horizontal layout contract](../../src/shared/theme/README.md#horizontal-layout-contract); full-width surfaces and center-only startup views remain edge-to-edge. The theme resolves semantic colors centrally and uses the matching status-bar foreground. The native splash has matching light and dark backgrounds. Expo Go renders the in-app Tanik splash before Transactions. See [theme guidance](../../src/shared/theme/README.md).

## Currency display preference boundary

[Currency preferences](CURRENCY-PREFERENCES.md) are app-wide, offline display choices. The root composes a single CurrencyProvider independently of ThemeProvider. Validation, transitions, preview formatting and single-flight persistence orchestration live in `src/shared/currency/`; AsyncStorage access lives in `src/data/preferences/currency-preference.ts`. Currency screens compose SettingsScaffold, SurfaceBackground and TopBar. The Main, Sub list and valid saved Sub detail screens use optional right actions (Change, Add and Delete respectively). Selectors follow the existing appearance sheet pattern.

Currency display choices do not authorize ledger posting currencies or change monetary storage precision. The owner-approved exception is a read-only public reference quote in the saved Sub list and detail, fetched through `src/data/market/fx-reference-rates.ts` by a shared focused controller hook. No financial conversion, polling or persistent quote cache. Preferences remain offline; future finance contracts remain in `src/domain/money/`.

## Account setup preview boundary

The Account tab renders the shared TopBar with an Add action. A controller gates duplicate pushes to the root `/add-account` route outside the tab group. The editor owns a mount-scoped session, initially opens the Account Group picker, and supports independent raw Cash, Bank and Wallet drafts. Bank also has a local name/type payment-mode editor with independent IDs, per-type limits (3 Debit Card, 3 UPI, 1 Cheque, 1 Internet Banking), add/edit/remove, Apply/Cancel and guarded modal dismissal. These are nicknames, not credentials or actual account links; the same editor sheet host renders either group options or payment-mode fields. Wallet reuses the same Account Name and Opening Amount form as Cash, with independent draft currency; it has no provider/type selector, linked bank, or payment-mode editor. Credit Card restores the owner-supplied reference card: Name, Current Available Limit and Total Credit Limit aligned with a left icon/currency column, larger numeric inputs, and Billing Cycle Start Date and Payment Due Date displaying a large two-digit day followed by 'of every month'. The raw temporary availableLimit is distinct from outstanding debt; no conversion or calculation is performed. Both limits share one configured display currency; changing/removing it clears both raw amounts. Currency choices stay on Total Credit Limit in a separate aligned row when multiple choices exist. The day-of-month choices remain 01–31 (defaults 01 and 15) in the same guarded sheet. Previously scoped disabled Payment From and Auto Pay placeholders remain outside the main card, since the reference crop does not establish content below it. No payment source, actual billing schedule, credit validation or financial write is implemented. The reference field variant is opt-in for Credit Card only; other form geometry remains unchanged. Loan is Borrowed-only by owner decision: Loan Name, Loan Amount, optional EMI Amount, First EMI Date (local civil date, defaults to device-local today), expandable More Details with optional Processing Fees and Interest Rate. No direction selector or alternative loan draft. The Loan uses one configured currency, clearing all three raw monetary inputs on change/removal. Date selection uses the existing sheet with Gregorian month/year navigation, valid days and cancel without applying. No repayment schedule, interest calculation or financial posting. Investment is enabled with an independent Account Name, Amount, Start Date (device-local today initially) and optional raw Tenure in Months (zero to three ASCII digits). Loan and Investment share one group-owned civil-date picker with session-wide keys; stale month choices cannot apply, and cancel preserves dates. Currency change/removal clears only Investment amount, not date/name/tenure. No funding, maturity, return calculation or investment provider. All six groups are now enabled as transient previews. The shared currency provider supplies configured display units; a changed or removed selection clears the draft amount without conversion. Each monetary edit carries its originating currency and is accepted only if it matches the reconciled draft unit; changing the unit remounts the amount input. Account Group, both Credit Card dates, Loan First EMI Date/More Details and Investment Start Date share a stateless disclosure indicator: collapsed right (mirrored in RTL), expanded down, driven only by the active owning picker or expanded section. Screen readers receive the same expanded state. The shared TopBar always renders the disabled Save check for Add Account using its circular icon affordance, full parent opacity and theme secondary foreground; disabled presses cannot trigger haptics or actions. Save remains disabled, closing discards the session, and no financial record or database is created. The route uses the existing root transition policy and the editor uses shared layout, appearance and accessibility roles. See [Issue #28](https://github.com/im-tnyx/TK-Money/issues/28); broader finance work remains [Issue #10](https://github.com/im-tnyx/TK-Money/issues/10).

Account Groups at `/(tabs)/more/account-groups` displays the same six built-in templates as Add Account, including Borrowed-only Loan. The Show Descriptions setting defaults off and is a non-sensitive local display preference under `account-group-descriptions-v1`, backed by the existing AsyncStorage adapter in `src/data/preferences/account-group-display.ts`. The lazy shared controller hydrates on catalogue entry, rejects writes on read/encoding failure or stale/overlapping state, and commits UI changes only after a successful write. This preference affects the catalogue only. Custom display labels are separate local preferences under `account-group-custom-labels-v1` (version 1, monotonic nextId, up to five labels). Names are normalized, limited to 20 string code units, reject control/format characters and case-insensitive collisions with built-ins/custom labels. Only custom rows support Add, Rename and shared SwipeDeleteRow with 60% long-swipe confirmation; stable IDs are never renumbered. The controller serializes writes and keeps previous committed groups on read/write failure; editor keys prevent stale actions. Neither descriptions nor custom labels change the Add Account picker. Visibility/order editing, financial group mapping and account persistence remain excluded.

The Manage Accounts preview is a separate nested More route at `/(tabs)/more/manage-accounts`, not an Add Account editor or financial account list. It reuses SettingsScaffold, the existing navigation gate, shared TopBar and Reduce Motion transition policy; Back returns through the stack with a More hub fallback. The screen states that account management is unavailable and setup is a preview, without claiming a saved-account count or presenting fake records. Actual management, default accounts, edit/delete/reorder, persistence and ledger behavior require a separate approved contract.

Standalone actions use the reusable `Button` in `src/shared/ui/button.tsx` with filled/outline/ghost variants, semantic tones, width, size, icon content and disabled/loading accessibility. Pure appearance and width rules live in `button-appearance.ts`; geometry and states use central `buttonTokens` in `tokens.ts`, with pill radius aliased from `radius.full` and physical `size.dp999`. All variants and widths share that shape, without a caller radius override. Card radius stays unchanged; owner-approved Button size tokens are now compact 36/40/46 dp nominal visual heights inside independent 44/44/46 dp minimum touch targets. Text may expand for accessibility. Custom Group sheet and shared TopBar reuse Button; the constrained toolbar presentation preserves original 36 dp visual size, 20 dp icons, larger slots and themed surface. TopBar retains glyphs, title/slot composition and its existing Haptic callbacks. Radio/selection rows, swipe and backdrop controls remain specialized; no global Pressable replacement. Theme and selected font remain centrally owned. See [shared action buttons](../../src/shared/theme/README.md#shared-action-buttons).

The shared theme token hierarchy is organized under `src/shared/theme/tokens/`: primitive exact values, foundation palette/geometry, semantic color resolution, typography scales/roles and proven reusable component contracts. The existing `tokens.ts`, `primitives.ts` and `palette.ts` entry points remain stable facades; runtime ThemeProvider and feature imports are unchanged. Lower-level modules never import the provider or root barrels. Preserve current resolved colors, geometry, typography and behavior; new roles require actual reusable evidence. See [token ownership](../../src/shared/theme/README.md#token-ownership-and-public-entry-points).

Editable text fields use the controlled `InputField` in `src/shared/ui/input-field.tsx` with canonical `inputTokens`, preserving plain, outline and soft-outline native geometries, selected-font and reference financial-font roles, disabled accessibility and native input options. The account wrappers, Loan rate, Investment tenure, Bank nickname and Custom Group name adopt it without changing draft/controller contracts, currency/editor remount keys or value validation. Input roles are separate from Button size tokens; selection rows and suffixes are composed by their feature owners. See [shared input fields](../../src/shared/theme/README.md#shared-input-fields).

## Dumb screen contract

Feature screens are presentation-only. Expo Router route modules compose screens with their feature controller hooks; reusable stateful UI may use a dedicated presentation hook. Apply the following boundary to new and modified features.

- Screen/view components render props, semantic theme tokens, styles, accessibility state and callbacks. Render-only conditionals, lists, theme reads and local geometry are allowed. Do not implement business decisions, asynchronous writes, navigation policy, timers, effects, storage access or error recovery in screens.
- Feature controller hooks (`use-*.ts`) own state, lifecycle, navigation actions, view-model derivation, orchestration and error handling. Keep native interaction details in the relevant platform or UI lifecycle adapter. Route composition does not implement workflows.
- Pure rules live in testable TypeScript modules. Finance rules belong in `src/domain/`; persistence belongs behind `src/data/`; shared providers own app-wide preference state. Controllers call these existing interfaces rather than duplicating them.
- Do not create speculative layers or empty folders for simple render-only screens. Use a controller when there is real orchestration. Keep screen styling aligned with the [theme layout contract](../../src/shared/theme/README.md#horizontal-layout-contract).

The current settings feature is the reference: `MoreRoute` composes `MoreScreen` with `useMoreScreen`; `AppSettingsRoute` composes `AppSettingsScreen` and `AppearanceSheet` with `useAppSettings`. `AppearanceOptionsContainer` supplies the option view model from `useAppearanceOptions`. `settings-navigation.ts` and `appearance-selection.ts` own pure interaction rules; `use-settings-scaffold.ts` owns elastic scrolling and backdrop lifecycle; `use-font-status-notice.ts` owns retry presentation state. The existing ThemeProvider delegates font loading, caching and atomic commits to `font-load-state.ts`; the settings controller displays the applied family and the picker controller snapshots previews per open sheet. Startup orchestration lives in `features/splash/use-launch.ts`; the tab layout schedules the idle preload. Platform and data contracts are unchanged.

Add pure behavior tests for new rules and keep the focused screen-boundary regression test in `tests/preview/dumb-screen-boundary.test.mjs` aligned when adding feature screens. This check guards common source-level violations; it does not replace design review or runtime tests. See [feature guidance](../../src/features/README.md).

## Approved folder plan

`Now` means the module exists in the current implementation; later finance modules are not implemented. Later entries are destinations for their named milestone, not empty directories to create in advance.

```text
TK-Money/
├── src/
│   ├── app/                         Now: launch, tab and settings routes
│   ├── features/
│   │   ├── splash/                  Now: Tanik launch screen
│   │   ├── home/                    Now: home screen with centered Tanik title
│   │   ├── accounts/                02: account UI and actions
│   │   ├── transactions/            02: transaction UI and actions
│   │   ├── budgets/                 03: budget UI and actions
│   │   ├── reports/                 03: report UI and actions
│   │   ├── loans/                   04: loan UI and actions
│   │   ├── settings/                Now: More, App settings, controllers and appearance sheets
│   │   └── currency/                Now: currency display settings screens and controllers
│   ├── domain/
│   │   ├── money/                   02: minor units, currency precision, rounding
│   │   ├── ledger/                  02: entries, balances, transfer invariants
│   │   ├── budgets/                 03: budget calculations
│   │   ├── reports/                 03: cash-flow calculations
│   │   └── loans/                   04: EMI schedules and simulations
│   ├── data/
│   │   ├── preferences/             Now: local appearance, haptic and currency display preferences
│   │   └── sqlite/                  02: migrations and repositories
│   ├── platform/                    Now: status bar, accessibility, blur and haptics
│   └── shared/
│       ├── README.md                Now: shared ownership rules
│       ├── assets/                  Now: pinned font and icon provenance/licenses
│       ├── theme/                   Now: tokens, mode, font lifecycle, provider
│       ├── currency/                Now: display-only catalog, provider, validation and formatter
│       └── ui/                      Now: reusable presentation, top and bottom bars
├── tests/                           Now: theme and preview; later domain/data/feature tests
├── docs/architecture/               Now: approved boundaries and data contracts
├── .ai/                             Now: task context and finance rules
├── .github/workflows/               Now: mobile checks
├── AGENTS.md
├── SECURITY.md
├── config/expo-project.json         Public Expo project identity and native app identifiers
├── app.json
├── package.json
└── tsconfig.json
```

The shared theme follows the Tio-Money separation of physical values, semantic tokens, mode resolution, and provider state. Add `shared/i18n/`, reusable assets, and component tokens when their first feature needs them. Expo Router owns navigation in `src/app/`; finance currency rules belong in `src/domain/money/`. Add new device adapters in `src/platform/` when the corresponding capability is implemented.

The current foundation has no finance persistence implementation. Build the next slices when their contracts are approved and tested:

| Milestone | Modules and boundary |
| --- | --- |
| 02 · Core ledger | `src/domain/money/` for integer minor units, currency precision, and rounding; `src/domain/ledger/` for posted entries, derived balances, and transfer invariants; `src/data/sqlite/` for migrations and atomic writes; `src/features/accounts/` and `src/features/transactions/` for screens and actions. |
| 03 · Spending insights | `src/domain/budgets/` and `src/domain/reports/` for budget totals and cash-flow math; corresponding feature modules for UI and actions. |
| 04 · Loan planning | `src/domain/loans/` for EMI schedules and prepayment simulations; `src/features/loans/` for UI and actions. |

Domain finance code is pure TypeScript and runs in Node tests without React Native. Features orchestrate actions using domain contracts and storage interfaces. SQLite implements transaction-safe persistence. A same-currency transfer must write both entries atomically and retain posted entry history. Financial records stay on-device for approved offline flows.

Add preferences, FX data, device capabilities, and security-sensitive flows only with the relevant approved data, privacy, and recovery decisions. Keep product and design documents alongside the decisions they describe. See [repository instructions](../../AGENTS.md) and [finance rules](../../.ai/core/finance.md).
