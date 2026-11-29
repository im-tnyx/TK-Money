# TK Money theme

`src/shared/theme/` owns the appearance contract for the Expo foundation. The app offers three modes: `system`, `light`, and `dark`. System follows the operating-system appearance and falls back to Light if no scheme is available. Saved selections use AsyncStorage through `src/data/preferences/theme-preference.ts`. An unreadable or unknown saved value resolves to System. Financial records are outside this preference store.

## Use in UI

Wrap routes once with `ThemeProvider` in `src/app/_layout.tsx`. A feature component reads `useAppTheme()` to obtain `colors`, `isDark`, `mode`, `isReady`, and the asynchronous `setMode(mode)` action. `setMode` updates the active mode after storage succeeds. A settings control can call it when that feature is implemented.

Use semantic roles such as `colors.canvas` and `colors.textPrimary`. The dark palette uses a charcoal canvas and cool-white text, following the supplied GitHub screenshot as a color reference. `palette.ts` owns physical colors, and `typography.ts` owns the current brand-title text style. Screens and reusable components should consume resolved roles instead of repeating color values or branching on theme mode. `src/platform/system-status-bar.tsx` resolves foreground style from the active theme.

The startup route displays Tanik after the saved preference is ready and replaces itself with a blank home after its brief launch interval. Expo Go renders this in-app splash. Native builds also use the light and dark splash backgrounds in `app.json`. Theme behavior has plain Node tests in `tests/theme/`.

Add further typography roles, spacing, component contracts, additional modes, and a settings screen when their design and workflow are approved. Update this guide when the public theme contract changes.
