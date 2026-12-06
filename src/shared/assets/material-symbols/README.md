# Material Symbols assets

Copyright 2026 Google LLC. These icons are distributed under the [Apache License 2.0](LICENSE).

The bottom bar uses one [SVG component](../../ui/material-tab-icon.tsx) for each of the four `book_2`, `finance`, `account_balance_wallet`, and `more_horiz` symbols. Its `weight` prop accepts 200 (idle) or 300 (selected) and selects the matching outline from Google's Material Symbols Outlined variable font at `FILL=0`, `GRAD=0`, and `opsz=24`. The active theme supplies the color. The component draws on a 24 dp canvas through Expo Go's supported `react-native-svg` package. The former eight rasterized PNG assets are removed.

The paths were generated from the [pinned upstream font](https://github.com/google/material-design-icons/tree/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/variablefont). They preserve the selected glyphs and weights rather than approximating them with hand-drawn strokes.

The More navigation card also uses the pinned upstream [settings symbol](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/settings/materialsymbolsoutlined/settings_24px.svg) through `src/shared/ui/settings-icon.tsx`. The four tab glyphs and their selected/idle weights are unchanged.

## Toolbar and Account form glyphs

The local [MaterialSymbol renderer](../../ui/material-symbol.tsx) uses SVG paths, not an icon font or downloaded images. Theme colors are applied at render time.

- Toolbar `save`: original [Google weight-200 SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/save/materialsymbolsoutlined/save_wght200_24px.svg), blob `0d5e262fce55273f73bbc385b4cefc0413080de4`. Preserve its native 960-unit viewBox and render at the existing 20dp toolbar token (optical size 24). This replaces the previous Iconify-derived outline.
- Account fields `calendar_month`, `payments`, `text_fields_alt`: original regular weight-400, unfilled 24px SVG paths from [Google's pinned source 10ecc1479](https://github.com/google/material-design-icons/tree/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web), with the original 960-unit viewBox retained. Render at the existing 24dp leading icon token. Calendar month is shared across both Credit Card day fields and Loan/Investment civil date fields; payments is the Payment From leading symbol; text_fields_alt is the name field leading symbol in all six account groups.

- Bank UPI row `qr_code_2`: original [Google regular SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/qr_code_2/materialsymbolsoutlined/qr_code_2_24px.svg), blob `e7b1582281ba05b3198ed97631cf0bc08a04cacf`; wght 400, 24dp via the account leading token. Cheque, edit and remove controls retain their existing SVGs.

- Bank Internet Banking row `public`: original [Google regular SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/public/materialsymbolsoutlined/public_24px.svg), blob `1e9e79de4db6c11c47170cb419955a663183b181`; wght 400, 24dp via the account leading token.
- Bank Debit Card row `credit_card`: original [Google regular SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/credit_card/materialsymbolsoutlined/credit_card_24px.svg), blob `69601958a79d75b1ae2a650ca9355179add7069d`; wght 400, 24dp via the account leading token.
- Bank empty-state Link `add_link`: original [Google regular SVG](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/symbols/web/add_link/materialsymbolsoutlined/add_link_24px.svg), blob `365feea04768d5008c2f8d7a93b4b29e409f6510`; wght 400, existing 48dp empty-state canvas (opsz 24).

Google authors these glyphs under Apache-2.0; retain the existing [license](LICENSE). Only the eight requested outlines are included in this renderer. Other SVG controls, currency unit text/ISO codes, tab weights, typography and button geometry are unchanged. No new runtime dependency or asset network fetch.
