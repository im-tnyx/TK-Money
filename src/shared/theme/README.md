# TK Money theme

`src/shared/theme/` owns the appearance contract. **Theme** offers System, Light, and Dark. System follows the operating-system appearance and falls back to Light if no scheme is available. **Surface style** offers Solid and Liquid in the current preview (Liquid retains the saved `glass` preference). **Accent color** offers Green, Blue, Violet, Teal, and Red. Each preference uses a separate AsyncStorage key through `src/data/preferences/theme-preference.ts`. Missing or unreadable values use System, Solid, and Green.

## Use in UI

Wrap routes once with `ThemeProvider` in `src/app/_layout.tsx`. Feature components read `useAppTheme()` for resolved colors, the saved appearance selections, `isReady`, and `isSaving`. `setMode`, `setSurfaceStyle`, and `setAccentColor` apply their selections after storage succeeds and propagate write errors to the caller. The Appearance card on More opens a separate bottom sheet for each preference and disables selection during load or save. Sheets keep failed saves visible for retry and respect Reduce Motion. Use `colors.accent` for interaction highlights.

Use semantic roles such as `colors.canvas` and `colors.textPrimary`. Following the Tio-Money theme structure, `palette.ts` contains physical colors, `primitives.ts` contains physical dimensions, and `tokens.ts` maps those values to current semantic color and typography roles. `theme-mode.ts` handles mode resolution, while `theme-provider.tsx` supplies the resolved roles to UI. The dark palette uses a charcoal canvas and cool-white text, following the supplied GitHub screenshot as a color reference. Screens and reusable components should consume resolved roles instead of repeating color values or branching on theme mode. `src/platform/system-status-bar.tsx` resolves foreground style from the active theme.

The startup route displays Tanik while saved preferences load, then replaces itself with Transactions after its brief launch interval. Expo Go renders this in-app splash. Native builds also use the light and dark splash backgrounds in `app.json`. The top and bottom bars get their 50 dp content heights from `topBar.height` and `bottomNavigation.height`. Each bar adds its device safe-area inset and draws a themed separator on its content-facing edge.

Use [`SurfaceBackground`](../ui/surface-background.tsx) for bars, cards and appearance sheets. Liquid uses translucent theme fills and supported native blur. The shared `surfaceShape.cornerRadius` token controls More cards, option rows and the top corners of the bottom-attached sheet in both surface styles. On Android API 31+, bars with a registered scrolling backdrop use native blur. Android surfaces without a scene target and older Android devices use a translucent material, with a stronger sheet tint for readability. iOS uses native blur and respects Reduce Transparency by displaying Solid. Theme behavior has plain Node tests in `tests/theme/`.


Add typography roles, spacing, and component tokens when they have a concrete use. Update this guide when the public theme contract changes. The broader shared-folder boundary is documented in [shared guidance](../README.md).
