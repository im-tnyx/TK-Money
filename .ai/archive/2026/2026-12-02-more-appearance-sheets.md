# Appearance options on More

| Field | Value |
| --- | --- |
| Status | Complete; archived after PR #6 squash merge `d27836d2b26fbaa3dd930221b1f8596273f568b5`. Historical More-inline implementation superseded by App settings; deferred release checks are in the App settings record. |
| Objective | Record the More appearance and haptic implementation history; current controls live on App settings |
| Implementation owner | Codex |
| Approval evidence | Owner requested replacing More → Appearance navigation with options on More and per-option popup/bottom sheet on 2026-12-02 |
| Branch / base SHA | `feat/bottom-navigation-appearance` / `0728e0cd` (PR #6 head before the More follow-up, rewritten identity) |
| PR | Follow-up on existing [PR #6](https://github.com/im-tnyx/TK-Money/pull/6); owner requested branch push on 2026-12-03 |

## Required context

- [Repository rules](../../../AGENTS.md), [navigation brief](2026-11-29-bottom-navigation-appearance.md), [theme guidance](../../../src/shared/theme/README.md).
- Remote main remains the foundation; More exists on PR #6's feature branch. The initial workspace tree was clean at `bf83ecf`.

## Current behavior and historical scope

The original inline More design below is historical. More is now a one-card App settings hub; the dedicated App settings screen owns the same appearance bottom sheets and haptic control. Theme/Surface style and Accent color/Font occupy separate Appearance cards. Solid and Liquid are the two current surface choices (`glass` remains the stored Liquid value). The [App settings brief](2026-12-05-app-settings-navigation.md) records current navigation work. The current [shared layout contract](../../../src/shared/theme/README.md#horizontal-layout-contract) uses 16 dp screen and sheet gutters inside safe areas and 16 dp card insets. All dated implementation, validation, handoff and device observations below apply only to their stated revisions. The current font catalog and lifecycle are System/Inter/Nunito with [Seamless Typography Switching](../../../src/shared/theme/README.md#seamless-typography-switching). For owner-reported visual acceptance and outstanding checks, use the [archived checklist](2026-12-05-app-settings-navigation.md#completion-checklist).

- More has one Appearance card with Theme, Surface style, and Accent color rows, each showing the current saved value.
- Each row opens its own modal bottom sheet using the existing selectors, semantic colors, surface renderer, storage and retry behavior.
- Remove the standalone Appearance route/screen. Dismiss with Done, backdrop, Android Back or accessibility escape; disable dismissal during saving. Respect Reduce Motion and safe areas; scroll long sheet content.
- Allowed paths: settings feature, More routes, relevant README/architecture/theme guidance and this task/current pointer. Preserve other screens, financial contracts, preference keys and dependencies.
- Acceptance: no push to another settings screen, all existing choices available, saved values reflected on More, independent preference persistence and error recovery retained.

## Initial validation and review (historical)

- Linux Node 24.22.3/npm 11.19.1, uncommitted working tree based on `616c9b608f328d589cdaf44f4c932d8bbdd03ca8`: TypeScript, all 8 theme tests, Android/iOS Expo exports, documentation links and whitespace checks passed. Offline Expo SDK dependency check passed against bundled metadata (online catalog not checked).
- The `tsx` CLI test command hit the environment IPC restriction; the same tests passed using `node --import tsx --test --test-isolation=none tests/theme/*.test.ts`.
- Temporary mocked component interactions passed: 3 Theme/3 Surface/5 Accent choices at the initial implementation stage, row-specific sheets, selection and saved summary, failed write/retry, Android Back dismissal, saving lock and Reduce Motion. These checks do not verify native rendering. Export output is `/tmp/tk-money-more-export`.
- Self-review completed; independent review unavailable. Android/iOS device checks remain pending (no connected device).

## Initial handoff (historical; superseded)

Codex owns this follow-up. Verify PR #6 checks and both platforms' sheet layout, dismissal, live theme/surface changes, persistence and save-error retry before acceptance. Merge authorization is not granted.


## Appearance surface follow-up (2026-12-03)

- Owner requested two surface choices, Solid and Glass, and a stronger visible glass treatment. Tinted was removed from selectable styles and accent palettes; old persisted `tinted` values now parse as Solid.
- Glass cards/bars now use lower opacity, blur intensity 76, and a fine reflected highlight. Android 31+ keeps its `BlurTargetView` fallback and iOS respects Reduce Transparency.
- Verified with Node 24.22.3: TypeScript, 8 theme tests, offline Expo SDK metadata check, Android and iOS bundle exports, and `git diff --check` passed. The contrast test now evaluates opaque surfaces; Glass is a blurred backdrop that varies with content, so fixed-color contrast is not a meaningful fixture.
- No native devices were available; verify Glass rendering and text/icon readability in Light and Dark on Android and iOS.

## Top bar follow-up (2026-12-03)

- Owner requested a small circular backdrop behind the top-bar Back icon, based on the supplied reference. Added a 40 dp themed circle and subtle border while retaining the 48 dp press target and centered title.
- Commit `9b9ee5b0331f6cb5ba5e84ff59669901a2a6cfad` passed TypeScript, all 8 theme tests, Android and iOS Expo exports, and whitespace checks on Linux Node 24.22.3. Pushed to the existing PR #6 branch; GitHub confirmed its head. Remote CI and phone checks remain pending.

## Glass surface and More heading follow-up (2026-12-03)

- Owner requested the Appearance heading above the card, a single style name, and a clearer glass effect on the top bar, bottom navigation, card, and bottom sheet. The surface label is now `Glass`.
- The shared surface renderer now places a translucent ambient gradient behind its blur on both platforms, uses the thin native material tint, and applies a lighter wash plus a sheen. This avoids the former opaque Android blur target and makes the same material visible on all four surfaces. Solid remains opaque, and the existing blur-unavailable fallback is retained.
- Final committed validation and device appearance checks are pending. Verify both themes, Glass selection, and native blur on Android/iOS Expo Go.

## Branch identity correction (2026-12-03)

- At the owner’s request, the nine PR #6 feature commits were recreated with author and committer `Santosh Jangid <271889561+im-tnyx@users.noreply.github.com>`. The old head `ebdd71ad2e6944bf4884d70164d36d83d9a57ec6` became `5074fcd6de1de6b342e64df30f72a7f8059fad1d` before this documentation update.
- Per-commit trees, messages, and author/committer timestamps were preserved. The final app tree at `5074fcd` is byte-identical to the pre-rewrite head. GitHub associated all nine new authors and committers with `im-tnyx`. The previous SHAs in historical validation notes identify the original, content-equivalent revisions.
- The owner specifically requested this published-branch identity correction. Remote PR checks must rerun on the new head; native device acceptance is still pending.

## Real scrolling backdrop follow-up (2026-12-03)

- Owner clarified that the reference shows scrolling content through the top bar; a static color gradient is insufficient. Glass now places the top header and bottom bar over scene content, and More's scroll view has safe-area and bar padding so content can travel beneath them. Solid keeps its ordinary layout.
- On iOS the More TopBar renders after the scroll view so the shared BlurView can sample the moving content beneath it. On Android the focused More scroll view registers as the BlurTargetView for the bars; screens without a content target use the local ambient backdrop. The bottom sheet no longer puts an opaque canvas behind its Glass surface.
- TypeScript and source whitespace checks passed before commit. Native scroll/blur behavior and CI remain pending. More currently has only three setting rows, so it may not overflow on a tall phone; the overlay is ready for screens with scrolling content.

- CI previously stopped at Expo’s online dependency check. Updated the locked `expo` and `expo-router` patch versions to the catalog’s expected values. TypeScript, eight theme tests, offline Expo dependency metadata, and both platform exports pass locally; the online check was blocked by the Cloud proxy. GitHub CI is the remaining online verification.

## Glass transparency follow-up (2026-12-03)

- The owner confirmed that scrolling content is now visible behind Glass and requested more transparency. Lowered shared blur intensity from 76 to 54, reduced Light/Dark bar and card washes, and softened the ambient gradients used when Android has no scroll target. The Glass sheet backdrop dims less; Solid is unchanged.
- TypeScript, all eight theme tests, Android and iOS Expo exports, and whitespace checks passed. Native device review remains needed for contrast and the final Glass appearance in both themes.

## Liquid feel, Red accent and sheet distinction (2026-12-03)

- The owner requested another increase in Glass transparency and reported that Red looked pink and Solid sheet option cards blended into the sheet. Shared Glass blur is now 36, its bar/card washes and Android ambient layers are lighter, and a thin bright rim defines glass edges. The Glass modal backdrop dims less.
- Red now uses distinct red hues in both themes. The Solid sheet keeps its canvas background without a same-color surface overlay, so its solid option cards remain visible. Option rows clip to rounded corners in both styles.
- TypeScript, nine theme tests (including a vivid Red regression check), Android and iOS Expo exports, and whitespace checks pass. Native device appearance and readability still need review.

## Selected accent preview on More (2026-12-03)

- Added a small dot between the Accent color value and chevron on More. The dot and the selected swatch both use the active `colors.accent`, so each reflects the same theme-resolved shade after an accent or Light/Dark change. Unselected swatches continue to preview their theme-resolved colors.
- TypeScript, nine theme tests including contrast checks for both themes, Android and iOS Expo exports, and whitespace checks passed. Native visual confirmation remains pending.

## Haptic feedback on More (2026-12-03)

- The owner explicitly selected PR #6 for a More screen Haptic feedback On/Off option and requested feedback on every tap. This adds a separate Interaction card, an independently saved preference (default On), and Expo SDK 58-compatible `expo-haptics ~58.0.8`.
- Tab presses, More appearance rows, sheet Done/backdrop, option selections and the shared Back button trigger a light device tap when enabled. The toggle itself confirms either change with one tap. Unsupported or unavailable device haptics never block an action. A failed preference write leaves the old setting active and shows retry text.
- Scope extends this brief to `src/platform/haptic-feedback.tsx`, `src/data/preferences/haptic-feedback-preference.ts`, affected UI, root provider, the package manifest/lockfile and focused tests. Device evidence for Android and iPhone, persisted Off/On after reopen, and disabled-system-vibration behavior remain pending.

## Android Glass fallback (2026-12-03)

- At the owner's request, Glass on Android API 30 and below uses a translucent Light/Dark tint, gradient and rim on bars, cards and sheets. It uses ordinary views on those devices. API 31+ uses native blur and iOS follows Reduce Transparency.
- TypeScript, 10 theme and preference tests, Android and iOS Expo exports and whitespace checks passed locally on Node 24.22.3. The regression test covers both sides of the API 31 boundary. Visual acceptance on a physical older Android phone is pending.

## Android native Glass background correction (2026-12-03)

- Owner screenshots show pale grey Glass surfaces with poor dark-theme text contrast while Solid is readable. Inspection of expo-blur shows Android samples the target's internal child container and clears with the activity window background. Our empty ambient targets and transparent scroll target allowed that window color into the blur.
- Local ambient targets now contain a theme-colored child with the gradient. The More scroll target contains a full-size theme canvas beneath scrolling content. Both update with theme changes. This covers local card/sheet backdrops and the real scroll backdrop used by the bars.
- On the working tree based on `8fe4c90`, TypeScript, all 10 theme/preference tests, Android/iOS Expo exports and whitespace checks passed on Linux Node 24.22.3. Self-review completed. No Android device or emulator is available here, so confirmation against the owner's screenshot on the phone remains pending.

## Neutral Glass reflections (2026-12-03)

- Owner's Android screenshot shows a red glow at the right edge of Glass cards. The ambient and sheen gradients contained fixed warm pink/red stops. Replaced these in both themes with neutral white reflections and reduced their opacity, covering local Android blur backdrops and the translucent fallback.
- Based on `38daaea`, TypeScript, 10 theme/preference tests, Android/iOS Expo exports and whitespace checks passed on Linux Node 24.22.3. Native phone appearance confirmation remains pending.

## Liquid preview and Android haptics (2026-12-03)

- Owner requested one comparison commit for a refined Liquid treatment, removal of visible Haptic On/Off text, and a fix for silent Android haptics. The UI now labels the saved Glass preference Liquid. More cards have 24 dp corners, neutral edge reflections and softer separators. Liquid sheets float with 28 dp corners and safe-area margins.
- Android bars with real scene targets retain native scrolling blur with a lighter tint and explicit blur reduction factor. Cards, modal sheets and bars without a scene target use translucent fills instead of an opaque local canvas. Sheets use a stronger tint to keep their text readable. This preview approximates Liquid with supported Expo components and does not implement optical refraction or Android modal backdrop blur. iOS retains native blur and Reduce Transparency handling.
- Haptic state remains available through the switch accessibility state and label. Android now uses a Light impact vibration controlled by the app preference, replacing the virtual-key call that can silently follow disabled system touch feedback. expo-haptics already supplies Android VIBRATE permission. iOS selection feedback remains in use.
- Based on `75036d0`, TypeScript, 10 theme/preference tests and Android/iOS Expo exports passed on Linux Node 24.22.3. A temporary mocked runtime check verified Android Light impact, iOS selection, no web feedback and swallowed hardware rejection. Final self-review corrected sheet corner overrides and removed redundant border properties. Whitespace checks passed. Physical Android/iPhone appearance and vibration remain unverified here.

## Shared surface corners and reflection removal (2026-12-04)

- Owner rejected the floating sheet layout, inconsistent rounding and reflected appearance on both Android and iPhone. Restored the full-width, bottom-attached sheet with safe-area padding. More cards, appearance option rows, their backgrounds and sheet top corners now use one `surfaceShape.cornerRadius` token, set to 24 dp for both surface styles. Removed component radius overrides.
- Removed decorative gradient and bright rim layers from the shared renderer and deleted their theme tokens. Liquid uses its translucent fills and supported native blur, with subdued separators.
- Working tree based on `e3ded23` passed TypeScript, all 10 theme/preference tests, Android/iOS Expo exports, source-use review of the shared corner token and whitespace checks on Linux Node 24.22.3. No connected phone or emulator is available for native visual confirmation.

## Android stretch and default-amplitude feedback (2026-12-04)

- Owner confirmed Android 15 in Expo Go and described an iPhone-like screen stretch. Interpreted this as pulling fitted More content elastically. More now fills its scroll viewport and explicitly enables Android native overscroll even when the settings fit on screen.
- Owner still could not feel Android haptics. Expo's Light effect uses amplitude 30/255. Android taps now use a 20 ms React Native vibration at the device's default amplitude, controlled by the existing app preference. This is a motor compatibility adjustment, with physical-device confirmation still needed. iOS continues selection feedback.
- Working tree based on `1403022` passed TypeScript, all 10 theme/preference tests, Android/iOS Expo exports and whitespace checks on Linux Node 24.22.3. A temporary mocked native-call check verified one Android 20 ms vibration, iOS selection with rejection handling and no web feedback. Source inspection confirmed React Native uses DEFAULT_AMPLITUDE and that expo-haptics declares VIBRATE permission. No phone or emulator is connected for hardware/elastic-effect acceptance.

## Vivo Android 15 follow-up (2026-12-04)

- Owner tested current Expo Go code on Vivo V25 Android 15 with app/system haptics enabled and working vibration in other apps. They reported no visible stretch, no app tap feedback, a light-theme white patch below bottom navigation on the placeholder tabs, and a circular Android tab selection effect. iPhone 17 on iOS 27 looked correct.
- The root now supplies React Navigation with theme canvas/card colors and sets Android's root background to the theme canvas, covering the otherwise default navigation background around the placeholder tabs. Bottom tab buttons use a transparent Android ripple while retaining tab press navigation and selected icon/label colors.
- More uses a bounded 56 dp elastic downward pull that activates only at scroll offset zero for vertical gestures on Android. Release and cancellation spring back. Reduce Motion and iOS bypass the custom pull. The Android vibration pulse was raised from 20 to 50 ms after the owner confirmed 20 ms was still imperceptible.
- TypeScript, 10 theme/preference tests, Android/iOS Expo exports and whitespace checks passed on Linux Node 24.22.3. A temporary mocked interaction check exercised top-only capture, normal scroll, cap, spring release/cancel, iOS and Reduce Motion. Physical Vivo vibration, stretch and system navigation bar appearance remain to be confirmed in Expo Go.

## Blank-tab Liquid background (2026-12-04)

- The owner's last screenshot was from an Android emulator, and the same light-theme white strip under the translucent bottom bar appeared on a Vivo V25. It affected Transactions, Stats and Account while More looked correct. Those routes currently render no content. The Liquid tab bar now uses the theme canvas as its base on those three routes and remains transparent on More for scrolling blur.
- TypeScript, Android/iOS Expo exports and whitespace checks passed on Linux Node 24.22.3. The owner subsequently confirmed the strip is fixed on both the Vivo and Android emulator. Other Android models were not tested for this issue.

## Theme documentation and merge-gate audit (2026-12-04)

- Owner confirmed the Android light-theme strip below the bottom bar is fixed. Updated the root and theme READMEs to describe the current Solid/Liquid UI, shared surface corners, platform blur fallback and tab backdrop. Surface colors, sheet dimming and control-thumb color resolve from theme roles; shared surface corners use `surfaceShape.cornerRadius`. Separate radio, swatch, toggle and Back-button radii serve their own controls.
- Exact PR #6 head `602e4b6782d52a77611aa6490b00492a27c791e2`: GitHub Expo mobile checks and attribution fixture tests succeeded. Both required App checks, `Commit attribution guard` and `Attribution guard integrity`, are absent. The attribution guard and preview `pull_request_target` workflows ended in `startup_failure` with no jobs; this is a merge-gate blocker, not a passing check. PR remains draft and blocked. No unresolved review threads were returned. Android haptic feel/stretch and full device acceptance remain unconfirmed.
- Documentation links and whitespace were checked. The PR description was refreshed to match current behavior. Merge authorization is not granted.
- A follow-up removed the remaining literal sheet-backdrop and toggle-thumb colors from settings components. Their values now come from shared theme roles. Local TypeScript and all 10 theme/preference tests passed on Node 24.22.3; the repository's `tsx` CLI hit this environment's IPC permission restriction, so tests ran through `node --import tsx --test --test-isolation=none`. Android/iOS bundles and required App checks must be verified on the final pushed head.

## Independent review remediation (2026-12-04)

- At reviewed PR head `cd1c3ae614b3ca5b37fac4813dd6b0594d1d7e46`, the PR is Ready for review and both required checks, `Commit attribution guard` and `Attribution guard integrity`, passed from App ID `5032971`. Earlier `pull_request_target` startup failures remain historical evidence; the repo policy was restored outside this change. The current branch and base matched the reviewed head with a clean working tree before remediation.
- Haptic hydration now blocks taps until storage resolves. Missing values retain default On; invalid values and failed reads resolve to conservative Off. A failed read leaves the switch disabled and exposes a retry control. Writes remain serialized, preserve the prior setting on failure and expose a working retry control. Native haptic failures remain non-blocking.
- The More toggle now resolves thumb colors by Light/Dark mode and On/Off state from semantic theme roles. Deterministic contrast tests cover all five accents and both states at 3:1 or better. Extracted the existing Android elastic gesture rules into a focused testable helper without changing its thresholds or animation.
- Linux Node 24.22.3/npm 11.19.1 on the working tree based on `cd1c3ae`: `npm ci`, TypeScript, 20 theme/preference/gesture/contrast tests, 108 preview tests, Android/iOS Expo exports, documentation links and whitespace checks passed. The exact `npm run test:theme` and `npm run preview:test` scripts passed outside the workspace sandbox; the sandbox prevented tsx IPC and preview child-process/listener fixtures. Online `npx expo install --check` was blocked by the Cloud HTTP proxy; `EXPO_OFFLINE=1` passed against Expo's bundled metadata with its offline reliability warning.
- No phone or emulator is connected here. Confirm haptic read retry, persisted Off/On, tap feel, switch contrast, More elastic pull, Liquid surfaces and SVG icons on Android and iPhone Expo Go. Recheck both App checks and mobile CI on the final pushed SHA. No merge authorization is granted.
- Published app revision `bac2dce561617709c1bd05313b7ce5db15d79e06` passed the exact `npm run typecheck`, `npm run test:theme` (20/20), `npm run preview:test` (108/108), Android/iOS Expo exports and whitespace checks on a clean tree. GitHub's mobile bundle and attribution fixture checks passed on that SHA. Both required App checks passed on the same SHA from App ID `5032971`; the trusted guard runner succeeded. PR #6 remains Ready for review with no unresolved inline review threads. Native acceptance and separate owner merge authorization remain outstanding.

## Font selection extension (2026-12-04)

- The owner requested one central font loader and System plus one or two selectable fonts in the existing appearance PR. Added bundled Inter and Manrope alongside unchanged default System, with a Font row and its own bottom sheet on More.
- `src/shared/theme/app-font.ts` owns preference options and weight mapping; `font-sources.ts` owns local Expo font assets. The root loads assets once, and shared UI text reads the selected mapping from `ThemeProvider`. A load failure displays System typography and does not block startup. The saved font has its own AsyncStorage key. No runtime font network request or finance data change is involved.
- Linux Node 24: clean `npm ci`, offline Expo dependency check, typecheck, 22/22 theme tests, 108/108 preview tests, Android and iOS Expo exports, and whitespace checks passed on the working tree based on `b22f122`. The export contains only the 12 used font faces. Published app revision `8ae2e142a085daca9c9bbd9176ed3b19cb56b484` contains that validated tree. Online Expo dependency metadata and Android/iPhone Expo Go visual acceptance remain pending. This extends PR #6 only; merge is not authorized.

## Typography reviewer remediation and scope freeze (2026-12-05)

- Owner authorized focused typography remediation on reviewed clean head `cce2c0a1ef8de0904d954124a5d25cb5dc5be4e0`, then requested two Appearance cards under the existing heading: Theme/Surface style and Accent color/Font. Interaction retains its separate Haptic card. PR #6 scope is frozen after this work: no new settings, finance, backup, security, notification, localization or unrelated architecture work. Existing navigation, appearance, typography and haptic foundations remain the scope.
- System remains the default, with Inter and Manrope as the only custom choices. Semantic typography roles cover display/balance, financial amount, platform screen title, section heading, body/secondary, button and navigation. `tabular-nums` is requested for future numeric displays, with no finance formatting logic added. Existing rendered sizes, line heights, spacing, alignment, component dimensions, platform title sizes, navigation text 200/300, SVG glyphs 200/300, and 1.1 navigation label scaling cap remain unchanged. Larger accessibility text needs native clipping review before changing approved dimensions.
- After preference hydration, only the selected custom family loads. System starts with zero custom faces; Inter or Manrope loads six local static faces. Saved preference, resolved rendering and loading status are separate. A rejected or 5-second stalled font load renders System, shows an accurate retry notice and permits the app to leave Tanik. Theme hydration also has a 5-second bound to prevent an indefinite native splash; late results do not overwrite later user choices. Font writes remain behind the existing serialized preference writer. Font picker labels use their own face only once it has loaded.
- Expo 58.1.1 / React Native 0.88.1 `expo-font` supports variable faces, but its documented Android pre-29 behavior and iOS metadata-based weight selection require device proof for this app. Static faces remain for reliable Expo Go weights. Static Inter 0.4.2 and Google Fonts Manrope 0.4.3 assets total 2,647,480 bytes (12 faces) in each platform export, unchanged before/after. Raw Google Fonts variable files measured 876,576 + 164,700 bytes; these were an investigation only and are not distributed. Source `fvar` axes were Inter `opsz`/`wght` and Manrope `wght`. System startup now invokes zero font loads rather than 12, and a selected custom family invokes six rather than 12. Native startup milliseconds are unmeasured without device access. Final export bundle sizes and overall artifact sizes are recorded after validation.
- `fontTools` inspection of installed static fonts found INR, ASCII digits, grouping comma, decimal point, negative hyphen/U+2212 and percent glyphs in both families; `tnum` is present in each. Devanagari digits are absent, so unsupported-script fallback must be checked on devices. Synthetic `en-IN` format regression examples cover INR, decimals, negatives and percentages without adding finance logic. Inter/Manrope widths for 11 dp `Account` labels measured approximately 41.6/41.6 dp at weight 200 and 42.5/42.4 dp at weight 300; System and physical clipping have not been measured. The 16 dp `Haptic feedback` label measured 127.0/124.6 dp at weight 600.
- Package lock includes registry SHA-512 integrity hashes. Inter and Manrope package `LICENSE_FONT` notices are copied byte-for-byte into a referenced application module and verified by a committed test; both are OFL 1.1. The Google Fonts Manrope package was retained. No runtime CDN or new dependency was added.
- Linux Node 24.22.3: clean `npm ci`, TypeScript, 33/33 theme tests, 108/108 preview tests, Android/iOS offline Expo exports, documentation links and whitespace checks passed on the working tree based on `cce2c0a`. Online `expo install --check` was blocked by the Cloud HTTP proxy; its bundled offline metadata check passed with Expo's reliability warning. Final per-platform font assets remain 12 faces/2,647,480 bytes. Full two-platform export grew from 8,188,350 to 8,223,177 bytes (+34,827), including app logic and the two exact OFL notices; both notices are present in each compiled bundle. Neither Android emulator nor iOS simulator is installed here. Native comparison of identical More/Font sheets for System, Inter and Manrope in Light/Dark and Solid/Liquid; tab label clipping at large accessibility text; glyph fallback; startup timing; retry feel; and haptic behavior remain for owner device acceptance. No independent approval or merge authorization is recorded.

## Font catalog supersession (2026-12-05)

The earlier Inter/Manrope implementation and measurements above are historical. The current catalog is System, Inter and Nunito (superseding the interim Comfortaa choice); current font and numeric-role rules are defined in [theme guidance](../../../src/shared/theme/README.md). See [App settings task](2026-12-05-app-settings-navigation.md) for the replacement evidence and device acceptance.
