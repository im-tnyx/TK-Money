# TK Money theme

`src/shared/theme/` owns the appearance contract for the Expo foundation. The app offers three modes: `system`, `light`, and `dark`. System follows the operating-system appearance and falls back to Light if no scheme is available. Saved selections use AsyncStorage through `src/data/preferences/theme-preference.ts`. An unreadable or unknown saved value resolves to System. Financial records are outside this preference store.

## Use in UI

Wrap routes once with `ThemeProvider` in `src/app/_layout.tsx`. Feature components read `useAppTheme()` to get `colors`, `isDark`, `mode`, `isReady`, `isSavingMode`, and the asynchronous `setMode(mode)` action. The Appearance screen disables selection during load or save. `setMode` updates the active mode after storage succeeds and propagates a write error to the caller.

Use semantic roles such as `colors.canvas` and `colors.textPrimary`. Following the Tio-Money theme structure, `palette.ts` contains physical colors, `primitives.ts` contains physical dimensions, and `tokens.ts` maps those values to current semantic color and typography roles. `theme-mode.ts` handles mode resolution, while `theme-provider.tsx` supplies the resolved roles to UI. The dark palette uses a charcoal canvas and cool-white text, following the supplied GitHub screenshot as a color reference. Screens and reusable components should consume resolved roles instead of repeating color values or branching on theme mode. `src/platform/system-status-bar.tsx` resolves foreground style from the active theme.

The startup route displays Tanik while the saved preference loads, then replaces itself with Transactions after its brief launch interval. Expo Go renders this in-app splash. Native builds also use the light and dark splash backgrounds in `app.json`. The top and bottom bars use the theme's surface color and get their 50 dp content heights from `topBar.height` and `bottomNavigation.height`. Each bar adds its device safe-area inset. Theme behavior has plain Node tests in `tests/theme/`.

Add typography roles, spacing, and component tokens when they have a concrete use. Update this guide when the public theme contract changes. The broader shared-folder boundary is documented in [shared guidance](../README.md).
