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

## C6b proposal: explicit existing-loan opening position (not approved)

Owner Next continues Loan setup. C6a exact-head [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48345098970/job/148449876651) passed 256 theme + 194 domain + 579 data + 352 preview = 1381/1381 tests, locked install, Expo compatibility, TypeScript and both bundles; attribution fixtures passed. Existing owner-approved six-group objective retains separate financial decisions ([issue #9](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7520688984)). Review of current contract and available issue/PR discussions found no explicit approval of the Loan opening semantics. The following is a proposed design, not implemented financial policy.

| Field | Proposed meaning |
| --- | --- |
| Loan Amount | Original borrowed principal, positive under the existing new-input envelope |
| Outstanding Amount (one proposed required money field) | Actual remaining debt entered explicitly as of account setup, nonnegative; explicit zero allowed, blank is not zero |
| EMI Amount (optional) | User-entered installment amount, no schedule derivation |
| Processing Fees (optional) | Informational original terms; no automatic fee expense or financed amount |
| Interest Rate (%) (optional) | Retain entered rate text; annual/monthly meaning and calculation remain separately gated |
| First EMI Date | Entered original civil date; not proof of the next installment date |

Recommend the existing-loan snapshot model for this milestone: no automatic disbursement into Cash/Bank, no income/expense, no separate financed fee event and no automatic installment. For a newly borrowed amount, the user may explicitly enter its actual debt; a separate disbursement workflow is out of scope. Keep original principal/terms in immutable creation metadata and derive the current balance exclusively from ledger history. Do not cap outstanding by original principal without a separate product decision (accrued debt may exceed it); retain the existing new-input magnitude/currency envelope. If approved, positive outstanding produces a single negative opening entry, explicit zero produces no event. Opening is an existing position, not monthly activity. Use the shared single owner and versioned canonical receipt/recovery; choose actual receipt/schema versions only with the approved migration sequence.

Synthetic example: principal INR 100000, outstanding INR 75000, entered fee INR 1000 and EMI INR 5000. Proposed opening liability is INR 75000, signed balance INR -75000, no Cash/Bank movement, no income/expense, and no extra fee debt. Net Worth contribution INR -75000. No conclusion about remaining installments, interest/principal allocation or next due date. These are proposed acceptance cases, not observed runtime behavior.

UI decision: retain existing Name, Loan Amount, currency, EMI/date and More Details fields; add only explicit Outstanding Amount using the same shared money field and currency reset/admission if the owner approves this model. Never use a default equal to principal or an inferred zero. Alternative is to deliberately redefine the existing Loan Amount as actual outstanding and make original principal optional; that is a different product decision, not an implicit interpretation.

C6b remains blocked on explicit owner approval of the opening model, including fee treatment and the additional field. No change to source code, UI, persistent schema, identities, loan ledger, live native owner or Save activation in this decision-only slice. Schedule, fee posting, actual disbursement, repayment and rate calculation contracts remain separate future decisions.
