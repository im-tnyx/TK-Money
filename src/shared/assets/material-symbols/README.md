# Material Symbols assets

Copyright 2026 Google LLC. These icons are distributed under the [Apache License 2.0](LICENSE).

The bottom bar uses one [SVG component](../../ui/material-tab-icon.tsx) for each of the four `book_2`, `finance`, `account_balance_wallet`, and `more_horiz` symbols. Its `weight` prop accepts 200 (idle) or 300 (selected) and selects the matching outline from Google's Material Symbols Outlined variable font at `FILL=0`, `GRAD=0`, and `opsz=24`. The active theme supplies the color. The component draws on a 24 dp canvas through Expo Go's supported `react-native-svg` package. The former eight rasterized PNG assets are removed.

The paths were generated from the [pinned upstream font](https://github.com/google/material-design-icons/tree/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/variablefont). They preserve the selected glyphs and weights rather than approximating them with hand-drawn strokes.

The More navigation card uses the shared renderer for `settings` and `grid_view` (see below). The four tab glyphs and their selected/idle weights are unchanged.

## Toolbar and Account form glyphs

The local [MaterialSymbol renderer](../../ui/material-symbol.tsx) uses SVG paths, not an icon font or downloaded images. Theme colors are applied at render time.

- Toolbar `save`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/save/materialsymbolsoutlined/save_wght200_24px.svg), blob `0d5e262fce55273f73bbc385b4cefc0413080de4`. Preserve its native 960-unit viewBox and render at the existing 20dp toolbar token (optical size 24). This replaces the previous Iconify-derived outline.
- Account fields `calendar_month`, `payments`, `text_fields_alt`: original regular weight-400, unfilled 24px SVG paths from [Google's pinned source 10ecc1479](https://github.com/google/material-design-icons/tree/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web), with the original 960-unit viewBox retained. Render at the existing 24dp leading icon token. Calendar month is shared across both Credit Card day fields and Loan/Investment civil date fields; payments is the Payment From leading symbol; text_fields_alt is the name field leading symbol in all six account groups.

- Bank UPI row `qr_code_2`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/qr_code_2/materialsymbolsoutlined/qr_code_2_wght200_24px.svg), blob `b31473e7c59866c1a89094f11d91845a2981c52a`; wght 200, 24dp via the account leading token. Edit retains its existing custom SVG.

- Bank Internet Banking row `public`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/public/materialsymbolsoutlined/public_wght200_24px.svg), blob `1c2af313a921b0e7236a116b6d4fbc016079dda5`; wght 200, 24dp via the account leading token.
- Bank Debit Card row `credit_card`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/credit_card/materialsymbolsoutlined/credit_card_wght200_24px.svg), blob `fb9753c401099f52b3002c40f9c3d3dda80dc272`; wght 200, 24dp via the account leading token.
- Bank empty-state Link `add_link`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/add_link/materialsymbolsoutlined/add_link_wght200_24px.svg), blob `c0bb771b7d470c1ed4513e6dffb0aa2eae18a20a`; wght 200, existing 48dp empty-state canvas (opsz 24).

- More Account Groups `grid_view`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/grid_view/materialsymbolsoutlined/grid_view_wght200_24px.svg), blob `6d8c3c52e6cdcf0c7dc871d426152ef6715a0b6a`; wght 200, 24dp.
- Shared TopBar, Swipe Delete and Bank Remove `delete`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/delete/materialsymbolsoutlined/delete_wght200_24px.svg), blob `d3d396cf2c8e00da1d1ab3fd60e27985b0d095e8`; wght 200, existing action-specific size tokens.
- More App settings `settings`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/settings/materialsymbolsoutlined/settings_wght200_24px.svg), blob `a530c774db8d9fe60473c16abcadf1ed2b193dee`; wght 200, 24dp.
- Bank Cheque row `checkbook`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/checkbook/materialsymbolsoutlined/checkbook_wght200_24px.svg), blob `ee495fc7915ec257f12a3ce21b1572bb8e098b4e`; wght 200, 24dp.

Google authors these glyphs under Apache-2.0; retain the existing [license](LICENSE). Only the twelve requested outlines are included in this renderer. Other SVG controls, currency unit text/ISO codes, tab weights, typography and button geometry are unchanged. No new runtime dependency or asset network fetch.
