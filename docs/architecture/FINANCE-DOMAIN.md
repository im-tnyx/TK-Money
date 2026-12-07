# Finance domain foundation

**Status: PARTIALLY APPROVED — FD-01/02 only, A2 Money candidate implemented; FD-03–FD-10 remain proposed. No financial posting or persistence implemented.**

Canonical [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), milestone direction v0.2.0, Core ledger. Baseline main `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab`. A1 design preparation was authorized. The owner's subsequent Go is interpreted as bounded approval of FD-01/02 and A2 only ([scope evidence](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7488241228)). All other decisions and any product-specific financial limits remain pending. Do not enable financial Save, implement a database, or post records before the corresponding approval and implementation.

## 1. Source of truth and scope

- Existing [finance rules](../../.ai/core/finance.md) remain normative: exact integer minor units, currency-aware arithmetic, immutable posted entries, explicit corrections, derived balances, atomic equal/opposite same-currency transfers excluded from income/expense, no unsupported mixed-currency calculation.
- Follow [repository instructions](../../AGENTS.md), [foundation boundaries](FOUNDATION.md), [Currency Preferences](CURRENCY-PREFERENCES.md) and [security policy](../../SECURITY.md). The display catalog and reference quotes are not posting authority. Current account setup is a transient editor with disabled Save. Custom group labels and appearance/currency preferences are separate from financial records.
- Initial domain covers Account, Money, financial event and ledger-entry rules, including income, expense, opening, transfer and reversal/adjustment invariants. Pure TypeScript; no UI, SQLite, Expo, network, clock, filesystem or global preference reads in pure rules. Do not create directories or generic abstraction layers until needed.
- Delivery order: #9 domain, #8 local storage, #10 account creation/lifecycle, #11 transaction workflows, #12 transfer workflow. Loan/EMI, card billing, investment valuation, budgets/reports and FX posting need separate scoped contracts. Preserve existing #7/PR #26 infrastructure recovery and open #21/#28 device acceptance. No sign-in/cloud, dependency, protected workflow or product UI changes in A1.

## 2. Decision register

Each row needs explicit owner approval or recorded revision before implementing the affected rule. FD-01/02 are approved for A2 under the linked scope; FD-03–FD-10 remain pending. Approval of A2 is not approval of account or ledger policy.

| ID | Proposed decision | Alternative / remaining question | Implementation gate |
| --- | --- | --- | --- |
| FD-01 (A2 approved) | Initial posting currencies INR, USD, EUR, GBP, each exponent 2; one domain-owned code/precision source; display is a projection, not policy. | Four codes adopted for initial domain only; existing display codes match, no preference migration. Any extension or display projection requires later review. | A2 |
| FD-02 (A2 approved) | Signed safe-integer minor units; exact decimal parsing; reject excess precision rather than round user-entered amounts; exact checked sums. | No narrower business cap adopted in A2; approve one if needed before posting. Future rounding modes remain pending. | A2 |
| FD-03 | One account type and immutable posting currency; asset/liability classification derived from type; signed net-position convention. | Confirm liability sign, overdraw/credit balances, name length/duplicates, count caps and Default Cash. | A3/A5 |
| FD-04 | Separate immutable event header and signed ledger entries; explicit local civil effective date and UTC recorded time; no full general-ledger chart of accounts in v1. | Decide timezone/date defaults, future/backdated dates and stable ordering. | A4 |
| FD-05 | Account creation + nonzero opening event committed atomically; zero opening creates no monetary entry; opening never counts as income/expense. | Decide negative opening/overdraft, opening date, card/loan/investment semantics. | A5/#10 |
| FD-06 | Same-currency transfer uses exactly two opposing entries across distinct accounts, atomic; no implicit FX. | Decide overdraft/insufficient-funds rule and transfer eligibility across asset/liability/special accounts. | A6 |
| FD-07 | Full explicit reversal with original event link and negated entries; replacement separate but atomic when correcting; never overwrite history. | Decide adjustment/report classification, reversal effective-date policy and correction UX. | A7/#11 |
| FD-08 | Stable opaque IDs and operation keys supplied by application boundary; same key+canonical payload is idempotent, different payload conflicts. | Choose ID generation method and durable retry/failure policy when storage is designed. | A4/#8 |
| FD-09 | Archive is not deletion; preserve account identity and history; block new ordinary posting to archived accounts; no hard delete with history. | Confirm nonzero archive policy, restore, correction exception, duplicate names, per-type limits, custom-group mapping and payment-mode metadata lifecycle. | A3/#10 |
| FD-10 | Local-only typed repositories and atomic operations; versioned SQLite migrations, referential integrity, no silent reset. | Approve exact SDK-compatible dependency, schema, encryption/backup policy and migration recovery separately in #8. | #8 |

Where an open decision affects correctness, fail closed or defer the corresponding capability; do not silently choose product policy during implementation. Current approved display caps (two new Subs, legacy preservation; five custom display groups; bank draft caps 3/3/1/1 and nickname length 60) are not account-count limits. Do not infer financial posting support from UI availability.

## 3. Proposed money contract

A2 implements these types in `src/domain/money/` (`currency.ts`, `money.ts`, `parser.ts`, `arithmetic.ts`). Public construction and arithmetic validate inputs; `Money` values are frozen at runtime. The registry is the financial posting authority; the unchanged shared display catalog is presentation-only. Domain values use signed safe-integer numbers; `bigint` is used only for exact intermediate arithmetic and is not a persisted/public money representation.

```ts
type PostingCurrency = 'INR' | 'USD' | 'EUR' | 'GBP';
type Money = Readonly<{ currency: PostingCurrency; minorUnits: number }>;
```

- Distinguish validated signed money/deltas from strictly positive user transaction amounts. Do not represent expense direction twice (negative entered amount plus expense flag). Normalize admitted negative zero to zero; no NaN, Infinity, fractional integer, unsafe integer or unsupported code. A2 validates at construction and arithmetic boundaries; future application/storage admission must revalidate any decoded value and enforce positive transaction amounts separately.
- Exact parser consumes canonical decimal text, not a floating-point conversion of a formatted amount. For exponent 2, "1250.75" -> 125075; "0.10" -> 10; "1" -> 100. Approved A2 strict grammar: ASCII digits, optional leading minus only for explicitly signed contexts, optional decimal with 1–2 fractional digits; reject blank, whitespace, separators, scientific notation, plus signs, ambiguous locale input, excess fractional digits and malformed text. Leading zeros are accepted; negative text is rejected unless an explicit signed context allows it. Parsing zero does not authorize a zero monetary entry. UI may normalize an explicitly supported locale before this parser; no ambiguous guessing. Do not use parseFloat or display formatting as validation.
- Arithmetic checks input and output ranges, matching currencies, safe integer conversion and cumulative sums. Use exact `bigint` intermediates and convert back only after range validation; cumulative sums check the final exact total, so permutation of inputs cannot change the result or range rejection. Every operand must already be representable. Reject an unrepresentable result rather than clamp. If a smaller business limit is approved, enforce it at domain and storage boundaries. No automatic FX conversion. Display settings for position, grouping and decimal points must never change stored amount or precision.
- Keep one financial currency definition owner in `src/domain/money/`; existing shared catalog remains display-only until a reviewed projection/compatibility migration is needed. No duplicated authoritative tables or domain import from feature/UI/provider. Currency preference changes/removal do not reinterpret any persisted account or entry; report buckets by stored currency.
- Direct money entry requires no rounding. Any future division, conversion, interest or amortization requires explicit exact representation, rounding mode and point, with approved fixtures. Never route historical FX through the display reference service. Retain the owner-approved future FX direction in [Currency Preferences](CURRENCY-PREFERENCES.md#future-transaction-fx-policy-owner-approved-direction-not-implemented); no financial quote retrieval or posting in A1–A7.

## 4. Proposed account contract

A minimal common record: opaque account ID, normalized display name, type discriminant, posting currency, lifecycle state, creation metadata. Type-specific metadata only when its meaning is approved. Do not persist a mutable currentBalance or a second independent financial type label.

| Type | Classification (proposed) | Existing UI fields and boundary |
| --- | --- | --- |
| Cash | Asset | Name, raw opening amount, currency |
| Bank | Asset | Same; optional payment-mode nicknames, not credentials |
| Wallet | Asset | Same |
| Credit Card | Liability | Credit limit, available limit, billing/due day; not a posted balance or payment schedule |
| Borrowed Loan | Liability | Principal, EMI, fees, interest rate, first EMI date; not an outstanding-debt calculation |
| Investment | Asset | Amount, start date, optional tenure; not an approved valuation or maturity policy |

Proposed net-position signs: positive balance means value held or a credit position, negative means amount owed/deficit. Liability debt is represented by a negative signed balance; a payment from Cash into a credit card increases the liability account's signed position toward zero while decreasing Cash. Display of amount owed is a derived presentation, not a second ledger amount. Whether credit balances/overdrafts are allowed is FD-03/06. Do not infer opening debt from limit minus available limit or from loan principal; confirm actual outstanding/fees and effective-date meaning first. Cash/Bank/Wallet are the proposed first persistence types; special types remain disabled for financial Save until specific contracts are approved, even if their forms already render.

Custom labels remain display metadata, not new financial account types or IDs. A future group assignment must use stable identity, define removal/reassignment and avoid orphan references. No account currency mutation/revaluation of existing entries. Account renaming must preserve identity. Propose archive without deletion, preserve histories and require explicit restore or approved correction paths; nonzero archive disposition remains open. No automatic Default Cash or arbitrary account caps. Persist payment-mode names/types only after approval, preserving existing draft caps as proposal inputs; never collect bank card numbers, UPI credentials, tokens or bank login details.

## 5. Proposed financial event and ledger contract

Use a minimal personal-finance event journal; do not introduce unapproved accounting categories or claim full double-entry accounting. A committed event header groups its entries and carries immutable ID, kind, effective local civil date, UTC recorded time, operation key, and an original-event link when reversing. Entries carry their own unique ID, event ID, account ID and validated signed money. Currency must match the referenced account's immutable posting currency. Store only meaningful metadata; no mutable totals. Exact schema and public API names remain open until implementation.

| Event kind | Proposed entries | Financial summary treatment |
| --- | --- | --- |
| Opening | One nonzero signed entry for that account; zero opening creates no entry | Exclude from income and expense |
| Income | One positive entry | Income in stored currency |
| Expense | One negative entry | Expense magnitude in stored currency |
| Transfer | Exactly two opposite entries in same currency, distinct account IDs | Exclude both from income and expense |
| Reversal | Exact negation of each original entry, with original-event reference | Negate original contribution in its own class, not a new opposite income/expense |
| Adjustment | Only an explicitly approved correction class | Classification and report behavior pending FD-07 |

Entry/event identity unique. Reject incomplete events, invalid dates, missing account refs, account-currency mismatches and zero monetary entries. Validate the whole event, not isolated rows. A financial event must not partially post. Reversal cannot reverse itself, target a missing event or silently duplicate a reversal; proposed one full reversal per original, enforced atomically in storage. Reversal of a transfer reverses both sides. Correction replacement needs a new identity and its reversal plus replacement committed together; original remains readable. **Pending FD-07 design gate:** define allowed original event kinds (including opening), whether reversal-of-reversal is prohibited, replacement lineage/root identity, re-correction of replacements, and how archived-account exceptions interact with atomic correction. Until approved, do not implement those operations or infer reporting treatment. Date/reporting policy needs approval before posting, including whether reversal belongs in original or current reporting period. Do not mutate timestamps, original event kind or monetary fields to correct errors.

Proposed effective date is validated Gregorian YYYY-MM-DD civil date (including leap-year validity), separate from creation UTC timestamp. Application supplies clock/IDs; pure functions receive them as inputs. Do not derive local financial dates by slicing UTC ISO strings. Ordering must be deterministic for equal dates/timestamps, but posting order is not a substitute for an effective date. **Pending FD-04/06/07 design gate:** specify permitted future/backdated entries, calendar/timezone source, deterministic tie-breaker, and whether balance means all committed entries, effective-date-as-of entries, or a posting-order view. Define as-of balances, reporting periods and overdraft checks for backdated events (including whether later historical balances are revalidated) before affected posting rules. No default date policy adopted by A2.

## 6. Derived balances and transfers

The authoritative balance of an account is the exact sum of its valid posted deltas in its currency. A query may return grouped balances but must never sum across different currencies as one number. Cached projections are out of initial scope; if later introduced, rebuildable from ledger with integrity checks. Empty valid ledger returns zero in the account's currency. Unknown account or corrupt/incomplete data is an error, not zero.

Synthetic INR example (major units for readability, all calculations in minor units):

| Event | Cash A | Bank B | Income contribution | Expense contribution |
| --- | ---: | ---: | ---: | ---: |
| Opening A | +10,000 | 0 | 0 | 0 |
| Income A | +5,000 | 0 | 5,000 | 0 |
| Expense A | -2,000 | 0 | 0 | 2,000 |
| Transfer A to B | -3,000 | +3,000 | 0 | 0 |
| Totals | 10,000 | 3,000 | 5,000 | 2,000 |

A transfer changes per-account balances, not the combined same-currency net position. Validate distinct accounts, active/eligible state, matching posting currency, positive magnitude, exact opposite deltas, valid IDs, and safe resulting balances. Whether available balance is sufficient is an explicit FD-06 rule; never silently allow or disallow overdraft based on display. On duplicate operation key with identical canonical payload, return the original committed result; conflicting payload rejects without writing. **Pending FD-08 design gate:** define durable operation-key namespace and lifetime, versioned canonical command fields, stable semantic values vs generated event/entry IDs and recorded timestamps, and replay ordering (duplicate detection and original committed result before mutable lifecycle/balance validation). Require atomic uniqueness and comparison inside the write transaction. No retry identity or payload scheme adopted by A2. Cross-currency transfers and converted posting remain unsupported. Card repayment is a potential same-currency transfer under the proposed signs, not automatically an expense; special-account admission remains pending. No automatic EMI or recurring posting.

## 7. Application and persistence boundaries

```text
Feature controller: raw draft -> validated command
  -> domain: pure validation + event/entry proposal
  -> data repository: authoritative read + atomic validation/write
  -> domain: derive balances from committed entries
  -> view model: display formatting
```

The domain does not depend on SQLite or screen state. Repository operations are typed at the consuming boundary; exact file placement and signatures follow concrete use cases. Initial operations to design in #8: load account/history, create account with optional opening, post complete event, reverse/correct atomically, update permitted metadata and archive. Revalidate limits, lifecycle, duplicate keys, foreign references, currency, event shape and applicable balance policy inside the same serialized transaction as writes. Do not rely only on pre-transaction UI validation. Parameterized SQL, foreign keys, uniqueness and indexes are expected; DB constraints and application validation must complement each other. Reject inconsistent reads or failed migrations with actionable errors; preserve data, no automatic destructive recovery.

SQLite under `src/data/sqlite/` is planned, not installed. Exact Expo SDK compatibility, dependency/lockfile changes, migration/version tracking, schema normalization, integer mapping/range, transactions, rollback, schema upgrade, backup/export and at-rest security policy are #8 gates. Existing AsyncStorage settings remain unchanged. Data stays on-device; no analytics containing financial data, credentials, auth or cloud synchronization. Use synthetic fixtures and redacted errors; do not assume default database encryption or silent OS backup is acceptable. No SQLite migration or filesystem access in this design PR.

## 8. Slice plan and test acceptance

| Slice | Deliverable | Gate |
| --- | --- | --- |
| A1 | Proposed contract and decision register (this document) | Owner review and applicable approvals |
| A2 | Pure money registry, exact parser and checked arithmetic (implemented candidate; review/CI pending) | FD-01/02 approved |
| A3 | Account identity/type and validation | FD-03/09, dependent metadata decisions |
| A4 | Event/entry types and validation | FD-04/08 |
| A5 | Opening and exact derived balances | FD-03/05 |
| A6 | Transfer invariants | FD-06 |
| A7 | Reversal and correction invariants | FD-07 |
| A8 | Independent domain review, test suite integration and exact-head CI | All applicable #9 acceptance |
| B (#8) | Typed SQLite adapter, migrations and atomic persistence | Domain contract and FD-10 |
| C (#10) | Account management UI wiring, first approved account types, then special types | Actual repository/device acceptance and applicable FD decisions |

Deterministic fixtures: the A2 money cases are implemented in `tests/domain/money.test.ts` and tested in an isolated local environment; account/ledger/transfer/reversal cases remain proposed, not executed.

| Case | Expected |
| --- | --- |
| INR 0.10 + 0.20 | 30 minor units, never 0.30000000000000004 major |
| Parse 1250.75 INR | 125075 minor units |
| Invalid 1.001, 1e3, blank, NaN, Infinity, unsafe integer | Reject |
| Add INR 100 minor + USD 100 minor | Reject mixed currency |
| MAX_SAFE_INTEGER plus 1 minor | Reject overflow |
| Exact signed cumulative sum, different entry ordering | Same result or same documented overflow rejection |
| Empty existing account | Zero of its own currency |
| Opening + income - expense + transfer example above | 1,000,000 and 300,000 INR minor units; opening/transfer excluded |
| Transfer 300,000 INR A to B | -300000/+300000; net zero; reject same account, mismatch, missing side or duplicate identity |
| Asset-to-liability repayment (if approved) | Cash decreases; liability signed balance increases; no expense contribution |
| Reverse 200,000 INR expense | +200000 entry linked to original; expense contribution negated; original unchanged |
| Reverse transfer or duplicate reversal | Both negations atomic; reject repeated reversal or partial write |
| Duplicate operation after uncertain response | Same payload returns committed result; different payload conflicts |
| Archived account or invalid group/type/currency | Reject unsupported new operation; retained history unaffected |
| Invalid leap day / same-day ordering | Deterministic validation and order |
| Display currency/decimal preference change | No stored monetary mutation |

A2–A8 must run pure Node TypeScript tests. A2 adds `npm run test:domain` (`tsx --test tests/domain/*.test.ts`). Existing mobile CI invokes `test:theme` and `preview:test` only; the dedicated domain command is not yet integrated. Run it explicitly; durable CI integration requires separately authorized protected workflow scope before A8 merge consideration. Do not claim unexecuted new tests passed from existing green CI. Maintain dumb-screen and import-boundary tests. #8 must prove fresh DB, migration upgrade, foreign-key enforcement, duplicate retries, failed second-side rollback, interrupted write recovery, persistence on restart and actual Android/iOS adapter behavior. #10 adds UI validation, Save single-flight and retry, no phantom balances and device acceptance. No new native verification claimed by this proposed contract.

## 9. Approval and next action

Review the A2 candidate and exact-head checks. FD-01/02 are the only adopted decisions; FD-03–FD-10 remain pending. Obtain explicit FD-03/09 decisions and A3 scope before implementing account models. Record other decisions before the affected slices. A2 does not satisfy full Issue #9 acceptance. Draft PR only, no merge authorization, no changes to Issues #8/#10/#11/#12 or PR #26. See the [active task](../../.ai/tasks/2026-12-07-finance-domain-foundation.md).
