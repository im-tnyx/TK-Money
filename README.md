<h1 align="center">TK Money</h1>

<p align="center"><strong>Offline-first personal finance for Android and iOS</strong></p>

<p align="center">
  <img src="https://img.shields.io/badge/React%20Native-20232A?style=flat-square&amp;logo=react&amp;logoColor=61DAFB" alt="React Native">
  <img src="https://img.shields.io/badge/Expo%20Go-000020?style=flat-square&amp;logo=expo&amp;logoColor=white" alt="Expo Go">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&amp;logo=typescript&amp;logoColor=white" alt="TypeScript">
</p>

<p align="center">
  <a href="#project-vision">Vision</a> ·
  <a href="#feature-highlights">Features</a> ·
  <a href="#architecture-overview">Architecture</a> ·
  <a href="#development-roadmap">Roadmap</a> ·
  <a href="#expo-go-development">Expo Go</a>
</p>

> [!NOTE]
> **Project status · Navigation and appearance.** The Tanik splash fades into Transactions. The bottom bar also opens Stats, Account, and More. More has an **App settings** card that opens the existing Theme, Surface style (Solid or Liquid), Accent color, Font and Haptic controls on a dedicated screen. The linked Expo project is `@tnyx-23/tanik`. The owner previously reported acceptable navigation and appearance on Android and iPhone, but subsequently reported a Light/Liquid bottom navigation rectangular patch on Transactions (also subtler in Dark) after PR #29. Device verification of the shared navigation correction and installed-native-app acceptance remain separate and pending. The features and architecture below describe the intended app.

## Project vision

TK Money will bring account balances, daily spending, and loan commitments into one app. You’ll be able to trace an account balance back to its transactions, see how much of a monthly budget remains, and estimate how an extra loan payment could affect interest and the payoff date.

Financial records will live on the device so everyday workflows work without an internet connection or a sign-in.

## Feature highlights

| Area | Planned workflow |
| :--- | :--- |
| **Accounts** | View balances and activity across cash, bank, and other accounts. |
| **Transactions** | Record income and expenses, move money between accounts, and review transaction history. |
| **Categories & budgets** | Group transactions, set monthly spending limits, and see the amount remaining. |
| **Loans & EMIs** | See installment schedules, split payments into principal and interest, and estimate the effect of prepayments. |
| **Reports** | Review spending by category and compare income, expenses, and cash flow over time. |

## Architecture overview

| Layer | Responsibility |
| :--- | :--- |
| **App** | React Native screens and navigation shared across Android and iOS. |
| **Finance** | TypeScript rules for ledger entries, balances, budget totals, and loan schedules. |
| **Data** | On-device storage for accounts, transactions, budgets, and loan records. |

- **Ledger-first balances.** Derive balances from recorded entries. Save both sides of a transfer together and keep transfers out of income and expense totals.
- **Consistent calculations.** Define currency precision and rounding rules in the finance layer. Test loan schedules and payoff estimates with known inputs.
- **Dumb screens.** Feature views render state and callbacks; controller hooks own orchestration and pure domain modules own business rules. Follow the [architecture contract](docs/architecture/FOUNDATION.md#dumb-screen-contract).
- **Seamless typography switching.** System, Inter and Nunito retain the applied family while a new choice loads; the new family is applied only after persistence succeeds. Remaining faces preload after startup and reuse a session cache. See the [font lifecycle contract](src/shared/theme/README.md#seamless-typography-switching).
- **Shared layout.** Standard screen and bottom-sheet content use a 16 dp horizontal gutter inside device safe areas; card content uses a separate 16 dp inset. See the [theme layout contract](src/shared/theme/README.md#horizontal-layout-contract).
- **Expo Go compatibility.** Choose dependencies supported by the project’s Expo SDK and verify core flows on Android and iOS.

## Design system contribution rules

Use the existing shared UI component before introducing a local implementation. All visual colors, spacing, radii, borders, typography, icon metrics and component geometry must resolve through the governed theme tokens. Card, BottomSheet, PopupMenu, TopBar and Bottom Navigation own their material, shape and behavior; features provide content and callbacks, not competing surface or blur rules. Do not use raw visual literals, duplicate native Modal/TextInput/BlurView hosts, or create one-off component variants to bypass a shared contract. Structural layout (zero, flex, percentages, measured geometry), documented platform constants, icon path data and domain values are not design-token violations.

All primary tabs use the shared ScreenScaffold for their TopBar, real scene canvas and content safe areas; the tab navigator owns exactly one BottomNavigation. Keep its material full-width through the bottom inset, with transparent item backgrounds and no competing navigator shadow or per-route opaque background. Verify the Liquid path when switching between empty and populated scenes. Do not introduce a feature-local header or independently register a backdrop.

Follow the [Design System Contract](src/shared/theme/README.md#design-system-contract) and [feature architecture rules](src/features/README.md#design-system-enforcement). The architecture guard runs under the existing `npm run preview:test` CI step. It catches direct and statically resolvable same-file visual literals in `.ts`/`.tsx` and governed native host import violations, including namespace/default value imports. It does not prove all imported or runtime values; code review and actual Android/iOS visual checks remain required. Do not claim a shared surface is visually accepted from TypeScript or bundle success alone.

## Development roadmap

| Milestone | Scope | Status |
| :--- | :--- | :--- |
| **01 · Expo foundation** | Scaffold the TypeScript app and verify that it opens in Expo Go on both platforms. | Scaffold added. Owner-reported visual acceptance on both phones; detailed runtime and native-build checks pending. |
| **02 · Core ledger** | Add local storage, accounts, transaction entry, transfers, and history. | Planned |
| **03 · Spending insights** | Add categories, monthly budgets, spending breakdowns, and cash-flow reports. | Planned |
| **04 · Loan planning** | Add EMI schedules, principal and interest tracking, and prepayment estimates. | Planned |

## Expo Go development

Use Node.js 24 (24.3.0 or newer in the 24.x line), npm, and an Expo Go release compatible with Expo SDK 58. Use [Expo Go's download page](https://expo.dev/go) to check availability for your platform.

Configure the three public Expo identity variables in `.env.local` before starting; see [Expo configuration](docs/EXPO-CONFIGURATION.md) for GitHub, Codespaces and EAS setup.

```bash
npm ci
npm start
```

Before opening the project on a physical iPhone, run `npx expo login` on your development machine and sign in to the same Expo account in Expo Go on the phone. Use `npx expo whoami` to check the CLI account. This is an Expo Go development requirement, not a TK Money app sign-in. See [Expo Go sign-in troubleshooting](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/). Android devices and the iOS Simulator do not require this physical-iPhone sign-in step.

Put your development machine and phone on the same local network. On Android, scan the terminal QR code from Expo Go. On iOS, scan it with Camera and open the link in Expo Go. If the devices use different networks, run `npm start -- --tunnel` and keep the development server running. Both devices need internet access. Confirm that the Tanik splash opens Transactions and that the bottom bar switches between all four tabs. On **More**, open App settings with rapid taps and confirm only one screen opens. Try each Appearance bottom sheet, Done, Android Back, the top-bar Back button and backdrop dismissal; Back should dismiss an open sheet before leaving App settings and wait for an in-progress preference save. Switch tabs and return to More; reopen the app to verify saved choices, and change device appearance while System is selected. Compare transitions with Reduce Motion on and off, Android elastic scrolling, and larger accessibility text. Reload after editing `src/app/index.tsx`. For a running Android emulator or iOS Simulator, use `npm run android` or `npm run ios`. iOS Simulator requires macOS and Xcode.

For the four preview options, see the [Expo preview guide](docs/EXPO-PREVIEW.md). For device checks on installed Android and iOS builds, see [native preview acceptance](docs/NATIVE-PREVIEW-ACCEPTANCE.md).

### Validation

```bash
npm ci
CI=true npx --no-install expo install --check
npm run typecheck
npm run test:theme
npm run preview:test
npx --no-install expo export --platform android --platform ios
git diff --check
```

[Expo mobile checks](.github/workflows/mobile.yml) run the dependency, compatibility, TypeScript, theme, preview and bundle checks when pull requests to `main` are opened, updated, reopened or retargeted, and on pushes to `main`. Title or description edits alone skip the mobile job. The export explicitly requires both Android and iOS; removing either from the Expo config fails validation. Validate changed documentation links and whitespace locally, retaining exact upstream license bytes when applicable. Use Expo Go on each platform to verify runtime behavior; a successful export is not native installation or device acceptance.

The foundation has no sign-in and stores no financial records. Routes live in `src/app/`, theme roles and reusable presentation in `src/shared/`, appearance preference in `src/data/preferences/`, and device integrations in `src/platform/`. See the [foundation boundaries](docs/architecture/FOUNDATION.md) and [security policy](SECURITY.md).
