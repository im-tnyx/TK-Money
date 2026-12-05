# Currency display preferences

Owner-approved display-only scope tracked in [issue #21](https://github.com/im-tnyx/TK-Money/issues/21) and the [task brief](../../.ai/tasks/2026-12-05-currency-settings.md). This is not a finance-domain or ledger conversion contract. A later owner-approved exception permits a public reference quote in Sub Currency Detail only. See [finance rules](../../.ai/core/finance.md).

## Local persistence

One AsyncStorage key: `currency-preferences-v1`. Record version: `1`.

```json
{
  "version": 1,
  "mainCode": "INR",
  "subCodes": [],
  "mainDisplay": {
    "position": "front",
    "decimalDigits": "currency",
    "grouping": "auto"
  },
  "subDisplay": {}
}
```

The central display catalog contains INR, USD, EUR and GBP, each with two minor digits. One Main is required; optional Subs are ordered, unique, exclude Main and are limited to three. Each saved Sub has independent display preferences; missing overrides use the same defaults. Unknown versions, malformed JSON, invalid fields, duplicate/unsupported codes and orphan overrides recover to defaults without a write on read. A rejected read blocks mutations until a successful retry, avoiding overwrite of unread saved preferences. No legacy alias or migrations.

The root CurrencyProvider uses the pure controller and data adapter. A single-flight mutation based on the current committed snapshot validates and writes the whole record. Concurrent or stale submissions are rejected, not queued silently. The new snapshot is exposed only after a successful write. Failure retains the previous committed in-memory state and exposes a retryable error. There are no multi-key updates, optimistic writes or filesystem-level transaction guarantees; device persistence and restart checks remain pending.

Main/Sub collision and removal require explicit confirmation. Promotion removes only that Sub and its override, resets Main grouping to the internal currency default (Lakhs for INR, Millions otherwise), preserves Main position/precision and unrelated Sub overrides. The former Main is not automatically added as a Sub. Cancel writes nothing.

## Display and navigation

More places the grouped inset Currency card with Main code and ordered Sub currency labels (US$, Euro €, Pound £, Rupee ₹), or None when empty above the unchanged App settings card, which is introduced by an accessible Settings section heading using the same visual role as Currency. Main Currency, Sub Currency and Sub Currency Detail use the existing More Stack. On the Sub Currency screen, the Main Currency card and accessible Add action remain available as appropriate. The Sub Currencies section heading and card render only when at least one saved Sub exists; no placeholder card is rendered when empty. Removing the last saved Sub hides the section again. Detail requires a single supported code present in the saved Sub list; invalid or removed detail routes render a safe recovery message and Back. Display settings chevrons point right when closed (left in RTL) and down only for the currently expanded Currency Position, Decimal Point or Number Format sheet. Dismissal and successful selection restore the closed direction; the same state drives accessibility expanded status. Ordinary navigation rows retain their existing direction. The themed option sheet mirrors the existing appearance modal/radio pattern, safe areas, semantic theme roles, haptics and Reduce Motion.

Currency Position: Front, End, None (symbol hidden, ISO code unchanged). Decimal Point: 0, 1, 2, 3; default currency precision resolves to two digits for the current catalog. Number Format exposes only Lakhs (Indian), Millions (international) and None. The existing stored `auto` value is retained internally for default/reset and compatibility, resolving to Lakhs for INR and Millions for other codes. The row and picker show the resolved explicit choice, never Auto. Existing explicit preferences remain unchanged; selecting a visible option persists that choice. Main Currency shows its currency identity and synthetic amount; Sub Currency Detail shows the same one-unit Sub example alongside a dated Main currency reference equivalent. Neither screen shows the removed Display preview only caption or Display Settings heading. The preview retains its accessible Example amount label; the grouped settings card remains unchanged. One shared formatter defaults to a synthetic amount of 1 (for example ₹1.00); grouping remains effective for larger amounts and is tested with explicit synthetic inputs; it must not format booked money or change storage precision.

The UI reuses SettingsScaffold, SurfaceBackground, TopBar and existing financial font roles, with 16 dp screen/card insets and 24 dp corner radius. Optional TopBar actions are limited to Change, Add and Delete. Delete appears only on a hydrated detail route for a saved Sub, replaces the body Remove Currency button, and opens the existing removal confirmation; cancellation, guarded persistence and removal navigation remain unchanged. Change uses accent text inside a 36 dp-high pill with 18 dp radius, the same themed surface, border and outer inset as Back. Add and Delete use the same circular 36 dp surface, border, 20 dp SVG size and symmetric action slot as Back, with accessible labels and disabled states preserved. Existing consumers without right actions keep their original layout. Visual, RTL, accessibility, gesture and phone acceptance remain pending.

## Reference quote boundary (owner follow-up)

The optional Sub detail preview requests the latest published pair from [Frankfurter v2](https://frankfurter.dev/) using HTTPS GET `https://api.frankfurter.dev/v2/rate/{SUB}/{MAIN}`. The provider receives the two selected currency codes and normal connection metadata (including IP address); no stored preference record, amount, financial data, credentials or user identifier is intentionally sent. The adapter is in `src/data/market/fx-reference-rates.ts`; the focused detail controller requests it only after valid saved detail hydration. The adapter uses an eight-second abort timeout, validates pair, finite positive rate and calendar publication date, and rejects cancellation. Pair changes and blur abort the old request; late results cannot replace another pair. No polling or persistent FX cache. On failure or offline, show an unavailable placeholder, and reopen to retry. Source/date accompanies successful rates. Frankfurter publishes reference rates, not executable prices.

The left column uses the existing Sub display settings for one unit. The right column uses Main symbol position and grouping, preserving 2–6 fractional digits of the reference quote independently of display decimal precision. This is a read-only comparison, never a stored transaction, balance, valuation or conversion. The currency record and its offline behavior are unchanged.

## Security and validation

The scoped quote lookup is the only external network feature introduced here. No financial conversions, persistent rate cache, ledger, account valuation, SQLite, Supabase, auth, cloud sync, backup/export or new dependencies. Only non-sensitive display preferences are stored locally, never credentials or real financial records. The future money domain retains responsibility for exact minor-unit arithmetic.

New pure tests run with the existing `npm run test:theme`; route and source-boundary tests with `npm run preview:test`. No workflow changes. Android/iOS bundle, dependency check, exact-head attribution and integrity evidence must be verified on the Draft PR. The shared Expo Go Projects card remains main-only; use the existing owner-authorized live preview workflow for feature branches.
