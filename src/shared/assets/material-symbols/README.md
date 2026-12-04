# Bottom navigation symbols

Copyright 2026 Google LLC. These icons are distributed under the [Apache License 2.0](LICENSE).

The bottom bar uses one [SVG component](../../ui/material-tab-icon.tsx) for each of the four `book_2`, `finance`, `account_balance_wallet`, and `more_horiz` symbols. Its `weight` prop accepts 200 (idle) or 300 (selected) and adjusts the vector stroke or dot radius; the active theme supplies the color. The component draws on a 24 dp canvas through Expo Go's supported `react-native-svg` package. These numeric weights are visual presets, not variable-font axes. The former eight rasterized PNG assets are removed.

The shapes follow Google's Material Symbols Outlined design. [Pinned upstream source](https://github.com/google/material-design-icons/tree/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/variablefont)
