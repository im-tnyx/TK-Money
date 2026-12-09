# Credit Card domain — C5a

Status: proposed design, not implemented or approved as a posting policy. 2026-12-09 IST.
Tracking: [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), [Issue #10](https://github.com/im-tnyx/TK-Money/issues/10), [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31).
Baseline: `2dd6ba96acc81041bb76e3f24db9cb5fcd6aa531` on `feat/finance-domain-foundation`.
The owner requested Credit Card design next, before Wallet. This authorizes design preparation only. Bank C3e/C3f6 physical acceptance, independent review and V5 native activation gates remain outstanding; no change to their evidence, order of activation or existing synthetic database.

## 1. Current contracts and observed implementation

- [Finance domain](FINANCE-DOMAIN.md): FD-03/05/06 are partial; Credit Card is an immutable liability classification, not an admitted basic opening/transfer endpoint. Signed ledger entries are the authoritative posted position. No inferred debt from limit minus availability.
- [Account persistence](ACCOUNT-PERSISTENCE.md): each special group needs independent approved creation, storage, history and lifecycle contracts. [Amount policy](ACCOUNT-AMOUNT-POLICY.md) admits nonnegative card limit inputs only, not card debt/overlimit/credit-position semantics.
- [Existing draft](../../src/features/accounts/credit-card-draft.ts) collects name, currency, availableLimit, creditLimit, billingDay (Billing Cycle Start Date, default 1) and dueDay (Payment Due Date, default 15). The day selector is 1–31 only. [Draft tests](../../tests/theme/credit-card-draft.test.ts) explicitly reject the superseded outstanding field and preserve currency-reset semantics. Do not silently reintroduce it or derive it from limits.
- [Account overview](../../src/features/accounts/account-overview.ts) has two presentation columns, Balance Payable and Outst. Balance. [Preview](../../src/features/accounts/account-overview-preview.ts) uses independent explicitly synthetic values; not a debt calculation. [Basic history](../../src/domain/ledger/history.ts) intentionally excludes special accounts.
- [Native provider](../../src/platform/accounts/accounts-provider.tsx) remains the opt-in synthetic V3 owner. V5 lifecycle integration is tested in isolated fixtures, not activated. Production writes remain disabled.

## 2. Proposed bounded financial rules (owner decision required)

| Concept | Proposed meaning / invariant |
| --- | --- |
| Account | Stable opaque ID, canonical nonblank name, immutable credit-card type and posting currency; reuse common Account and Money. |
| Credit Limit | Issuer-confirmed facility size, not an asset, cash, or ledger event. For the initial normal card slice propose strictly positive and within the existing card input envelope. |
| Available Limit | Explicit issuer-reported availability with its observation context; not a derived posted balance. Propose 0..creditLimit for the first normal-card slice; reject unsupported overlimit/overpayment/temporary-limit cases rather than clamp. No implicit refresh or conversion. |
| Outstanding Balance | Magnitude of total unpaid posted card debt. For the first debt-only slice, signed position B <= 0 and outstanding = -B. Future credit positions/overpayments need separate rules. |
| Balance Payable | Proposed remaining unpaid billed statement obligation, a subset of outstanding debt for the bounded debt-only model. Not a second liability. If there is no verified statement/payment allocation, show Unavailable, not zero. |
| Billing Day | Existing day-of-month cycle START preference; not automatically the statement closing date. |
| Due Day | Existing day-of-month payment preference; not an actual due date until a calendar/statement rule is approved. |
| Statement Balance / Minimum Due | Issuer-confirmed statement facts distinct from current outstanding and remaining payable; unknown until supplied. No inferred percentage, interest or due amount. |

All new amounts use exact native minor units and existing INR/USD/EUR/GBP domain precision. Existing limit input envelope is 0..P, P=10^(7+e)-1 native minor units. A proposed new opening debt magnitude cap of P requires specific approval; do not import Cash posting limits, apply new caps to historical records, or silently round, clamp, split or convert. Use checked arithmetic and safe-integer boundaries. Sum only same-currency positions. No credit limit/availability contribution to Assets, Liabilities, Income or Expense.

**Open decision CC-01 — actual opening debt:** the existing form does not collect actual outstanding debt. Recommend an explicitly confirmed zero-debt creation path for a genuinely zero-debt card, or a separately approved explicit opening-debt confirmation for an existing card with debt. Blank limit fields or availableLimit equal to creditLimit must not silently mean zero debt. Preserve current form and disabled Save until the owner chooses the capture interaction and optionality. For approved positive opening debt D, propose one signed -D opening entry with exact event/entry/operation identity and explicit dates; D=0 creates no ledger event but still requires durable create evidence. Opening must never count as new expense or income. Credit limit and availability do not prove D or bound historical debt; overlimit/credit position admission is deferred.

**Open decision CC-02 — display meaning:** recommend Outstanding Balance as TOTAL posted debt including Balance Payable, not unbilled-only. Do not add the columns together. If the owner instead intends an unbilled column, rename and define it explicitly in a separate approved presentation contract. Do not derive a statement split from the signed balance or from the limit fields.

**Open decision CC-03 — initial metadata:** approve which limit fields are required, observation date/source, positive limit and normal availability range, explicit zero opening capture, nonzero opening cap, and initial debt/overlimit compatibility. Availability may be stale, independent of the ledger, and is not a spend admission rule. No PAN, CVV, PIN, issuer login, credentials or real financial data.

## 3. Future event semantics (design proposal only)

For signed account position B, the following examples illustrate a debt-only model; no command, posting, transfer or schedule is admitted in C5a.

| Operation | Card delta | Other position | Flow treatment |
| --- | --- | --- | --- |
| Confirmed historical opening INR 25,000 | -25,000 | None | Opening, not income/expense |
| Posted card purchase INR 1,000 | -1,000 | None | Expense once |
| Payment INR 5,000 from same-currency Bank/Cash | +5,000 | -5,000 | Equal/opposite atomic transfer, not expense again |
| Full linked refund/reversal INR 1,000 | +1,000 | Per approved original linkage | Offset original expense only; no fabricated income |
| Posted interest or fee | Negative amount | None | Expense once, only when explicit confirmed posting |

Initial scope rejects payment/refund that crosses B above zero; actual overpayment, partial refund, chargeback, cash advance, fees, interest, installments/EMI, multi-currency/FX, pending authorizations, historical adjustments and spend authorization require later approved contracts. The current basic ledger planner must not be broadened generically to permit card transfers or reversals. Original posted evidence remains immutable. Card payment cannot produce a second expense. A bill/statement is a view or immutable snapshot, not a new purchase or debit.

Example synthetic limit INR 100,000, available INR 75,000, independently confirmed outstanding INR 25,000, billed payable INR 15,000: B=-25,000; liabilities=25,000; payable is included, not added to outstanding. A zero-debt card with a pending authorization may report available below limit; the confirmed opening remains zero. Different currencies stay separate.

## 4. Statement/calendar gate

CC-04 (deferred): confirm cycle start vs close, statement cutoff and effective civil date/time zone, short months (including day 29/30/31 and leap February), following-month due rule, same-day and due-before-start choices, exact billing boundaries, immutable statement identity, payment allocation, partial payment, refund/reversal allocation, late payment and minimum due before implementing any calculated date or amount. Existing default 1/15 is UI preference only. No automatic charge, automatic payment, reminder or calendar behavior is authorized. Unknown issuer facts remain unavailable; no invented due date or interest.

## 5. Proposed persistence and admission boundary

- One existing shared SQLite manager/transaction owner, no second database. Add a separately reviewed additive migration after the live/target schema version is established. Never assume V5 is active; preserve populated V2–V5 evidence and their version-specific recovery paths. No schema bytes changed in C5a.
- Card-specific immutable create command and metadata adapter, versioned canonical evidence, exact operation-key replay/conflict, durable prepared/committed marker, explicit phase-specific recovery, stable IDs and exact displayed revision. Reuse existing Money, Account, identity and serialization boundaries; no duplicated finance engine. Verify slot exclusivity across all admitted account types before accepting any command.
- Basic history remains strict; design explicit mixed-account history/projection extension with complete verified card evidence before exposing card rows. Do not weaken a basic validator or mislabel a card as Bank. Derived balances from immutable ledger, no mutable total; issuer observations and statements are distinct metadata, with provenance.
- Create account, card metadata, optional opening and receipt atomically. Verify full evidence on reload, retain prior records through migrations, and fail closed on malformed history, unknown schema, stale revision, unsupported operation or uncertain commit. No optimistic saved rows, implicit resume, reset, replacement write or automatic replay.
- Proposed lifecycle: rename metadata only; archive only on verified exact-zero position AND no unresolved obligation/pending intent/unsupported statement state. Restore/delete, limit edits and schedule changes require distinct decisions. No UI changes or activation.
- Synthetic Expo Go only until separately approved device and production security gates; no real records, live issuer links or production plaintext fallback. Keep required guards and rulesets unchanged.

## 6. Acceptance and delivery

| Slice | Gate / scope |
| --- | --- |
| C5a | Proposed design and decision checklist recorded; review only. |
| C5b | After owner decision on CC-01/02/03, pure typed card metadata/opening planner and deterministic tests; inspect shared history compatibility before DDL. Separate migration design/approval required. |
| C5c | Approved additive storage, card repository and atomic create evidence on exclusive synthetic fixtures. |
| C5d | Durable journal/replay, current form capture and exact draft/Save admission after explicit UI approval. |
| C5e | Verified list/detail projection; no sample values as saved facts. |
| C5f | Approved CC-04 statement/calendar and payable allocation rules. |
| C5g | Separately approved purchase/payment/refund/reversal rules and immutable history tests. |
| C5h | Separately approved lifecycle rules and verified recovery. |
| C5i | Integrated populated mixed-account migration, recovery, automated and device acceptance; existing security/review gates retained. |

Before implementing the first card planner, resolve CC-01/02/03, keep CC-04 and movement policies deferred, record scope and preserve Bank's exact validated baseline. Tests to require in subsequent slices: explicit zero vs absent opening; positive opening sign/no expense; limits independent of posted debt; unsupported/overlimit/credit positions rejected without data mutation; amount grammar/boundary and safe overflow; currency isolation; no statement split or zero fallback; immutable original history and exact replay/conflict; atomic rollback, lost commit response, process restart and cross-group exclusivity. Later tests must cover short-month/leap/due-order rules, billed versus total debt, payments not double-counted, exact reversal linkage and archive gates. Tests are requirements, not implemented or passed by this design.

No source, UI, DDL, native activation, dependency, lockfile, CI/workflow, protection, other PR, merge or issue closure change. Wallet remains deferred only in development priority, not removed from milestone.

## 7. C5b — bounded pure normal-card candidate (2026-12-09 IST)

The owner's subsequent Go Next is interpreted as approval to continue the proposed pure planner and tests only, using conservative normal-card assumptions. These are candidate rules, not authorization for data admission, UI changes or posting. The C5a open-decision text above remains historical. CC-01/02/03 for this isolated candidate:

- Require explicit decimal confirmedOpeningDebt, including explicit zero; no inferred amount or missing-field default. Nonzero creates exactly one structural negative opening, zero requires null event metadata. Opening is not income or expense. The user has not selected an actual capture interaction.
- Require positive creditLimit and explicit availability observation with amount, UTC observedAt and manual-confirmed source. All three amounts use existing 0..P unsigned input envelope; availability and opening debt separately cannot exceed credit limit in this bounded new normal-card slice. Do not require their sum or difference to match; historical debt and issuer availability are independent facts. Overlimit and credit-positive cases remain unsupported, not clamped. This is a conservative new-command choice, not a general debt limit.
- Total outstanding is the magnitude of a supplied verified nonpositive signed position; payable is unknown/null without statement evidence. No second debt field or fabricated zero. Existing UI unchanged; no actual payable allocation.
- Day-only 1..31 preferences are validated independently; no automatic dates, implied cycle ordering, statement close, calculation or movement rules. Observation timestamp is shape-validated only; date freshness, source authenticity and admission require later contracts.

The isolated [planner](../../src/domain/accounts/credit-card/create-command.ts) reuses common Account, amount input envelope, Money, date/identity validation and structural LedgerEvent validation. It returns a detached frozen candidate, metadata and create identity, not a posted record. [Tests](../../tests/domain/credit-card-create.test.ts) specify 11 focused cases. Basic opening/history/projection remain unchanged and still reject credit-card, explicitly regression-tested. No aggregate/mixed-account identity, completeness, representability, canonical receipt, replay, durable storage or statement guarantee is claimed by the planner. These are gates before C5c storage and before card rows or Save can be exposed. C3f6/V5 and production blockers remain.

Next: exact-head CI, review candidate assumptions and separately approve a mixed-account history and additive migration design before any DDL. No source outside the isolated card command and its tests, no UI/schema/workflow/native activation change.
