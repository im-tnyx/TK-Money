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
