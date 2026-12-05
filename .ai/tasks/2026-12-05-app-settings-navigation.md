# App settings navigation on More

| Field | Value |
| --- | --- |
| Status | Shared 16 dp horizontal layout contract and Back optical trial; earlier validation is historical; final-head CI, independent review and native acceptance pending |
| Objective | Move the existing More preferences to one dedicated App settings screen without changing their behavior |
| Implementation owner | Codex |
| Approval evidence | Owner requested the App settings hub on 2026-12-05 and explicitly chose the existing PR #6 branch after confirming that PR #6 remains open. This supersedes the earlier separate-PR and post-merge sequencing for this focused navigation change. |
| Branch / base SHA | `feat/bottom-navigation-appearance` / `615ee4e1c06c7fff7fa628a03cdd52bc9a691a23` |
| PR | Existing [PR #6](https://github.com/im-tnyx/TK-Money/pull/6) |

## Required context

- Current horizontal spacing contract: [shared theme guidance](../../src/shared/theme/README.md#horizontal-layout-contract). Earlier visual values in the follow-up history below are revision-specific.

- [Repository instructions](../../AGENTS.md), [navigation brief](2026-11-29-bottom-navigation-appearance.md), [More appearance brief](2026-12-02-more-appearance-sheets.md), [foundation architecture](../../docs/architecture/FOUNDATION.md), and [theme guidance](../../src/shared/theme/README.md).
- Preflight: PR #6 was open and unmerged at `615ee4e` with remote main at `bf83ecf`. Local working tree was clean on the existing PR branch. The owner's latest branch choice authorizes this focused addition to PR #6; no merge authorization was given.

## Scope and decisions

- More becomes one App settings navigation card with an SVG settings icon and chevron. The nested `src/app/(tabs)/more/` Stack owns `index` and `settings`, leaving the four-tab bar and shared providers in place.
- The App settings screen owns the existing Theme, Surface style, Accent color, Font, and Haptic controls, grouped in the same two Appearance cards and one Interaction card. Appearance sheets and preference providers remain shared, with unchanged storage keys and recovery behavior.
- A shared settings scroll scaffold retains the same safe-area padding, Liquid backdrop, 50 dp bars, Android elastic gesture and Reduce Motion behavior on both routes. Focused screens register their own Android blur target; an older screen can clear only its own target. Expo Router's removal prevention dismisses an open sheet before the nested screen is popped.
- No other settings, placeholders, finance contracts, storage migrations, dependencies, security policy, Actions workflow, preview allowlist or Ruleset changes are in scope.

## Validation and review

- Linux Node 24.22.3 on the working tree based on `615ee4e`: clean `npm ci`, offline Expo SDK compatibility metadata, TypeScript, 34/34 theme tests, 109/109 preview tests, Android/iOS Expo exports, changed Markdown links and whitespace checks passed. Online `expo install --check` could not reach the Expo catalog through this Cloud HTTP proxy (`Forbidden`); the offline metadata check passed with Expo's reliability warning. The route test uses Expo Router's route discovery to assert that `settings` is nested under More with the same four tabs. A focused target-ownership test verifies that an old More cleanup cannot clear App settings' blur target. No new package was installed.
- Code revision `071d901e3d487a5b57b0220244522aeb9396a06a` passed GitHub `TypeScript and mobile bundles`, `Commit attribution fixture tests`, and trusted `Attribution guard runner`. Both required checks, `Commit attribution guard` and `Attribution guard integrity`, passed on that revision from App ID `5032971`. A canceled earlier runner was superseded by a successful run after the PR description update; it is historical evidence, not a current blocker. Reverify on any subsequent documentation revision.
- Android/iPhone Expo Go acceptance remains separate: More → App settings → Back and system gesture/hardware Back; tab switching and return; sheet open/dismiss; every preference and relaunch persistence; Light/Dark and Solid/Liquid; safe-area scrolling, elastic gesture, blur target ownership, font retry and haptic recovery. No connected device or simulator was available at preflight.
- Self-review is not independent approval. Do not merge without separate owner authorization.

## Final independent reviewer remediation (2026-12-05)

- Reviewed clean PR head `7ef26dd86c92835767af2cba6b2cb9fad50790d2` against main `bf83ecf55fde0a587d4a1e7a6895db08d4203d2b`. The PR is open, Ready for review and mergeable; mobile bundle, attribution fixture and both App ID `5032971` checks passed on that reviewed head. The owner requested three P2 navigation fixes without changing the approved UI.
- The nested More Stack now uses the existing Reduce Motion adapter to select no route animation when enabled and the platform default otherwise. An App settings navigation gate admits one tap/push until More regains focus; it resets if navigation throws. The sheet-before-route and pending-write Back decisions are shared by the top bar and route-removal handler.
- Focused state tests cover rapid taps, haptic count, return focus, failed navigation retry, Back with an open sheet and pending save, and the Reduce Motion animation choice. Existing route-discovery and backdrop-ownership tests cover the nested tab route and stale target cleanup; native gesture, Modal and transition behavior still need Android/iPhone acceptance.
- The original [navigation brief](2026-11-29-bottom-navigation-appearance.md) and [More appearance brief](2026-12-02-more-appearance-sheets.md) now label initial Draft, More → Appearance, inline More rows and Tinted/Glass decisions as history. This brief describes current App settings behavior. No tasks are archived before merge.
- Linux Node 24.22.3: `npm_config_cache=/tmp/tk-money-npm-cache npm ci` installed 558 packages; `npm run typecheck`, `npm run test:theme` (38/38), `npm run preview:test` (109/109), and `EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 npx expo export --platform android --platform ios` passed on the remediation working tree based on `7ef26dd`. A restricted-network `npm ci` attempt failed registry access, and a network-enabled attempt found the default npm cache read-only; the temporary cache resolved both environment limits. `npx expo install --check` reached the Cloud HTTP proxy but received `Forbidden`; `EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 npx expo install --check` passed against bundled SDK metadata with its reliability warning. Seven changed Markdown files had 32 valid relative links, and the staged diff passed `git diff --check`. Export is not native-device acceptance.

## Handoff

Publish only to the existing PR #6 branch, inspect required checks, then stop for independent review and owner device acceptance.

## TopBar Back icon alignment follow-up (2026-12-05)

- Owner reported that the top-bar icon looked off-center and asked for its current size. The shared Back control uses a 48 dp side slot in a 50 dp content bar, a 40 dp circular background, and a 12×12 dp chevron with 2 dp strokes. Flex centers the circle; the rotated L-shaped chevron paints its visible stroke about 4 dp to the left of its layout box center (opposite in RTL). Added a direction-aware 4 dp optical offset to the chevron only. Circle, hit area, glyph size, bar height and approved colors remain unchanged.
- Linux Node 24.22.3 on the working tree based on `3459d49481167184588de300af2990c646b4306b`: `npm run typecheck`, `npm run test:theme` (38/38), and `git diff --check` passed. Android/iPhone visual alignment still needs device confirmation; no native screenshot comparison was available here.

## Smaller Back icon from owner reference (2026-12-05)

- The owner compared the App settings screenshot with the small circular Back icon in the Import transactions reference and reported that both Android and iPhone still look too large. The preceding 40 dp circle / 12 dp chevron adjustment at `0bb4872` was insufficient. The one shared TopBar now uses a 36 dp circle and 8×8 dp chevron with a direction-aware 3 dp optical offset on both platforms. The 48×50 dp press area, 50 dp bar, stroke width, semantic colors and other layout remain unchanged. Native visual acceptance is still pending.
- Linux Node 24.22.3 working tree based on `0bb487262dd68ab26da43f6fee2d50c11b56e2cf`: `npm run typecheck`, `npm run test:theme` (38/38), offline Android/iOS Expo exports and `git diff --check` passed. The reference comparison uses owner-provided screenshots; the changed build has not yet been viewed on either phone.

## Back button spacing and icon token (2026-12-05)

- After reviewing the 36 dp circle, the owner kept its round size, requested more side padding, and selected a 12 dp Back icon token. The shared TopBar keeps the 36 dp circle and 50 dp bar, changes each side gap from 6 to 16 dp using a symmetrical 68 dp slot, and uses `topBar.backIconSize` from `size.dp12` for the chevron. The opposing empty slot has the same width so the title stays centered. The 2 dp stroke and theme colors remain. Android and iPhone visual acceptance is pending.
- Linux Node 24.22.3 working tree based on `e790da3ee879fe4515a7916097987a3624b71ef6`: `npm run typecheck`, `npm run test:theme` (38/38), offline Android/iOS Expo exports and `git diff --check` passed. No connected phone or simulator was used to claim alignment acceptance.

## Back chevron centering follow-up (2026-12-05)

- Owner confirmed the circular shape but reported that the arrow still looks off-center within it on Android and iPhone. Replaced the rotated, manually shifted border view with a 12 dp SVG chevron whose path coordinates are centered in the viewBox, mirrored for RTL. The 36 dp circle, 16 dp side gap, 50 dp bar, 2 dp arrow stroke, color and Back interaction remain. `react-native-svg` was already installed; no dependency was added.
- Linux Node 24.22.3 working tree based on `867f07d5edd90acd8be574b27cfbd174c54d8c48`: `npm run typecheck`, `npm run test:theme` (38/38), offline Android/iOS Expo exports and `git diff --check` passed. Native visual centering still needs owner confirmation on the updated build.

## Back icon size and Accent dot order (2026-12-05)

- Owner requested the centered arrow increase from 12 to 14 dp. `topBar.backIconSize` now uses `size.dp14`; the SVG path is centered in a matching 14×14 viewBox with the same 2 dp stroke. The 36 dp circle and 16 dp side gap remain.
- Owner also requested the active accent dot before the selected color name. App settings now renders the same semantic-color dot before the value text. Row height, spacing, accessibility label and preference behavior are unchanged. Native visual acceptance remains pending.
- Linux Node 24.22.3 working tree based on `b62e53e44475ddcbec08f6323bc5011559b54d7a`: `npm run typecheck`, `npm run test:theme` (38/38), offline Android/iOS Expo exports and `git diff --check` passed.

## Back icon and circle surface follow-up (2026-12-05)

- Owner requested a 16 dp Back icon in the same 36 dp circle and asked whether the circle follows the same theme color as the bottom-sheet selection cards. Inspection showed the circle had separate `backButtonSurface` colors, while option cards use `SurfaceBackground` in its card variant. The circle now uses that same renderer and keeps its semantic outline; the centered 16×16 dp SVG path keeps a 2 dp stroke. The circle and 16 dp screen-side gap do not change. Removed unused `backButtonSurface` colors.
- App settings scroll content has 20 dp horizontal padding plus device left/right safe-area insets. Its heading adds 4 dp inside that content (24 dp total before safe-area). The Back circle sits 16 dp from the safe-area edge in the symmetric 68 dp TopBar slot. No device visual acceptance is claimed yet.
- Linux Node 24.22.3 working tree based on `05be74a22293d2b7ffc6e45f9b1b517bc43807c0`: `npm run typecheck`, `npm run test:theme` (38/38), offline Android/iOS Expo exports and `git diff --check` passed. Source verification confirms the Back circle and sheet selection cards invoke the same `SurfaceBackground` card variant; native visual comparison remains pending.

## Back arrow painted-size correction (2026-12-05)

- Owner reported that the arrow still looked unchanged after the 16 dp update. Source inspection found the cause: the SVG canvas had grown from 14 to 16 dp, but the path stayed 6 dp wide and 12 dp high. The centered path now spans 7 dp horizontally and 14 dp vertically, so the visible glyph grows while retaining its 2 dp stroke, 16 dp token, 36 dp circle and 16 dp side gap. This is a code-level correction; phone visual acceptance remains pending.
- Linux Node 24.22.3 working tree based on `394a9fa154e6b0945215fb51993f849932610554`: `npm run typecheck`, `npm run test:theme` (38/38), offline Android/iOS Expo exports and `git diff --check` passed.

## Back icon 20 dp and settings side padding (2026-12-05)

- Owner requested a 20 dp Back arrow without changing the 36 dp circle, and less side padding on screen. Interpreted the latter as reducing the shared More/App settings scroll content from 20 to 16 dp horizontally, aligning cards with the TopBar circle's 16 dp edge gap. Top and bottom padding remain 16 and 20 dp respectively; bottom-sheet padding remains unchanged. The 20×20 dp SVG viewBox uses a visibly larger centered path (9 dp horizontal, 18 dp vertical) rather than enlarging empty canvas. Stroke remains 2 dp. Device acceptance remains pending.
- Linux Node 24.22.3 working tree based on `0b6baf739d2bc1a7d2e50c033e540719437973d7`: `npm run typecheck`, `npm run test:theme` (38/38), offline Android/iOS Expo exports and `git diff --check` passed.

## Back chevron optical offset trial (2026-12-05)

- Owner directly assigned ChatGPT the narrow 1 dp optical alignment trial on existing PR #6, following Codex's published implementation at `11dbf8242e3ce7fb25b247b37a3241867218bec4`. This assignment covers only `src/shared/ui/top-bar.tsx` and this handoff record; broader task ownership remains with Codex. Remote PR head verified open and unmerged; local working tree and unpublished local changes were unavailable in the GitHub-only environment.
- Shifted only the SVG path 1 dp left in LTR and 1 dp right in RTL. The 36 dp circle, 20 dp viewBox and icon container, 2 dp stroke, existing hairline border, colors, spacing, touch target and navigation behavior are unchanged. This is an optical trial, not a confirmed visual defect fix.
- Source-level verification confirms a single changed code line, unchanged path dimensions, mirrored RTL coordinates and preserved border. Local typecheck, theme tests, mobile exports and native device preview were not run in this GitHub-only session. Final-head CI, Android/iPhone visual acceptance and independent review remain pending. Next action: owner checks the updated device preview; no merge authorization.

## Shared horizontal layout contract (2026-12-05)

- Owner directly assigned ChatGPT to standardize horizontal spacing and align agent instructions and relevant documentation on existing PR #6. This focused slice follows the published optical trial `4b1ba013a2cfdfd533feb9039d799f40a0f5db27`; broader App settings implementation remains with Codex. The remote PR was verified open and unmerged; local working-tree and unpublished changes were not available to the GitHub-only session.
- Approved implementation: centralized `layout.screenHorizontalPadding`, `layout.sheetHorizontalPadding` and `layout.cardHorizontalPadding` at 16 dp, backed by one primitive. TopBar side padding aliases the screen role. More/App settings retain 16 dp screen gutters and 16 dp card insets via shared tokens. Bottom-sheet horizontal content padding changes from a 20 dp minimum to 16 dp inside each device safe-area edge, matching the screen contract. Sheet bottom padding, vertical layout, Back geometry/offset, theme, border and preference behavior remain unchanged.
- Empty Transactions, Stats and Account routes and centered splash/home views do not need artificial layout wrappers; future content screens must follow the new contract. Explicit full-bleed content is a documented exception. No global navigator padding, double gutters, dependency, finance, storage, CI or protection changes.
- Updated AGENTS, root/shared/theme guidance, foundation architecture, relevant current/historical task summaries and the task template. Earlier 20 dp sheet/screen values remain only as historical evidence. Added focused Node/TypeScript regression tests for shared roles and zero/asymmetric safe-area insets. The source-only preview allowlists exclude AGENTS.md, and PR #6 already includes dependency-manifest changes; do not bypass or widen those guards. Any resulting automated preview restriction requires the existing approved workflow or separate owner-directed sequencing.
- Validation: inspected exact source changes and token references; checked whitespace and referenced repo paths before publication. Full local typecheck, theme suite, mobile exports and Android/iPhone visual comparison were unavailable in this GitHub-only session; final-head CI and independent review remain pending. Next action: inspect exact-head checks, compare screen and sheet alignment and Back icon on both phones, then await separate merge authorization.

## Layout documentation scope correction (2026-12-05)

- Owner clarified that the UI layout contract belongs in the theme README, not in repository-wide agent instructions. The previous `AGENTS.md` addition at `a8f8b955631e27917ac174d71d36c980b20a2d50` is superseded. Restored the exact original `AGENTS.md` blob from current PR base `bf83ecf55fde0a587d4a1e7a6895db08d4203d2b`, which also matches the pre-layout PR revision `4b1ba013`. Kept the theme README as the canonical contract, removed obsolete links to the reverted heading, and retained other aligned documentation and task history.
- At `a8f8b955`, TypeScript and mobile bundles, attribution fixtures and the App-owned Commit attribution guard passed; Attribution guard integrity and its runner failed solely because `AGENTS.md` was a protected changed path. The trusted runner reported `PROTECTED GUARD CHANGE: AGENTS.md`. See [CI runner](https://github.com/im-tnyx/TK-Money/actions/runs/47486432471/job/145569055512). No bypass or security policy change is needed for this correction.
- This follow-up is documentation-only: all source code, layout tokens, tests, existing Back offset, border and theme remain unchanged. No history rewrite, merge, workflow change or ruleset bypass. Verify the new head's CI independently; previous passing checks apply only to their exact revision. Device acceptance remains pending.

## Dumb screen architecture refactor (2026-12-05)

- Owner approved the settings controller-hook setup directly in the existing PR #6 after the layout documentation correction at `874b2ce3ef38b10d78d42ac3d45129c983216e0c`. ChatGPT owns this focused refactor slice; Codex remains the broader task owner. Scope: current settings views/routes, startup orchestration, relevant architecture guidance and regression tests. The open remote head and base were verified; local working tree/unpublished changes are unavailable in the GitHub-only environment.
- More and App Settings route composition now supplies view props from controller hooks. Appearance options render controller-derived rows/swatches and callbacks; preference save errors and selection actions are outside the view. Sheet dismissal is coordinated by the App Settings controller. Scaffold elastic scroll/backdrop lifecycle, font notice state and launch timer/navigation move into dedicated hooks. Shared theme/provider, native haptic adapter, preference keys, storage, pure navigation rules and route paths remain unchanged. No finance/domain implementation was invented for empty tabs.
- Acceptance: presentation-only feature screen files; no state, effects, persistence, or navigation policy in screen views; unchanged styles, labels, grouping, accessibility, haptic tap ordering, pending-save behavior, retry and startup timing. Architecture guidance lives in FOUNDATION and feature README, linked from existing docs. AGENTS.md, workflows, security and dependencies are not modified.
- Validation: preserve original StyleSheet blocks; inspect module imports and route composition; add pure preference-selection behavior tests and a focused source-boundary regression test. Full local TypeScript/theme/preview suites and mobile exports are not available through the GitHub-only connector; final-head CI and native visual/behavior acceptance remain pending. No merge or bypass authorization.

## Comfortaa font replacement (2026-12-05)

- Owner directly requested replacing Manrope with Comfortaa on existing PR #6, preserving System default, Inter, typography dimensions and layout. ChatGPT owns this focused font slice based on `7c828cd4cb473cf0249eaee5521e79081b310107`; broader task ownership remains with Codex. Remote head/base verified; local working tree/unpublished changes unavailable. Allowed scope: font catalog/assets/provider, labels, removal of Manrope dependency and lock entry, tests, and relevant docs.
- Official Expo Google Fonts Comfortaa 0.4.2 source pinned at `8aada45c5c4cb0058c3e57b1893d7e1a64eaee38`. Inspected all five static faces' binary cmap, hmtx and GSUB tables before replacing. All contain INR, digits, Latin letters, grouping/decimal separators, percentage, hyphen and U+2212. Digit advances vary in every face and no `tnum` feature exists. Comfortaa has only 300–700 weights; semantic 200 maps to 300 Light. Financial roles use the provider's `financialFontStyle(weight)` with System fallback when Comfortaa is selected, retaining tabular intent. Actual native numeric alignment must still be verified. No current financial amount screens exist.
- npm registry DNS/metadata download unavailable in this session; instead of inventing a lock integrity hash, vendored the five unchanged source TTFs and original OFL notice, with upstream blob identities verified after creation. Retained existing Expo font loader and local static assets; removed only Manrope package and its dependency/lock entries. No new dependency or runtime download. Legacy `manrope` preference resolves to Comfortaa on read without startup writes or a new storage key. Other saved preferences remain unchanged.
- Comfortaa 300 Light unkerned font advances at 11 dp: Trans. 34.95, Stats 29.32, Account 47.49, More 29.78, Transaction 69.11 dp. These are glyph-metric estimates, not rendered device screenshots; smaller labels and accessibility clipping need native validation. Existing typography tokens, StyleSheets, spacing, navigation icon weights, theme and dumb-screen boundary are unchanged.
- Updated mapping, license, hydration and numeric-fallback tests; verify vendored asset identities. Source check confirms only Manrope's dependency and lock entry removed; exact upstream blob IDs recorded. Local npm ci, TypeScript and mobile exports unavailable through this GitHub-only environment; final-head CI and physical Android/iPhone font comparison remain pending. The existing dependency-manifest preview allowlist limitation remains; do not bypass it. No AGENTS, workflow, ruleset, merge or finance data changes.
