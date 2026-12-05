# Comfortaa static fonts

Unmodified static TTF faces from the official Expo Google Fonts Comfortaa package source, pinned to [upstream commit 8aada45c](https://github.com/expo/google-fonts/tree/8aada45c5c4cb0058c3e57b1893d7e1a64eaee38/font-packages/comfortaa) (package version 0.4.2).

The five original faces and [LICENSE_FONT](LICENSE_FONT) are vendored byte-for-byte for offline bundling; no runtime downloads or native font integration. Comfortaa is licensed under SIL Open Font License 1.1. The upstream reserved font name is retained because the font files are unmodified.

| File | Upstream Git blob SHA |
| --- | --- |
| `Comfortaa_300Light.ttf` | `6748f45e63b19c282388ac73a47f81a4b6baf467` |
| `Comfortaa_400Regular.ttf` | `8f7d3f5485ea6aeb666b383dda3a8544f19b4523` |
| `Comfortaa_500Medium.ttf` | `42e85a0d14fa2fc8694e2e67a4de5df4ab398cad` |
| `Comfortaa_600SemiBold.ttf` | `5d34ded064c067b891d14bef52ea08f2fd605c1c` |
| `Comfortaa_700Bold.ttf` | `1e74fea2b0001e86f367bb16977c99727d3beff4` |
| `LICENSE_FONT` | `daa25d00412977db65adcd28d6083e72dcb247ca` |

All five faces contain INR, ASCII digits, Latin letters, comma, decimal point, percent, hyphen and U+2212 minus. Default digit advances vary and the fonts lack the OpenType `tnum` feature. Financial numeric roles therefore use System while Comfortaa is selected. Comfortaa has no 200 face; the semantic 200 role maps to its 300 face. See [theme guidance](../../../theme/README.md) for usage and native acceptance requirements.
