# Borrowed Loan Add Account (C6)

Status: C6a entered-terms validation verified. Current milestone is Basic Loan Setup only; see the latest scope decision below. Advanced Loan requirements are retained in [LOAN-ADVANCED-ROADMAP.md](LOAN-ADVANCED-ROADMAP.md) for a separately approved future branch. No Loan financial Save or persistence activation yet. Owner Next Go after Wallet final audit, existing [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31), baseline `b8690e7e709229cafd2aaa2cf1236ce2ba020742`.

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

## C6b earlier proposal: explicit existing-loan opening position (superseded)

Historical decision record only. The owner subsequently rejected requiring manual outstanding; follow the latest schedule-first section below instead. Do not implement the mandatory Outstanding Amount field.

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

## C6b owner direction: schedule-first Loan setup and historical statement

Owner correction in the current conversation: the existing Loan UI already exists; many users do not know their outstanding amount. Keep Loan Amount as original principal and derive the installment principal/interest split and remaining principal using the original start date, EMI dates, EMI terms, processing fees and other charges. A Loan entered a year after origination should be able to show its retrospective calculated statement. Never subtract the entire EMI from principal. Supersedes the required manual Outstanding Amount proposal. This records the owner's product direction, not adoption of a specific lender interest convention or approval to invent historical payments.

### Form scope

Retain the existing LoanFields, shared money inputs, date picker, currency reset, More Details and design tokens. Existing first EMI date, principal, optional EMI, processing fee and interest rate fields stay. Add Loan Start Date and Other Charges using the existing shared components in a subsequent source slice; no mandatory outstanding input, no unrelated redesign. Preserve unknown optional values as null rather than zero. Proposed placement: Loan Start Date near First EMI Date, Other Charges in More Details. Existing rate and EMI may be optional for entered terms; a calculated schedule is unavailable until the inputs required by its chosen model are known. An explicitly entered zero rate is distinct from an unknown rate. Validate start and first EMI dates and preserve the originally selected civil day/month-end anchor. No new tenure, lender or payment-source field in this approved direction.

### Separate terms, calculated schedule and actual history

- Original principal and entered terms are separate from outstanding principal and any lender payoff amount. Store processing fees and other charges separately; do not assume they were paid, financed or included in principal. No automatic fee expense, fee capitalization, disbursement, or double counting. Treatment of fees/charges remains a financial decision gate.
- Proposed first supported calculation model: fixed-rate, monthly reducing balance, nominal annual percentage with exact rational monthly rate (annual percentage / 1200). Use integer minor units and exact rational/BigInt arithmetic; proposed half-up rounding of each period interest to currency precision, then principal component = payment minus interest, remaining principal = previous principal minus principal component. Final installment is capped at remaining principal plus that period's interest, not a full EMI overpayment. Zero interest is an explicit valid input. Non-amortizing EMI, unsupported rate conventions, unknown EMI/rate, overflow and unsupported first-period terms produce an explicit unavailable/unsupported result rather than invented payoff. These conventions are proposed for the next engine; not yet an approved universal lender formula. Do not silently interpret flat rates or variable/daily-accrual loans as fixed monthly reducing balance.
- Schedule dates are civil monthly due dates, anchored to original first-EMI day with short-month clamping without drift. First EMI Date is not Loan Start Date. A full-month example assumes one complete month from start to first due date. Irregular first periods require an explicit lender-compatible day-count/stub rule; do not ignore the start date or silently charge a full month. Define supported horizon/work limits and final installment behavior before implementation. Historical projection uses explicit as-of date, not the number of elapsed 30-day intervals.
- Calculated statement rows should include installment index/date, opening principal, expected EMI, interest portion, principal portion, closing principal and payment status. Cumulative amounts are exact sums of the displayed minor-unit components. Calculate future and past scheduled rows from the same deterministic terms. A date being in the past proves a scheduled due date, not payment. For an existing Loan entered later, the statement may show the estimate assuming all due installments were paid on time, clearly marked as estimated/scheduled, never automatically label them paid. Propose a separate user-confirmed paid-through or actual-payment history reconciliation workflow (not mandatory outstanding entry). Missed/late payments, prepayments, changes in rate, fees, moratorium and lender rounding require actual history or supported adjustment rules. Actual principal/interest paid and verified ledger balance must not be inferred from the calendar alone.
- Keep calculated outstanding separate from the verified signed liability ledger and label any unconfirmed projection; unknown is not zero. After an explicitly approved and reconciled historical baseline, represent confirmed remaining principal through the existing single-owner opening contract without replaying historical Cash/Bank movements or expenses that were never recorded. Do not automatically backdate transactions or create double counts. Future actual repayment contract should separate principal transfer (not expense), interest expense and explicitly paid charges, atomically under one operation identity. Past historical statement, confirmed facts and future planned rows are distinct; no implicit recurring posts.

### Deterministic synthetic acceptance example

Proposed fixed monthly example: INR 100000.00 original principal, 12% nominal annual interest, INR 5000.00 EMI; start 2025-12-10, first EMI 2026-01-10, as-of 2026-12-10 after the twelfth scheduled installment. Assumes full monthly periods, unchanged terms and all 12 installments paid on time; no fees/charges. With per-installment interest half-up rounded to minor units:

| Installment | Opening principal (INR) | EMI (INR) | Interest (INR) | Principal (INR) | Closing principal (INR) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 100000.00 | 5000.00 | 1000.00 | 4000.00 | 96000.00 |
| 2 | 96000.00 | 5000.00 | 960.00 | 4040.00 | 91960.00 |
| 3 | 91960.00 | 5000.00 | 919.60 | 4080.40 | 87879.60 |
| 12 | 53732.66 | 5000.00 | 537.33 | 4462.67 | 49269.99 |

Total scheduled payments 60000.00, interest 9269.99, principal 50730.01, remaining principal 49269.99. Principal remaining is not 40000.00. Verify sum of principal plus interest equals total installments, original principal minus cumulative principal equals remaining principal, exact cents, and distinction between schedule and actual. Include additional zero-rate, missing terms, short-month/leap-date, irregular first-period, final partial EMI, insufficient EMI, late historical entry, and no-auto-posting cases.

### Next implementation order

1. Extend existing retained Loan draft/form for start date and optional other charges, sharing amount and calendar admission; no manual outstanding, no new UI system.
2. Finalize explicit rate/rounding/calendar/first-period contract; implement pure deterministic amortization engine and retrospective statement projection with focused tests.
3. Define historical reconciliation and verified opening evidence; then approved canonical creation receipt, additive migration, atomic Save/recovery and shared list/detail.
4. Separate future repayment, reminders and actual statement handling. Preserve Investment and all-six-group acceptance and Credit Card Reminder/Billing/Pay roadmap.

This documentation-only change records the owner's schedule-first direction. No application source, UI, migration, financial write, identity allocation, native owner or Save activation has changed. Exact rate period/model, rounding, irregular first period, fees/charges and historical confirmation policy are still explicit design decisions, not silently adopted financial rules.

## C6c owner direction: interest methods, rate history and charges

Owner extends the schedule-first Loan direction: calculate other charges including bounce charges, support interest increases/decreases, and support Flat and Reducing Balance interest methods. Manual outstanding remains non-mandatory. Extend the existing shared Loan form and detail management rather than introducing a separate UI system. The following architecture is the proposed implementation contract; lender-specific calculation conventions must be explicit, not assumed.

### Separate interest method and rate behavior

- Interest method: flat (contractual original-principal base) or reducing balance (remaining principal base). No implicit conversion between quoted rates, and no claim that a flat nominal rate is the equivalent effective reducing rate.
- Rate behavior: fixed or floating/variable. Persist the initial quoted rate and append dated rate revisions, preserving original terms, effective date, source/confirmation and the calculation convention. A new rate does not rewrite confirmed historical allocations. Recalculate only the applicable unconfirmed/future periods, preserving the prior revision for audit. Backdated corrections to confirmed history need explicit reconciliation/adjustment, not silent mutation. Mid-period changes require an explicit accrual convention; do not automatically apply a new rate to the whole month.
- Proposed annual nominal percentage representation: exact decimal/rational, with currency-precision rounding at the documented period boundary. Flat schedules require the contractual term and allocation/rounding rules when necessary; reducing schedules require a supported payment amount or tenure-based EMI rule. Missing terms, unknown rate periods, conflicting rate revisions, or unsupported lender conventions return explicit unavailable/unsupported results. Do not infer rate, method, or tenure merely from an entered EMI.
- Floating-rate revisions can change EMI or remaining tenure per lender terms. Model the revision policy explicitly; retain the confirmed repayment history. The first implementation may support only explicitly admitted full-month conventions; no fabricated daily/stub accrual or guaranteed payoff dates.

### Charge lifecycle and accounting

Keep origination processing fees and other charges distinct from dated servicing charges (bounce, late/penal, other). Propose a typed charge record with immutable identity, amount/currency, assessed/effective date, reason/type, optional associated installment, and lifecycle evidence (assessed, partially paid, paid, waived/reversed). User-entered assessed charges and supported explicitly configured charge rules are different evidence; a late due date alone does not prove a bounced debit or an assessed fee. Never infer a lender charge amount, tax, grace period or repeated fee from the calendar alone. Charge calculation rules require explicit inputs and stable identity to prevent duplicate assessments on retry. Preserve charge reversals/waivers and avoid counting an origination charge again as a servicing event.

Separate principal, accrued/scheduled interest, confirmed interest paid, assessed charges, charge payments, and unpaid charge balance. Charges are not principal reductions. Do not capitalize a fee into principal or apply interest to charges unless the supported contractual treatment explicitly authorizes it. A proposed actual payment allocation must be confirmed against the lender terms; do not hard-code a universal charges/interest/principal allocation priority. Atomic repayment posts only the verified principal transfer, interest expense and actually paid charge components exactly once under the shared owner. Existing balance and historical posting gates remain; no automatic cash movement or posting.

### Derived statement and acceptance examples

Expose Original Principal, Principal Paid, Interest Paid, Charges Paid, Total Paid, Remaining Principal, Due Interest, Unpaid Charges and Total Due as separately defined values. Total Paid = confirmed principal + interest + separately paid charges; no double count when an EMI already includes a charge. Total Due includes only amounts currently due and supported by known installment/interest/charge evidence; it is not automatically the same as all outstanding principal or a lender foreclosure quote. Unknown values stay unavailable, not zero. Scheduled/estimated values must be labeled separately from confirmed amounts.

Synthetic full-month example: original principal INR 100000, nominal annual rate 12%, EMI INR 5000. At constant 12%, flat interest basis gives INR 1000 per full month (subject to contractual term/allocation); the reducing example gives INR 1000, 960 and 919.60 for the first three months. Under the earlier reducing example's assumptions, twelve installments total INR 60000, principal 50730.01, interest 9269.99, remaining principal 49269.99. A separately assessed INR 500 bounce charge leaves principal unchanged; if unpaid, it contributes INR 500 to unpaid charges and to due amounts only when due. If separately confirmed paid, total paid becomes INR 60500 and remaining principal is unchanged. These are illustrations, not actual lender quotes. A rate revision from 12% to 13% and later 11.5% must preserve the initial rate and both effective dates; recalculate only supported periods with verified assumptions.

### Revised implementation sequence

1. Extend the existing draft/form with Loan Start Date and Other Charges, explicit interest method/rate behavior and model-specific optional tenure input where necessary; use shared date/money/selection components and preserve existing layout. Proposed field placement is not a UI redesign approval.
2. Define exact versioned model admissions, decimal/rounding and calendar conventions; implement deterministic flat/reducing schedule engines, dated rate revisions, and charge calculation/admission as separately testable domain components. First-period, mid-period, rate-reset/EMI/tenure and final-payment conventions must be explicitly supported or rejected.
3. Historical schedule/actual-payment reconciliation, charge lifecycle, statement projections, then approved SQLite canonical receipt, atomic Save/recovery and shared list/detail integration.
4. Actual repayment and reminders with confirmed allocation and idempotency; preserve existing Credit Card and all-six-group roadmap.

This section supersedes any earlier limitation that Loan must support only fixed reducing balance. Owner approves the broader product direction, not unstated universal lender formulas, automatic assessments, historic posting or fee capitalization. No source/UI/storage/financial change is made in this documentation slice.

## Current owner scope: Basic Loan Setup first, Advanced Loan later

Owner explicitly requests a small, extensible Loan setup in PR #31 and defers the complete advanced Loan implementation to a separate focused branch later. This is the controlling implementation scope. The earlier C6b/C6c schedule, rate-history and charge discussions are retained as design history and future requirements, not requirements to implement all at once in this PR. The mandatory manual Outstanding Amount proposal remains superseded. See the [Advanced Loan roadmap](LOAN-ADVANCED-ROADMAP.md).

### Basic Loan acceptance target (proposed narrow technical baseline)

- Reuse the existing Loan form, shared money/date components, theme, owner, journal and account list/detail. Retain Name, Currency, Loan Amount, EMI Amount, First EMI Date, optional Interest Rate and Processing Fees. Add Loan Start Date and a single optional Other Charges input only as needed by the basic contract; no advanced settings screen or mandatory Outstanding Amount.
- Keep original terms separately typed and versioned, with unknown optional values distinct from explicit zero. Fees and other charges are entered information, not automatic additional debt or proof of payment. Do not add placeholder tables or unimplemented service interfaces solely for future features.
- Recommended initial calculation subset: explicitly identified fixed-rate monthly reducing balance with a known EMI, nominal annual rate, supported full monthly periods, deterministic minor-unit rounding and a capped final installment. A zero rate must be explicit. No inferred flat/floating rate, no subtraction of the entire EMI from principal, no guessed schedule for incomplete terms or unsupported conventions. The exact calculation contract must be approved before implementing financial Save; this recommendation is not a universal lender formula.
- A simple retrospective scheduled statement may display expected principal, interest and remaining principal. Past scheduled installments are not automatically paid. A separately confirmed paid-through baseline or equivalent verified history is required before recognizing an opening debt in the ledger. No mandatory manual outstanding input. If terms are insufficient, retain an explicit unavailable/unconfirmed calculation rather than a fabricated zero balance or a falsely verified liability; define durable incomplete-setup behavior before Save.
- Use immutable original terms, explicit calculation-model/version identifiers, exact Money, civil dates and a pure deterministic projection separated from actual ledger evidence. Keep receipt/replay and schema verification on the existing single database owner. Add only approved additive migrations at the appropriate sequence; do not reserve advanced schema versions now.
- Basic completion requires validated form, approved opening semantics, atomic SQLite Save and restart/replay recovery, correct verified account list/detail, and targeted regression tests. Live activation remains under the combined six-account and physical/security/integrity gates. Loan reminder/actual repayment and advanced loan calculations are not prerequisites for this basic slice. No automatic cash movement, historical posting, duplicate charge or fee capitalization.

### Scope boundary and handoff

Defer Flat Interest schedules, Floating Rate and dated changes, EMI/tenure revision, daily/stub accrual, missed/bounced installments, charge lifecycle and automatic charge rules, partial payments, prepayment, foreclosure, reconciliation of complex historical statements and actual Loan repayment/reminders to the separately focused Advanced Loan work. Preserve those requirements and their acceptance cases in the linked roadmap. An unsupported method is unavailable, never silently treated as the supported method.

Next in PR #31: finish the narrow Basic Loan form and approved basic calculation/opening contract, persistence/recovery and list/detail, then Investment and the existing integration roadmap. Keep Credit Card Reminder Owner/Save/Bell, Billing, Amount Due and Pay work visible. No future branch or PR is created now; the owner will authorize that later from the then-verified integration baseline.

This is a documentation-only scope decision. No app source, UI, schema, ledger, dependencies or native owner are changed.
