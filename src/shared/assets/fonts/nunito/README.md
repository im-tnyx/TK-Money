# Nunito static fonts

Unmodified static TTF faces from the official Expo Google Fonts Nunito package source, pinned to [upstream commit fae69c40](https://github.com/expo/google-fonts/tree/fae69c40abecfa1e7ee17b828d915b0820f931cd/font-packages/nunito) (package version 0.4.2).

Six original static faces and the original [LICENSE_FONT](LICENSE_FONT) are vendored byte-for-byte for offline bundling. Nunito is distributed under SIL Open Font License 1.1. No runtime download or native font integration is required.

| File | Upstream Git blob SHA |
| --- | --- |
| `Nunito_200ExtraLight.ttf` | `96711f9574ddd92eb70678bb40a2725632df71db` |
| `Nunito_300Light.ttf` | `fb050fcf27fb8e32514c8a3133e47004adcbec69` |
| `Nunito_400Regular.ttf` | `be80c3f04dd43c91a0b6bba392a9a34b7409842a` |
| `Nunito_500Medium.ttf` | `a6993ebb18dfb1007cb5112512c23de183dc63d6` |
| `Nunito_600SemiBold.ttf` | `06f29ea7c5470dc8be1e301076b78a28c869994e` |
| `Nunito_700Bold.ttf` | `69096898f635ab346bbbdf239255246a54c38446` |
| `LICENSE_FONT` | `c8210f08ca3cece05b4f7baa428afe8e1abe3293` |

Binary inspection confirms that all six faces contain INR, ASCII digits, Latin letters, comma, decimal point, percent, hyphen and U+2212 minus. Each face has equal default digit advances (600 font units for every digit). The faces have no separate OpenType `tnum` feature; financial roles retain the tabular numeric intent and can render Nunito without a dedicated System fallback. Native alignment still requires verification.

The upstream files cover the semantic 200–700 roles; the supplied 200 ExtraLight face has OS/2 weight metadata 250, while 300–700 have their respective weight metadata. Preserve the upstream files and explicit registered family names rather than modifying the font. See [theme guidance](../../../theme/README.md) for acceptance requirements.
