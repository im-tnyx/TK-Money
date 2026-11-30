# TK Money theme

`src/shared/theme/` owns the appearance contract. **Theme** offers System, Light, and Dark. System follows the operating-system appearance and falls back to Light if no scheme is available. **Surface style** offers Solid, Tinted, and Glass. **Accent color** offers Green, Blue, Violet, Teal, and Red. Each preference uses a separate AsyncStorage key through `src/data/preferences/theme-preference.ts`. Missing or unreadable values use System, Solid, and Green.

## Use in UI

Wrap routes once with `ThemeProvider` in `src/app/_layout.tsx`. Feature components read `useAppTheme()` for resolved colors, the saved appearance selections, `isReady`, and `isSaving`. `setMode`, `setSurfaceStyle`, and `setAccentColor` apply their selections after storage succeeds and propagate write errors to the caller. Appearance disables selection during load or save. Use `colors.accent` for interaction highlights and `colors.surfaceTinted` for the accent's soft surface shade.

Use semantic roles such as `colors.canvas` and `colors.textPrimary`. Following the Tio-Money theme structure, `palette.ts` contains physical colors, `primitives.ts` contains physical dimensions, and `tokens.ts` maps those values to current semantic color and typography roles. `theme-mode.ts` handles mode resolution, while `theme-provider.tsx` supplies the resolved roles to UI. The dark palette uses a charcoal canvas and cool-white text, following the supplied GitHub screenshot as a color reference. Screens and reusable components should consume resolved roles instead of repeating color values or branching on theme mode. `src/platform/system-status-bar.tsx` resolves foreground style from the active theme.

The startup route displays Tanik while saved preferences load, then replaces itself with Transactions after its brief launch interval. Expo Go renders this in-app splash. Native builds also use the light and dark splash backgrounds in `app.json`. The top and bottom bars get their 50 dp content heights from `topBar.height` and `bottomNavigation.height`. Each bar adds its device safe-area inset and draws a themed separator on its content-facing edge.

Use [`SurfaceBackground`](../ui/surface-background.tsx) for bar and card backgrounds and for bottom sheets when implemented. Solid uses an opaque theme surface. Tinted uses an opaque accent surface. Glass uses `expo-blur` with a theme tint and stronger opacity on cards. iOS respects Reduce Transparency. Android uses an SDK 31+ blur target behind each surface. When blur is unavailable, the saved Glass selection renders Solid. Theme behavior has plain Node tests in `tests/theme/`.

Add typography roles, spacing, and component tokens when they have a concrete use. Update this guide when the public theme contract changes. The broader shared-folder boundary is documented in [shared guidance](../README.md).
