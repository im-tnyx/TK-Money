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

## 8. C5c1 — mixed opening-history and V6 storage design (2026-12-09 IST)

Exact C5b baseline `49de3043cd3f4cb7042bfa074a6263ab9fefb3c5`: [Mobile CI logs](https://github.com/im-tnyx/TK-Money/actions/runs/48259823891/job/148150596971) confirm 231 theme, 127 domain (all 11 new card cases), 305 data, 346 preview = 1009/1009 PASS; TypeScript, both bundles and attribution fixtures pass. This is not new-head evidence or native acceptance.

C5c1 adds an isolated [mixed history projection](../../src/domain/ledger/card-opening-history.ts) and [eight tests](../../tests/domain/card-opening-history.test.ts). Validate every account and every event in the supplied complete snapshot, unique account/event/entry identities and ledger operation keys across both lanes. Admit only active Credit Card with one negative historical opening or an explicit zero evidenced by a matching supplied creation record. Require exact account identity/metadata, unique creation keys and exact opening evidence; missing evidence never becomes zero. Reject every later card movement, cross-lane transfer/reversal, other special type and archive. Reuse unchanged basic validator and projection for the basic lane, combine signed card subtotal with same-currency net using checked Money sums; no new card income/expense or FX, and reject unrepresentable card subtotal even when assets would offset it. Structural history does not reapply new-write caps. This helper is NOT a receipt decoder or authoritative storage read; verified source evidence, cross-table keys including Cash/Bank creation and lifecycle receipts, and schema/slot checks still required. No existing runtime imports this helper.

### V6 candidate design, not migration approval or DDL

Existing V1 accounts already allow credit-card and ledger entries enforce same-currency FK. V3–V5 creation evidence is Cash/Bank only, the current shared history loader rejects special types, pending_account_create has hardcoded cash/bank and version checks, and the V5 lifecycle journal has cross-slot guards. A direct insert or simply bypassing these checks would break verified history. Native binding is still V3. Use V6 only as a proposed isolated successor to fully verified V5; keep exact V1–V5 migration bytes and old version behavior intact.

- C5c2: versioned immutable Credit Card canonical create evidence (proposed shared receipt payload_version=3; separate from schema version), exact full command bytes including IDs, currency, confirmed opening debt, limits/observation, days, dates and keys, canonical payload with stable documented ordering; new-write admission and retained structural decode separate. Exact replay/conflict and malformed receipt tests. Bind immutable receipt to exactly one credit-card account and exact optional opening; no mutable balance column. Candidate card metadata table keyed by account ID and immutable owner type/currency FK, native integer units, day bounds, manual-confirmed provenance and exact UTC observation; immutable initially. No card numbers or credentials.
- C5c3: after explicit review of DDL and codec, additive V6 migration fixture. Require exact V5 schema, foreign keys, quick_check, verified all history/receipts/lifecycle/mode identities and BOTH empty pending slots in one exclusive transaction; occupied V5 recovery must resolve on V5 first, never discarded. Fresh synthetic fixture may bootstrap through prior migrations. V2/V3/V4 native upgrades remain governed by existing recovery/acceptance. No direct V3-to-V6 live activation.
- Extend the single shared create slot to accept card version 3; SQLite CHECK changes require a reviewed table rebuild, not a second create slot. Inventory every V4/V5 trigger referencing pending_account_create, preserve its cross-lane semantics, safely recreate affected triggers around rebuild, and verify final exact schema. Existing bank lifecycle slot remains exclusive. Do not erase populated history, drop pending commands, rewrite old migration strings or weaken trigger/receipt guards. Candidate version-specific preflight/verification needed; old exact schema parser currently understands only V2–V5.
- C5c4: card-specific writer within existing manager and exact prepared slot; atomically insert common account, typed metadata, optional signed opening and immutable receipt/evidence; verify whole resulting history, exact global account/event/entry/operation identities and receipt evidence. Later durable dispatcher must atomically commit marker in same transaction, with explicit resume/cancel/ack and no automatic replay. Cash/Bank paths must be admitted through a V6-aware verifier (never pretend PRAGMA is V5). No independent writer or second database. Plan complete verification of all rows and partition only after strict decoding; never filter out invalid or unknown records.
- Migration/repository acceptance: populated V5 Cash/Bank history, receipts, mode identity registry and lifecycle replay byte-preserved; rollback on corrupt schema/evidence or occupied slot; new card zero/nonzero, independent limit observations, exact currency projections; duplicate/cross-lane identities and operation keys, corrupt/missing metadata/evidence, lost commit response, restart, receipt replay/conflict, no card lifecycle/posting; verify exact immutable history, both slots and old-version rejection. Future activation only after C3f6 V3 baseline and V5 review plus separately scoped V6 migration/device acceptance.

C5c1 publishes only new pure history module/tests and these documentation records. No schema migration, codec, repository write, UI, native owner, workflow, dependency or protection changes yet. No real data, merge or bypass. CC-04 and production/security remain deferred. Wallet stays on the roadmap.

## 9. C5c2 — canonical Credit Card create evidence (2026-12-09 IST)

Baseline `f851a1e07ad340fa05e57a0dd40b221a57dbd014`: [exact mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48260589811/job/148153173703) 231 theme + 135 domain (eight mixed-history cases) + 305 data + 346 preview = 1017/1017 PASS. TypeScript, Expo dependency check, both bundles and attribution fixtures PASS. Three moderate dependency warnings and earlier required integrity/security/device/review gates remain. Candidate CI is separate.

[Credit Card v3 codec](../../src/domain/accounts/credit-card/create-codec.ts) reserves shared creation receipt payload version 3, independent of SQLite schema version. Two canonical representations: ordered complete command JSON with fixed two-decimal unsigned magnitude strings; ordered versioned integer payload including every identity and financial fact, including accountId, name, currency, create key, limits, availability source/observation, day preferences, confirmed debt, effective date and exact optional opening IDs/key/recordedAt. Unlike earlier basic payloads v3 intentionally includes every supplied identity. Zero opening uses explicit 0.00 and null metadata. No inferred debt, duplicate posting, statement or mutable totals. Canonical equality requires exact bytes; reject alternate ordering, duplicate JSON keys, extra fields, altered payload, wrong version and conflicting full command.

The existing card planner now shares one internal construction path with an explicitly named retained-v3 structural decoder. Current new-write input/name caps still apply to new admission; retained structural decoding deliberately does not reapply them. The v3 encoding restricts INR/USD/EUR/GBP, precision two, positive limit, nonnegative debt and availability each <= limit, exact manual observation shape, valid day preferences and opening identity/dates; no widening of current admission or overlimit/credit-position policy. Technical safe-integer bounds remain. Reuse common Money/date/identity validation. A synthetic historical-cap test proves structural compatibility, not evidence of any previously admitted card.

The pure replay comparator verifies both canonical representations first and compares the entire normalized command; same semantic decimal/name normalization is exact replay, any changed identity or fact conflicts. Return retained snapshot, never issue a write or generate replacement IDs. Nine [focused tests](../../tests/domain/credit-card-create-codec.test.ts) cover golden bytes, normalized replay, conflicts, zero, structural/new admission split, invalid encodings/evidence, immutable captures and mixed-history integration. Actual persisted receipt owner, typed metadata, ledger and global keys must still be verified in the same transaction before using this result; canonical serialization is not tamper-proof storage or durable idempotency.

No existing Cash/Bank codec, UI, DDL, journal, repository, native binding, dependency or workflow changed. Next C5c3: separately scoped V6 schema/guarded migration fixtures, preserving earlier migrations and both pending slots.
