# Bottom navigation symbols

Copyright 2026 Google LLC. These icons are distributed under the [Apache License 2.0](LICENSE).

The bottom bar uses one [SVG component](../../ui/material-tab-icon.tsx) for each of the four `book_2`, `finance`, `account_balance_wallet`, and `more_horiz` symbols. Its `weight` prop accepts 200 (idle) or 300 (selected) and selects the matching outline from Google's Material Symbols Outlined variable font at `FILL=0`, `GRAD=0`, and `opsz=24`. The active theme supplies the color. The component draws on a 24 dp canvas through Expo Go's supported `react-native-svg` package. The former eight rasterized PNG assets are removed.

The paths were generated from the [pinned upstream font](https://github.com/google/material-design-icons/tree/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/variablefont). They preserve the selected glyphs and weights rather than approximating them with hand-drawn strokes.

The More navigation card also uses the pinned upstream [settings symbol](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/settings/materialsymbolsoutlined/settings_24px.svg) through `src/shared/ui/settings-icon.tsx`. The four tab glyphs and their selected/idle weights are unchanged.
