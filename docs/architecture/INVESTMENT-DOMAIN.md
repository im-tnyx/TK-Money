# Investment account domain

## C7a: entered terms only

Approved scope: existing [Investment form](../../src/features/accounts/investment-fields.tsx), with Name, Currency, Amount, Start Date and optional Tenure (Months). Preserve all UI fields, existing shared currency/date controls, layout and account group selection. Investment's existing structural classification is asset, but **no Investment financial position is admitted** by this slice.

| Input | Typed entered fact |
| --- | --- |
| Name | Shared normalized, nonblank name, current 30 UTF-16-unit input cap |
| Currency | Existing posting currency (INR, USD, EUR or GBP); selected currency must be enabled in the current form preferences |
| Amount | Required complete unsigned ASCII decimal; exact integer minor units and current seven whole-digit input envelope; explicit zero allowed as a fact, never inferred from blank |
| Start Date | Valid Gregorian civil date, independent of the clock; no eligibility or origination policy inferred |
| Tenure (Months, Optional) | Shared zero-to-three ASCII digit input grammar; blank becomes null, explicit 0 remains 0, other values 1..999; leading zeros are preserved in the raw form origin |

The pure [entered-terms capture](../../src/domain/accounts/investment/entered-terms.ts) and [form adapter](../../src/features/accounts/application/investment-form.ts) return immutable typed facts only. Use the [shared amount policy](ACCOUNT-AMOUNT-POLICY.md), existing Money parser and civil date validator. The shared tenure grammar lives in the domain; the draft reexports the same API. Capture actual retained draft, raw text, enabled currencies and form/money/edit revisions. Reject foreign groups, malformed or extra fields, stale/blocked interaction (caller-supplied gate), unfinished overlays and rejected money edits. No identity generation, clock read, account or ledger plan, opening amount, market valuation, returns or cash flow. Existing UI remains unchanged. A valid form value is deliberately excluded from legacy and V9 financial Save.

## C7b decision gate (not approved)

Before creating a financial command or migration, decide what Amount means (recorded existing investment position versus contribution/cost versus observed market value); choose the effective opening date, explicit-zero eligibility, and future-date admission. The optional tenure does not define maturity, interest, yield, redemption, FX, revaluation, units, holdings or security identity. Do not infer a transfer, expense, income, return or actual asset balance from these entered facts. A possible Basic Investment contract is one explicitly confirmed existing same-currency recorded asset position, with no funding-side or return event; this is a proposal only. No claim that entered capital equals current market value. Preserve optional metadata and signed ledger semantics. Review owner approval before C7b/C7c and future persistence/atomic recovery/Runtime V10, read integration and all-six-group acceptance.

See [C7 task brief](../../.ai/tasks/2026-12-09-investment-domain.md), [finance rules](../../.ai/core/finance.md) and [Loan task](../../.ai/tasks/2026-12-09-loan-domain.md). Native activation is separate.

## C7b: proposed Basic Investment opening position candidate (2026-12-09 IST)

The owner requested C7b on the existing Draft PR #31 after the C7a input foundation. This authorizes the bounded domain candidate, not a new durable write contract. The earlier decision gate remains effective for actual financial Save until the owner accepts these specific semantics.

| Decision | Proposed Basic v1 behavior |
| --- | --- |
| Explicit model | `recorded-existing-position-v1`; never silently choose cost, market value or a security-specific valuation model |
| Amount | User asserts the existing recorded same-currency asset position on the effective date; do not equate it with acquisition cost, total contributions, profit or market value |
| Start Date | Original informational date retained exactly; it must not follow the explicit proposed opening effective date |
| Opening date | Explicit civil as-of date supplied to the pure domain; future editor must obtain its own current local date, bind exact origin/date and reject stale or future start dates; no historical posting on the original start date |
| Positive amount | Exact positive signed Money candidate; future persistence would require one opening event only, not an income, expense or funding transfer |
| Explicit zero | Allowed candidate for no recorded position, only after confirmation; no zero opening event and no automatic closure/maturity claim. Blank is rejected by C7a |
| Tenure | Optional entered month count only; preserve blank versus explicit zero; no maturity date, accrued return, redemption or change in amount |
| Currency | Same entered posting currency and precision; no FX or cross-currency arithmetic |

The [pure opening candidate](../../src/domain/accounts/investment/basic-opening.ts) prepares a confirmation-required preview from the original raw entered terms, explicit model and as-of date, then recomputes them to check the exact `basic-investment-existing-position-confirmed-v1` assertion and semantic key. Preview contains no opening amount or event requirement; confirmed candidate contains the exact entered amount as positive/zero Money and whether an opening event would be required. Wrong model, before-start date or mismatched assertion never produce a confirmed candidate. Malformed shape, missing/extra fields, invalid civil dates, unsupported currency or amount fail closed. The confirmation binds normalized facts including tenure and the effective date. Raw text equivalence is intentional at this semantic boundary; the C7a form origin binds exact raw text, revisions and enabled currencies separately. The key is not authorization, a signature, credential or real user action; never log or send it off-device. A future application must obtain affirmative user confirmation, independently revalidate current origin, date and exclusive runtime ownership before new command admission. No clock, identity allocation, ledger event, history mutation, schema, receipt, runtime or UI change. Existing basic opening policy continues rejecting Investment. Existing six-group activation and historical/retained decoding remain separately gated.

Example (synthetic): existing recorded amount INR 100,000.25, start 2025-12-09, optional 36 months, proposed effective date 2026-12-09. If the user confirms the stated recorded position, the candidate is INR +10,000,025 minor units. The future opening would be dated 2026-12-09 only; no inferred income, expense, transfer or return. A confirmed explicit INR 0 produces no opening event. These semantics are proposed pending explicit owner acceptance before C7c durable command/receipt. Never register a new receipt version or reopen old history based solely on this preview.

C7c must separately define versioned canonical command, strict new-write versus retained structural decoding, original evidence, explicit identity/date rules, exact replay and conflict behavior. Do not broaden generic basic-account ledger eligibility or change native storage here.

## C7c: canonical Basic Investment command and receipt candidate (2026-12-09 IST)

Owner asks for Canonical Create Command & Receipt immediately after C7b's approval-gated handoff. Interpret this as authorization to proceed with the stated recorded-existing-position contract for this isolated codec only; no new financial semantics or actual storage/Save authorization. The [create codec](../../src/domain/accounts/investment/create-codec.ts) introduces independent payload version 7 (not SQLite schema v7 or a registration). Only kind investment, fixed v1 model, INR/USD/EUR/GBP with two posting decimals, exact raw terms, supplied opaque account/create/opening identities, effective civil date, canonical recorded UTC timestamp and recomputed exact confirmation are admitted. Start date remains metadata. Positive position plans exactly one positive opening entry on the effective date; explicit zero is active with null opening. No income, expense, transfer, return, cost basis, market valuation, or maturity. No clock or identity allocation; create/opening operation keys must differ. Cross-record/global uniqueness, aggregate overflow and persisted history are future storage obligations.

New admission checks existing name/amount/tenure product envelope; retained structural decoding preserves exact historical safe-integer money and names independently of current caps, with v1 tenure grammar fixed to blank or up to three ASCII digits. Retained decoding never admits a new operation. Normalize admitted amount to two decimal places and tenure to canonical integer text or blank (distinct from zero), retain typed facts. Immutable canonical command JSON and independently reconstructed canonical receipt evidence bind original terms, model, effective date, confirmation, IDs and opening position/event requirement. Require byte-exact canonical snapshot JSON and evidence, reject version mismatch, altered data, malformed or extra fields and replay conflict; equivalent normalized inputs can replay only with the same full canonical command. The semantic confirmation is neither a signature nor actual user consent. The future application must bind fresh local date, exact form origin and affirmative action; future storage must verify original receipt, authoritative rows and recovery state in the same serialized transaction before returning success.

No schema, receipt dispatch registration, migration, runtime, generic ledger eligibility or native composition change. Existing V9 rejects Investment. C7d requires separately authorized isolated SQLite evidence/migration design; prior versions stay intact.
