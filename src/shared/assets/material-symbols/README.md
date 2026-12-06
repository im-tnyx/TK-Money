# Material Symbols assets

Copyright 2026 Google LLC. These icons are distributed under the [Apache License 2.0](LICENSE).

The bottom bar uses one [SVG component](../../ui/material-tab-icon.tsx) for each of the four `book_2`, `finance`, `account_balance_wallet`, and `more_horiz` symbols. Its `weight` prop accepts 200 (idle) or 300 (selected) and selects the matching outline from Google's Material Symbols Outlined variable font at `FILL=0`, `GRAD=0`, and `opsz=24`. The active theme supplies the color. The component draws on a 24 dp canvas through Expo Go's supported `react-native-svg` package. The former eight rasterized PNG assets are removed.

The paths were generated from the [pinned upstream font](https://github.com/google/material-design-icons/tree/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/variablefont). They preserve the selected glyphs and weights rather than approximating them with hand-drawn strokes.

The More navigation card also uses the pinned upstream [settings symbol](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/settings/materialsymbolsoutlined/settings_24px.svg) through `src/shared/ui/settings-icon.tsx`. The four tab glyphs and their selected/idle weights are unchanged.

## Toolbar and Account form glyphs

The local [MaterialSymbol renderer](../../ui/material-symbol.tsx) uses SVG paths, not an icon font or downloaded images. Theme colors are applied at render time.

- Toolbar `save`: `material-symbols-light:save-outline` from [Iconify's Google-derived collection at 2ae16bb22](https://github.com/iconify/icon-sets/blob/2ae16bb229ca3e980fc6568310ffdeb2e7d5d63d/json/material-symbols-light.json), drawn at the existing 20dp toolbar icon token. The 24-unit light outline is used as the weight-200, unfilled design: its companion book_2, finance, wallet and more_horiz glyph geometry matches this project's independently sourced wght=200 / opsz=24 tab outlines to the SVG rounding precision. Direct Google variable-font re-extraction of the Save path was unavailable in the connector environment, so byte-level equivalence to that pinned font's Save glyph is not claimed.
- Account fields `calendar_month`, `payments`, `text_fields_alt`: original regular weight-400, unfilled 24px SVG paths from [Google's pinned source 10ecc1479](https://github.com/google/material-design-icons/tree/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web), with the original 960-unit viewBox retained. Render at the existing 24dp leading icon token. Calendar month is shared across both Credit Card day fields and Loan/Investment civil date fields; payments is the Payment From leading symbol; text_fields_alt is the name field leading symbol in all six account groups.

Google authors these glyphs under Apache-2.0; retain the existing [license](LICENSE). Only the four requested outlines are added. Other SVG controls, currency unit text/ISO codes, tab weights, typography and button geometry are unchanged. No new runtime dependency or asset network fetch.
