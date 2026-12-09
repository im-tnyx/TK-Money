# Borrowed Loan Add Account (C6)

Status: C6a non-posting entered-terms candidate, not a financial Save or persistence activation. Owner Next Go after Wallet final audit, existing [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31), baseline `b8690e7e709229cafd2aaa2cf1236ce2ba020742`.

## Existing UI and approved boundary

The existing borrowed-only [LoanFields](../../src/features/accounts/loan-fields.tsx) has Name, Loan Amount (principal), Currency, optional EMI Amount, First EMI Date, and More Details with optional Processing Fees and Interest Rate (%). Preserve the form, field labels, calendar, currency reset, existing amount cap and design system. No additional lender, payment account, direction, outstanding or tenure field is introduced in C6a. [Finance domain](FINANCE-DOMAIN.md), [amount policy](ACCOUNT-AMOUNT-POLICY.md), and [account persistence](ACCOUNT-PERSISTENCE.md) expressly defer Loan outstanding/schedule/fee/disbursement rules. Existing entered principal is NOT evidence of outstanding debt.

## C6a: entered terms

[Domain terms](../../src/domain/accounts/loan/entered-terms.ts) validate a normalized name, supported currency, entered principal and separately optional EMI/fee amounts with the existing unsigned seven-whole/two-fraction digit envelope. No implicit rounding. Blank optional values remain null, explicit zero remains zero. A zero principal fits the existing input envelope only; no valid-debt or Save conclusion. Rate is optional complete unsigned ASCII decimal percentage text, preserving precision exactly; no period, scale, cap, rate conversion or financial computation adopted. Date is a valid Gregorian civil date, not proof of a lender schedule. Reject undeclared fields, including outstanding, balance, rate period and IDs. Immutable entered terms contain no event, account identity, receipt or posting plan.

[Form adapter](../../src/features/accounts/application/loan-form.ts) captures the real retained Loan draft, including collapsed More Details values, raw revisions/text and allowed currencies in the origin. Reject stale/rejected input, active overlays or unavailable interaction. Currency reset retains the existing behavior; no FX or financial conversion. Loan remains excluded from V8 Save and all live owner/provider routes. Twelve new domain/form cases cover exact amounts, zero/null distinction, currency and origin, invalid inputs, date, optional fields and form/reducer integration. No migration or identity version reserved.

## Financial decision gate before C6b

Need explicit owner approval of Loan opening model before a durable command or schema:
- Distinguish actual outstanding on the effective date from original principal. Decide whether setup records a newly disbursed loan or an existing loan; for an existing loan, obtain explicit outstanding evidence rather than deriving it.
- Decide whether fees are informational, separately paid or financed, and whether a disbursement posts a corresponding asset movement.
- Define EMI/rate period, exact decimal representation, rounding mode/point, first installment, month-end and final-installment rules before schedule calculation. Optional entries are not authority to fabricate a schedule.
- Preserve negative signed liability only for approved actual outstanding, not a second mutable balance. Reuse common ledger and same serialized owner; do not reserve a permanent migration number until the approved contract exists.

These are unresolved policy gates, not adopted decisions. No automatic postings, new account rows, reminder activation, native integration or production data. After approved opening/metadata contract, extend existing versioned storage/runtime in separate reviewable slices; Investment and final all-six-group acceptance remain pending.
