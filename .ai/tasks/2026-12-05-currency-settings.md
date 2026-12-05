# Main and Sub Currency settings

| Field | Value |
| --- | --- |
| Status | In progress — owner-approved architecture hardening; exact-head revalidation pending |
| Objective | Offline display preferences and three currency settings routes; optional network reference quotes in the saved Sub list and detail, without ledger conversion |
| Implementation owner | ChatGPT (GitHub connector session; Codex Cloud execution not available in this session) |
| Coordinating owner | Repository owner |
| Approval evidence | Owner instruction, 2026-12-05: implement Currency Settings from current main, create task and scoped branch, stop at Draft PR; no merge. Follow-up screenshot and owner reply Yes on 2026-12-05 interpreted as approval for actual public reference-rate preview in Sub Currency Detail only. |
| Branch / base SHA | `feat/currency-settings` / `d913fd0a07476af38700cc7f7dafe1dee9e8002e` |
| Last implementation commit | `deebc4cb317a611cfee63d1197520041ba9b018e` (sheet responsiveness); architecture hardening is in the subsequent commit |
| PR | [Draft PR #22](https://github.com/im-tnyx/TK-Money/pull/22) |
| Tracking Issue / Project item | [#21](https://github.com/im-tnyx/TK-Money/issues/21); Project item URL not observable |
| Project status / metadata | In Progress per recorded owner-authorized reconciliation on PR #22; current live board read unavailable, no other metadata inferred |
| Project sync | Prior VERIFIED In Progress per PR #22 description, card 330095037, 2026-12-05; current recheck PENDING_SYNC (connector cannot read Project #3). No new board mutation requested or made. |

## Required context

- [Agent instructions](../../AGENTS.md), [finance rules](../core/finance.md), [foundation architecture](../../docs/architecture/FOUNDATION.md), [theme/layout contract](../../src/shared/theme/README.md), [Project tracking](../../.github/PROJECTS.md), [review guide](../../.github/REVIEW_GUIDE.md).
- [Existing Expo device-validation follow-up](2026-11-29-expo-validation-follow-up.md) remains pending and unchanged; no reassignment or completed status.
- Verified GitHub main and protected rulesets 28285552 and 28328823; zero open PRs before branch creation. PR #19 merged as the verified base, with all three push runs successful. Local working tree and Codex shell not available through this GitHub-only session.
- Read-only Tio-Money reference at `6e4f226117e08a72a2e3049ca622b49c0df6257f`: currency spec, Main/Sub/detail screens, display model, preview and store. Reuse screen hierarchy and radio-selection pattern. Later read-only reference inspection of the detail preview and Frankfurter v2 adapter informed the owner-approved reference quote slice; do not copy its FX cache, provider, polling, segmented position, SQLite store, legacy alias or edge-to-edge layout.

## Scope and decisions

- Allowed changes: this brief and primary pointer, currency preference modules in `src/shared/currency/` and `src/data/preferences/`, public quote adapter in `src/data/market/`, `src/features/currency/`, More integration and nested routes, root provider composition, optional TopBar/SettingsScaffold action, existing shared Currency/More layout and interaction constants, focused tests under existing test directories, and relevant architecture/shared documentation. No protected guard paths, workflows, unrelated settings, dependencies or branches.
- Exactly one Main (default INR); four selectable codes INR/USD/EUR/GBP, each 2 minor digits; ordered, distinct optional Subs (maximum 3, initially empty). Central catalog and limit. Explicit confirmation before promoting a saved Sub; cancel is no-op, committed state retained on write failure; preserve unrelated Subs. Main change resets grouping to Auto, preserves position/precision. Old Main is not automatically added as Sub.
- Local version 1 record, validated at read/write boundary; safe default on malformed data, distinguish read failure, no destructive recovery on read; serial commits from current state. Currency provider independent of Theme. Display precision only, never stored money precision. No finance-domain changes.
- Main/Sub/detail routes inside More Stack. Two grouped inset More rows, synthetic amount previews, reusable dropdown (Front/End/None), decimal options 0/1/2/3 with currency default, visible grouping Lakhs/Millions/None; internal Auto remains a compatible default/reset sentinel only. Selector excludes duplicates, disables Add at limit, confirms removal; invalid or unsaved route safe. Only the later owner-approved Sub list and detail reference previews are in scope; no financial conversion or rate card.
- Use SettingsScaffold, SurfaceBackground, TopBar, semantic colors, font roles, Haptics and existing selection-sheet pattern. 16 dp screen/card inset and 24 dp shape; existing safe areas, scroll, platform Back, Reduce Motion, Solid/Liquid and accent behavior. No full-bleed exception.
- Excluded: ledger, transaction/account conversions, real-time trading rates, background polling, persistent FX cache, other external network/data flows, SQLite, Supabase, auth, sync, backup/export, release, new dependencies. The sole network exception is the approved public reference quote below.

## Owner refinement — 2026-12-05

- Move the full grouped Currency card above App settings on More; preserve Main/Sub row order and existing navigation.
- Owner follow-up: add an accessible Settings section heading above the App settings card, using the same heading component, typography and inset as Currency. No other visual or behavioral change.
- Owner follow-up: hide the entire Sub Currencies heading and list card when the saved Sub list is empty, including after removal of the last Sub. Retain the Main Currency card, accessible Add action, More navigation row and genuine loading/save/read status feedback. The section appears after the first successful add.
- Owner follow-up: render the Sub Currency Add action as a centered SVG plus inside the existing Back button circle (36 dp circle, 20 dp icon, 2-unit stroke, same border, semantic foreground, surface, symmetric side slot and full-height press target). Preserve disabled state, haptics and accessibility. No other TopBar consumer redesign.
- Owner follow-up: Change uses a pill-shaped text action with the same 36 dp height, 18 dp radius, border, surface and 16 dp outer inset as Back/Add. Preserve accent text, existing touch target, centered title and disabled/haptic behavior. Narrow-device and font-scale verification remains pending.
- Owner follow-up: replace the Sub Currency Detail body Remove Currency button with a TopBar circular Delete SVG action matching Back/Add (36 dp circle, 20 dp SVG, 2-unit stroke, semantic foreground, same surface, border, inset and full-height press target). Show only for a valid saved Sub after hydration; retain disabled state, accessible currency-specific label, existing confirmation, cancellation, persistence failure and navigation behavior. TopBar supplies the opening haptic once; confirmation keeps its own haptic.
- Both Main and Sub detail use a synthetic preview amount of 1 (default two decimals; symbol position and decimal preference still apply).
- Remove Auto from the visible Number Format selector and row; resolve the existing internal default to Lakhs (INR) or Millions (other codes). Preserve stored overrides and the v1 record, no migration or clearing. Test the visible choices and grouping with larger explicit fixtures.
- Same branch and Draft PR #22; no unrelated preview reliability changes or merge.

- Owner follow-up: Currency Position, Decimal Point and Number Format chevrons point toward the navigation direction while closed (right in LTR, left in RTL), and down only while their own Bottom Sheet is active. Use existing activeSheet state and accessibility expanded state; close, successful selection, dismissal and focus loss reset the indicator. Preserve ordinary navigation chevrons, existing sheet behavior and Reduce Motion by adding no animation.

- Owner follow-up: remove the visible Display preview only caption and Display Settings heading on both Main Currency and Sub Currency Detail. Retain the currency identity, synthetic amount, accessible Example amount label, grouped settings rows and their behavior. Do not remove More or Sub Currency list section headings.

## Owner scope refinement — Sub Currency reference preview

- Approval evidence: owner provided a screenshot showing one Sub currency unit and its Main currency equivalent; assistant asked whether to implement actual FX conversion or layout only; owner answered "Yes". Interpret as actual reference-rate display in saved Sub Currency Detail only, not monetary conversion elsewhere.
- Use the public [Frankfurter v2 API](https://frankfurter.dev/) already used in the read-only Tio-Money reference: HTTPS GET /v2/rate/{SUB}/{MAIN}, no API key, account or submitted amount. The provider sees the requested pair and ordinary connection metadata (including IP). No stored preference record, identifier, balance, transaction or credential is intentionally sent. No analytics or logs. Other settings stay offline.
- One request on valid hydrated detail focus/pair change, 8-second abort timeout, abort on focus loss or pair change, reject wrong pair, invalid rate and invalid/future publication date. Ignore stale responses; no periodic polling, persistent quote cache or new dependency. If unavailable, show an em dash and brief status; reopen to retry. No fake exchange rate.
- Present left Sub identity and one-unit example using its display preferences; right Main code and reference equivalent with Main symbol position/grouping, 2 to 6 decimal digits independent of monetary display precision; centered equals only for a valid quote. Show Frankfurter and publication date; these are daily reference rates, not executable/live market rates. Preserve existing inset card, TopBar, chevrons and no redundant headings. Main Currency screen remains unchanged.
- Tests: mocked GET/HTTP failure, invalid pair/rate/date, cancellation, formatting and source-boundary checks. No automated test should require the network. Verify actual provider/Android/iOS behavior separately. Source checks alone do not prove device request handling, font scaling or abort behavior.

- Owner follow-up: More's Sub Currency row shows ordered compact currency identities (US$, Euro €, Pound £, Rupee ₹) instead of a numeric count. Preserve None for an empty list, loading/error labels, stored ISO codes, amount symbols, Main Currency row and detail/reference-rate behavior. Cover add, removal, promotion and three-currency summaries in deterministic tests; narrow-screen wrapping remains a device check.

## Owner follow-up — Sub Currency list reference values

- Owner clarified the requested screen and provided a two-line saved-list screenshot, asking to display currency values. Extend the already approved Frankfurter reference lookup from saved Sub detail to the saved Sub list only; no additional external service or financial conversion.
- Each ordered saved row displays SUB 1.00 = MAIN reference equivalent (explicit ISO codes, 2–6 reference fraction digits, existing Main grouping). The second line displays the ISO identity, currency name, symbol (US$ for USD) and publication date; a small shared Frankfurter source label is visible only when at least one rate is available. The screenshot is a layout reference, not a source of live rates. Loading/unavailable rows use an arrow and ellipsis/dash rather than an equality with a fabricated value. Preserve row tap, chevron, inset card, Main card, Add action, empty-list hiding and More summary.
- Reuse a single focus-scoped reference hook for list and detail, one GET per distinct saved pair after hydration, at most three list requests per focus or set/Main change. Requests resolve independently, abort on blur/pair-set change, suppress cancelled or stale responses. Same-pair display preference changes do not initiate extra requests. No polling, persistent cache, new dependency or network request for an empty list. Existing provider privacy and timeout contract unchanged.
- Deterministic format and source-boundary tests updated; verify actual provider and device layout separately. No new ledger, storage or preference changes.

- Owner approved compact spacing on the Sub Currency screen only: both the Main card and saved Sub rows use 10 dp vertical padding (previously 14) and 2 dp label gap (previously 3). Keep 56 dp minimum row height, 16 dp horizontal gutter, 24 dp card radius, existing typography, accessibility and wrapping. The shared CurrencyRow defaults remain unchanged for More and display settings. No rate or persistence behavior changes.

- Owner follow-up: append numeric examples to Number Format Bottom Sheet labels: Lakhs (10,00,000), Millions (1,000,000), None (1000000). Use the existing formatter with a common synthetic 1,000,000 input, zero decimals and no symbol. Preserve option order, selection, saved values, short settings-row labels and existing shared sheet styling on Main and Sub detail. No financial data, FX, storage or dependency change.

## Owner follow-up — Currency sheet touch responsiveness

- Owner reports that opening a Bottom Sheet does not feel soft and sometimes appears to require two taps. Source audit identified two plausible contributors, not a device-confirmed root cause: the Android-only parent elastic responder can capture a downward motion above 8 dp at scroll top before a child press completes, and the Currency option component previously returned null when closed, recreating the Modal component on each opening. Card backgrounds already use pointerEvents="none". The controller opens synchronously without waiting for a storage write or FX request; the existing haptic adapter is non-blocking and catches failures.
- Scope the mitigation to the three Currency screens. Introduce an optional elastic capture distance through the existing SettingsScaffold and pure pull controller, with the existing 8 dp default unchanged elsewhere and 16 dp only on Currency screens. Preserve vertical intent, scroll-top/platform/Reduce Motion gating and the existing elastic spring. Keep Pressable onPress rather than opening on touch-down, so deliberate scroll and accessibility activation remain supported.
- Keep the Currency Modal component rendered and drive visible from the active sheet. Retain the last presentation descriptor during close to avoid removing the content before the native transition; disable hidden/saving controls. Guard opening while a sheet is already active, publish the open state before optional haptic feedback, preserve native close/back and Reduce Motion, retain current fade transition and add Done pressed feedback. No changes to app-wide haptic strength, colors, layouts, currency data, network, storage or dependencies.
- Validate the larger Android drag threshold with deterministic tests while preserving existing tests of the 8 dp default. Source regressions cover immediate press activation, visibility, hidden controls, navigation guard, dismissal and scope. On actual Android/iOS, verify one-tap open on all three display rows, Change/Add/Delete, repeat open/dismiss, scroll-versus-tap, haptics on/off, Solid/Liquid and Reduce Motion. The selected 16 dp threshold is a scoped engineering mitigation and must be checked on device; no claim that intermittent touches are resolved until reproduced and verified.

## Owner follow-up — Architecture hardening

- Owner confirmed the existing catalog (INR, USD, EUR, GBP), exactly one Main and at most three distinct optional Subs. No expansion to five Subs.
- One pure getAvailableSubCurrencies rule drives Add availability, picker options and mutation eligibility. Exclude Main and saved Subs; return no options at the configured cap. Existing record validation, single-flight writes and expected-snapshot guards remain. Removing a Sub restores eligibility.
- Derive display option value types and runtime validation from shared position, decimal and grouping definitions; retain internal currency/auto sentinels. Resolve reference symbols through the catalog without changing amount symbols.
- Consolidate existing 8/16 dp gesture thresholds, TopBar 88 dp action width and repeated More/Currency row metrics into named settings/theme configuration without changing rendered values. Keep screens presentation-only; no new dependency, network behavior, storage schema, finance-domain or workflow changes.
- Deterministic tests cover every supported Main, exhaustion, duplicate/Main rejection, removal/re-add, rapid/stale duplicate replay, option validation, symbols and named geometry. Source tests enforce shared eligibility and configuration usage.

- Owner approved the red Delete icon in Sub Currency Detail. Reuse the existing red palette values through a dedicated destructive foreground role in both themes, independent of the selected accent. Only the SVG stroke changes; keep the circle, border, background, dimensions, other actions and existing confirmation. Contrast and source regressions added; actual Solid/Liquid rendering remains a device check.

## Validation and review

- Required: deterministic catalog, formatting, collision/cancel, validation, independent Sub preferences, storage failure and concurrency, detail routes and navigation tests. Integrate with existing test scripts. Existing typecheck, theme, preview/governance, Expo dependency check and Android/iOS bundle CI; exact-head attribution and integrity checks from App 5032971.
- New deterministic preference, formatter and controller tests under `tests/theme/`, existing navigation and source-boundary tests extended. GitHub Actions will run these on the Draft PR. No feature checks are claimed passed until exact-head evidence is verified. Base push checks: [attribution](https://github.com/im-tnyx/TK-Money/actions/runs/47526644136), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47526644070), [mobile](https://github.com/im-tnyx/TK-Money/actions/runs/47526644091) passed. They are base evidence, not feature evidence.
- Independent review: Deferred until implementation candidate. Physical Android/iPhone, accessibility, navigation gestures and preference restart/failure acceptance remain pending. No merge authorization.

## Handoff

- Project reconciliation PENDING_SYNC: do not add a duplicate or change unverified fields. Read back canonical issue #21 board item when authorized capability exists; reconcile actual status.
- Candidate source and tests committed; perform exact-head CI, self/independent review as available and permitted live Expo preview. Record outcomes on the Draft PR and issue. Stop at Draft PR review; no merge.

- Prior head `9a79707ec31f304fa51c5eba0223fbc7d04a8c0a`: mobile, attribution fixtures, and both required App 5032971 checks observed successful; Codespaces live preview failed. These results apply only to that head. New refinement requires fresh CI and device acceptance.

- Prior head `827a9de965dc709763677ed5fad3144750c54ec5`: mobile bundle checks, attribution fixtures and both required App 5032971 checks observed successful before Add styling. Live preview was skipped; physical device acceptance remains pending. Revalidate new HEAD.

- Prior head `2507bd7ef352cc730acb0b5d1205cebfde78da8e`: mobile validation, attribution fixtures and both required App 5032971 checks observed successful before Delete action styling. Live preview skipped. Revalidate new HEAD; device acceptance remains pending.

- Prior head `f4b0b39ffc9e4f6e79b864e4f56d6e763773fdd4`: TypeScript/mobile bundles, attribution fixtures and both required App 5032971 checks observed successful; Codespaces and EAS preview skipped. These results do not validate the new reference-rate slice.

- Source read-back of summary commit `e7f3c32488e733aab7c65513c3344077da2fcd00` found malformed USD catalog text from a replacement-string expansion; the next corrective commit restores the complete four-entry catalog, preserves the original monetary symbols and tests the summary labels. Intermediate revision is not accepted; rerun checks on the corrected HEAD.

- Prior head `a7fe7db6fbb8febaac61eb2159b2f5abe830c158`: exact-head TypeScript/mobile bundles, attribution fixture/runner and both required App 5032971 checks verified successful. Codespaces/EAS preview skipped. The new Sub list slice requires fresh checks. Project board live read still unavailable; no Project field mutation requested.

- Prior head `c8d9278c61083d1a8bf8f50da6af134b7036108e`: [mobile job 145775088883](https://github.com/im-tnyx/TK-Money/actions/runs/47552477364/job/145775088883) failed at the empty-list source regression assertion because the new conditional Frankfurter source notice followed the card inside the guarded section. The assertion is updated to require that exact conditional notice inside the nonempty fragment, without dropping empty-state coverage. Compact-row and existing reference-row assertions also updated. New head CI and actual small-screen/font-scale/device checks remain pending. Local working tree/Codex shell and live Project board read unavailable via this connector; no Project field mutation.

- Prior head `1d5b447226b6d0a41dc1982cc5a0d2039f2af109`: exact-head TypeScript/mobile bundles, attribution runner/fixtures and both required App 5032971 checks completed successfully. Codespaces/EAS preview skipped. New formatting-label tests and device layout verification remain pending on the new head. GitHub-only connector; no local working tree or Codex shell. Live Project board reconciliation unavailable; no Project field mutation.

- Prior head `08e6699a38f80935e8c516c7b762ac53d0516c07`: TypeScript/mobile bundles, attribution runner/fixtures and both required App 5032971 checks observed successful. Codespaces preview skipped. New exact-head checks and actual device touch reproduction/acceptance remain pending. GitHub-only connector; no local working tree/Codex shell or live Project board access; no Project field mutation.

- Architecture audit of prior HEAD `deebc4cb317a611cfee63d1197520041ba9b018e`: read-only source review found no direct screen storage, fetch, finance calculation or navigation workflow. [Mobile job](https://github.com/im-tnyx/TK-Money/actions/runs/47554410293/job/145781232118) confirms Expo dependency, TypeScript, theme, preview (including dumb-screen boundary), Android and iOS checks passed. Both App 5032971 checks and attribution runner/fixtures passed. Preview jobs skipped. Active rulesets 28285552 and 28328823 remain unchanged. Fresh HEAD needs fresh checks; actual device/API/restart and independent review remain pending. GitHub-only connector; no local working tree or shell. Project #3 current live read remains PENDING_SYNC; prior In Progress verification retained, no Project field mutation or merge.
