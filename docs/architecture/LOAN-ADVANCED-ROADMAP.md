# Advanced Loan Setup roadmap

> **Delivery scope note (proposed Branch 01):** This document preserves the approved domain policy and historical PR #31 design/implementation evidence. Branch 01 delivers only pure finance domain code and its tests. References to storage, application/UI integration, native activation and later-stage results are historical or future-scope evidence, not capabilities delivered or acceptance verified by this branch. References to files not yet delivered point to the frozen source for traceability. Production and further financial behavior remain separately gated.

**Status:** Deferred / future focused work. Not implemented, not required for Basic Loan completion in PR #31.

**Source of direction:** Owner requests on 2026-12-09: schedule-first Loan setup without mandatory manual outstanding, historical principal/interest split, Flat and Reducing Balance, changes in interest rate, and additional charges including bounce charges. Owner subsequently requests finishing a small extensible basic setup now and implementing advanced work later on a separate focused branch. See [Loan domain decision history](LOAN-DOMAIN.md) and [C6 task brief](../../.ai/tasks/2026-12-09-loan-domain.md).

**Future branch:** suggested `feat/loan-advanced-setup` (name is a proposal only). Create it only on explicit owner authorization from the then-verified integration baseline; record actual base SHA, focused issue/PR, assigned scope, ownership, dependencies and acceptance criteria at that time. Do not create the branch or begin advanced implementation in PR #31. Preserve Basic Loan records and existing receipt/recovery semantics.

## 1. Product objectives

- Preserve the existing shared Loan UI and theme; add advanced controls incrementally only when needed.
- Original principal, remaining principal, accrued/scheduled interest, confirmed principal/interest payments, assessed charges, paid charges, and total due remain distinct.
- Loan entered after origination can show a retrospective schedule and reconcile actual payment history without mandatory manual outstanding or invented historic transactions.
- Interest method (Flat / Reducing Balance) and rate behavior (Fixed / Floating) are independent. No conversion between quoted flat and reducing rates by assumption.

## 2. Focused delivery slices

| Slice | Scope | Acceptance / required decision |
| --- | --- | --- |
| A1 Model and compatibility | Versioned terms, model and rate conventions; migrate existing basic records without rewriting original facts | Explicitly supported lender models; unknown terms remain unavailable; exact retained replay and additive schema verification |
| A2 Flat and reducing schedules | Exact decimal/rational interest, monthly periods, tenure or EMI input, final installment | Document calculation base, rate period, term, rounding, month-end anchor and final-payment rule; test zero rate, short months, leap dates, insufficient EMI and overflow |
| A3 Rate history | Initial rate and dated increases/decreases, effective dates and audit trail; EMI versus tenure revision | Confirmed history immutable; no inferred backdated rate or automatic full-period treatment of mid-period changes; define daily/stub conventions separately |
| A4 Charges | Origination fees, other charges, bounce, late/penal, prepayment, foreclosure | Distinct typed dated records, stable identity, assessed/partially paid/paid/waived/reversed states; explicit lender rules and evidence, no charge inferred from overdue date alone |
| A5 Historical reconciliation | Past/future calculated rows, paid-through confirmation, actual payments, missing/late installments, prepayments and corrections | Separate estimated from confirmed, retain actual allocation and provenance, no historical cash/expense duplication, no fabricated payoff |
| A6 Advanced repayment | Confirm allocation among principal, interest and actually paid charges; partial/extra payments and closure | Same-owner atomic posting, principal transfer is not expense, interest/paid charge treatment and priority explicitly approved; exact idempotency/recovery and reversals |
| A7 Detail and reminders | Statement, summary, next EMI, due interest, unpaid charges, total due, repayment and reminder controls | Use shared UI, accessible and currency-exact display; lifecycle/permission/device tests; no automatic posting or notification delivery guarantee |

Each slice requires a bounded brief and independently reviewable change. A later slice must not retroactively reinterpret the basic contract or overwrite confirmed ledger facts.

## 3. Accounting and calculation invariants

- Use integer currency minor units, exact rational or BigInt intermediate arithmetic, documented rounding mode and boundary, safe range checks and separate currency buckets. No floating point accumulation of debt.
- Flat interest uses contractual original-principal basis and term/allocation convention; reducing interest uses remaining principal. Fixed/floating and flat/reducing are separate dimensions. Do not claim universal lender equivalence.
- Rate history preserves original rate, effective-date revisions, confirmation/source and calculation convention. Recalculate only applicable unconfirmed/future periods; explicit corrections to confirmed history.
- A fee is not principal repayment. Do not capitalize charges or charge interest on charges without an explicitly supported agreement. Do not double-count fees included in EMI or original terms. Store origination charges separately from later servicing assessments.
- Charge calculation needs actual assessment or approved explicit rule, with stable identity, applicable dates, conditions, amount, cap/tax/grace policy if relevant and lifecycle evidence. Missed EMI does not prove a bounced debit, repeated charge or payment.
- Total paid = confirmed principal + interest + separately paid charges. Total due uses supported currently due amounts, not all remaining principal or an assumed foreclosure quote. Keep actual versus estimated amounts clearly labeled.
- No automatic historical or recurring financial posting. User-confirmed actual allocations and approved accounting rules are required before writes. Use one existing SQLite owner, canonical commands, exact receipts and serialized recovery. No separate finance database or mutable duplicate balance.
- Preserve migrations/old receipt decoding, confirmed history, original terms and recovery lanes. Validate later migrations against actual prior basic schema and history. Do not reserve schema/receipt numbers before the applicable contract and migration sequence are approved.

## 4. Regression fixtures retained from the design discussions

All amounts synthetic, INR, full monthly periods, constant 12% nominal annual rate, original principal 100000.00 and EMI 5000.00. Reducing example uses per-period interest half-up to minor units. First due after one full monthly period; twelve installments assumed paid on time only for this illustration.

| Period | Expected EMI | Reducing interest | Reducing principal | Closing principal |
| --- | ---: | ---: | ---: | ---: |
| 1 | 5000.00 | 1000.00 | 4000.00 | 96000.00 |
| 2 | 5000.00 | 960.00 | 4040.00 | 91960.00 |
| 3 | 5000.00 | 919.60 | 4080.40 | 87879.60 |
| 12 | 5000.00 | 537.33 | 4462.67 | 49269.99 |

Total scheduled principal 50730.01, interest 9269.99, payments 60000.00 and remaining principal 49269.99; not 40000.00. Flat comparison has 1000.00 interest per full period on original principal under the stated nominal assumptions, with contractual tenure and allocation still required. An independently assessed 500.00 bounce charge leaves remaining principal unchanged; if confirmed separately paid, total paid is 60500.00; if unpaid and currently due, it contributes to due charges instead. Rate revisions 12% to 13% to 11.5% must retain the initial rate and both effective dates. No assumption that calendar dates alone establish actual payments.

Also cover rate changes at and within period boundaries, different EMI/tenure revision policies, unknown rate/EMI, zero-rate loans, irregular first period, month-end/leap-year due dates, final partial EMI, unsupported accrual, late/partial/missed payments, waiver/reversal, prepayment, fee financing only when explicitly supported, duplicate assessment/payment, concurrent edits, overflow, rollback, lost commit response, restart and historical corrections. Test exact component reconciliation and no duplicate or unsupported postings.

## 5. Future approval and implementation gates

Before each advanced financial contract, approve lender-specific conventions and behavior: flat allocation and tenure, nominal/effective rate and rate period, day-count/first stub and mid-period revisions, EMI/tenure policy, rounding, penalty/fee/tax/waiver and financing treatment, payment allocation and partial/prepayment rules, historical confirmation and foreclosure. Unknown conventions stay unsupported; no automatic fallback.

Future work depends on a verified Basic Loan baseline, migration and receipt compatibility review, same-owner admission and existing security/integrity/device gates. Record exact tested SHA and environment, focused tests, independent review, and actual Android/iOS acceptance. Keep the roadmap deferred until explicitly authorized; it is not a claim of completed implementation or release approval.
