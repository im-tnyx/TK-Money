# Finance domain foundation

**Status: PARTIALLY APPROVED — A2 Money, A3 Account, A4 Ledger structure, A5 Opening/Balance and bounded A6 Transfer candidates implemented. FD-01/02 and bounded FD-03/04/05/06/08/09 approved; remaining policies are proposed. No financial posting or persistence implemented.**

Canonical [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), milestone direction v0.2.0, Core ledger. Baseline main `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab`. A1 design preparation was authorized. The owner's subsequent Go is interpreted as bounded approval of FD-01/02 and A2 only ([scope evidence](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7488241228)). The next owner Go authorizes bounded A3 common-account rules ([scope evidence](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7488441133)); the subsequent owner Next authorizes bounded A4 Ledger models ([scope evidence](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7488763605)). The next owner instruction authorizes bounded A5 opening and supplied-history balance projection ([scope evidence](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7489171596)). The subsequent owner Go authorizes bounded A6 same-currency transfer planning ([scope evidence](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7489469498)). Remaining FD-03/04/05/06/08/09 policies, FD-07/10 and product-specific limits remain pending. Do not enable financial Save, implement a database, or post records before the corresponding approval and implementation.

## 1. Source of truth and scope

- Existing [finance rules](../../.ai/core/finance.md) remain normative: exact integer minor units, currency-aware arithmetic, immutable posted entries, explicit corrections, derived balances, atomic equal/opposite same-currency transfers excluded from income/expense, no unsupported mixed-currency calculation.
- Follow [repository instructions](../../AGENTS.md), [foundation boundaries](FOUNDATION.md), [Currency Preferences](CURRENCY-PREFERENCES.md) and [security policy](../../SECURITY.md). The display catalog and reference quotes are not posting authority. Current account setup is a transient editor with disabled Save. Custom group labels and appearance/currency preferences are separate from financial records.
- Initial domain covers Account, Money, financial event and ledger-entry rules, including income, expense, opening, transfer and reversal/adjustment invariants. Pure TypeScript; no UI, SQLite, Expo, network, clock, filesystem or global preference reads in pure rules. Do not create directories or generic abstraction layers until needed.
- Delivery order: #9 domain, #8 local storage, #10 account creation/lifecycle, #11 transaction workflows, #12 transfer workflow. Loan/EMI, card billing, investment valuation, budgets/reports and FX posting need separate scoped contracts. Preserve existing #7/PR #26 infrastructure recovery and open #21/#28 device acceptance. No sign-in/cloud, dependency, protected workflow or product UI changes in A1.

## 2. Decision register

Each row needs explicit owner approval or recorded revision before implementing the affected rule. FD-01/02 are approved for A2; FD-03/09 common-model parts only are approved for A3. FD-04/08 structural model and validation parts only are approved for A4. A5 approves the basic-account opening-plan and supplied-history projection parts of FD-03/04/05. A6 approves the pure basic-account transfer candidate with a conservative supplied-history funds and forward-effective-date guard. Remaining FD-03/04/05/06/08/09 decisions and FD-07/10 are pending. A6 does not authorize posting, actual available-funds/date admission, overdraft policy, durable replay or persistence.

| ID | Proposed decision | Alternative / remaining question | Implementation gate |
| --- | --- | --- | --- |
| FD-01 (A2 approved) | Initial posting currencies INR, USD, EUR, GBP, each exponent 2; one domain-owned code/precision source; display is a projection, not policy. | Four codes adopted for initial domain only; existing display codes match, no preference migration. Any extension or display projection requires later review. | A2 |
| FD-02 (A2 approved) | Signed safe-integer minor units; exact decimal parsing; reject excess precision rather than round user-entered amounts; exact checked sums. | No narrower business cap adopted in A2; approve one if needed before posting. Future rounding modes remain pending. | A2 |
| FD-03 (A3/A5 partial) | One immutable account type and posting currency; asset/liability classification derived from type; opaque ID and normalized nonblank name. Cash/Bank/Wallet only in A5 opening and balance projection. | Signed net-position and liability sign, overdraw/credit balances, name length/duplicates, count caps and Default Cash remain pending. | A3/A5 |
| FD-04 (A4/A5 partial) | Separate immutable event header and nonzero signed ledger entries; strict Gregorian civil effective date and canonical UTC recorded time with milliseconds; structural whole-event validation. A5 projects all supplied events without date filtering. | Timezone/date defaults, future/backdated admission, stable ordering, as-of/reporting semantics and account creation metadata remain pending. | A4/A5 |
| FD-05 (A5 partial) | Pure basic-account opening plan: positive amount creates one opening entry; zero creates no event; opening excluded from income/expense. Reject existing account identity and duplicate opening in supplied history. Future account + opening write must be atomic. | Negative opening/overdraft, date admission, special-account semantics, durable account creation identity (including zero opening) and atomic storage remain pending. | A5/#10 |
| FD-06 (A6 partial) | Pure transfer plan between distinct active Cash/Bank/Wallet accounts of the same currency; positive Money, two equal/opposite entries, sufficient supplied-history source funds, safe before/after projections and forward-effective-date guard. Future write must be atomic. | Actual available funds, date/timezone admission, overdraft and special-account eligibility, fees, durable replay and persistence remain pending. No implicit FX. | A6/#12 |
| FD-07 | Full explicit reversal with original event link and negated entries; replacement separate but atomic when correcting; never overwrite history. | Decide adjustment/report classification, reversal effective-date policy and correction UX. | A7/#11 |
| FD-08 (A4 partial) | Stable opaque caller-supplied event/entry IDs and operation keys; exact identity validation, distinct entry IDs within event. Proposed same key+canonical payload replay and conflicting payload rejection. | ID generation, global uniqueness, operation namespace/lifetime, versioned full semantic command identity, replay/failure policy and atomic persistence remain pending. | A4/#8 |
| FD-09 (A3 partial) | Active/archived state; preserve identity; block ordinary active-state operations for archived accounts; no delete operation. Pure archive candidate requires matching zero-balance evidence as interim fail-closed gate. | Nonzero archive, restore, correction exception, duplicate names, per-type limits, custom-group mapping, payment-mode metadata and authoritative transactional archive admission remain pending. | A3/#10 |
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

## 4. Account contract (bounded A3 implementation)

A3 implements `src/domain/accounts/` with `account-type.ts`, `account.ts`, `account-validation.ts` and `account-lifecycle.ts`. The immutable common record contains `id`, `name`, `type`, `currency`, `status`. Creation metadata awaits FD-04. Type-specific metadata is deferred. No mutable `currentBalance` or independent financial classification field is admitted.

- `createAccount` constructs an active model candidate only, not a financial creation operation. Opaque IDs are caller-supplied, nonblank, without surrounding whitespace/control characters and preserved exactly; generation, global uniqueness and collision handling await FD-08/storage. Names are trimmed, nonblank, reject control characters and preserve Unicode/internal spacing; business length, duplicate-name and count policy remain pending. `validateAccount` accepts canonical active/archived records, rejects unexpected/missing fields and noncanonical names, and returns a frozen copy. No clock reads or silent repair.
- `renameAccount` produces a frozen active replacement without changing ID/type/currency; `requireActiveAccount` checks lifecycle only, not financial posting eligibility. `proposeAccountArchive` produces an archived candidate only for a matching account ID and validated same-currency zero-balance evidence. This is an interim fail-closed gate, not approval of nonzero archive policy or a persistence API. The future repository must derive authoritative balance and check all applicable constraints inside a serialized transaction; caller evidence alone is insufficient. No restore, delete, archived metadata edit, correction exception or automatic account creation.

| Type | Classification (A3) | Existing UI fields and boundary |
| --- | --- | --- |
| Cash | Asset | Name, raw opening amount, currency |
| Bank | Asset | Same; optional payment-mode nicknames, not credentials |
| Wallet | Asset | Same |
| Credit Card | Liability | Credit limit, available limit, billing/due day; not a posted balance or payment schedule |
| Borrowed Loan | Liability | Principal, EMI, fees, interest rate, first EMI date; not an outstanding-debt calculation |
| Investment | Asset | Amount, start date, optional tenure; not an approved valuation or maturity policy |

Proposed net-position signs: positive balance means value held or a credit position, negative means amount owed/deficit. Liability debt is represented by a negative signed balance; a payment from Cash into a credit card increases the liability account's signed position toward zero while decreasing Cash. Display of amount owed is a derived presentation, not a second ledger amount. Whether credit balances/overdrafts are allowed is FD-03/06. Do not infer opening debt from limit minus available limit or from loan principal; confirm actual outstanding/fees and effective-date meaning first. Cash/Bank/Wallet are the proposed first persistence types; special types remain disabled for financial Save until specific contracts are approved, even if their forms already render.

Custom labels remain display metadata, not new financial account types or IDs. A future group assignment must use stable identity, define removal/reassignment and avoid orphan references. No account currency mutation/revaluation of existing entries. Account renaming must preserve identity. A3 models archive without deletion; future repository must preserve histories and require separately approved restore/correction paths. Nonzero archive disposition remains open. No automatic Default Cash or arbitrary account caps. Persist payment-mode names/types only after approval, preserving existing draft caps as proposal inputs; never collect bank card numbers, UPI credentials, tokens or bank login details.

## 5. Financial event and ledger contract (bounded A4 implementation)

Use a minimal personal-finance event journal; do not introduce unapproved accounting categories or claim full double-entry accounting. A committed event header groups its entries and carries immutable ID, kind, effective local civil date, UTC recorded time, operation key, and an original-event link when reversing. Entries carry their own unique ID, event ID, account ID and validated signed money. Currency must match the referenced account's immutable posting currency. Store only meaningful metadata; no mutable totals. Storage schema remains open. A4 implements `src/domain/ledger/` with `event.ts`, `entry.ts`, `event-type.ts`, `ledger-validation.ts`, `financial-date.ts`, `operation-key.ts` and `record-validation.ts`.

- `validateEventHeader` admits opening, income, expense, transfer and reversal headers only; reversal requires a non-self original-event link and adjustment is not supported. IDs and operation keys are opaque exact caller-supplied nonblank strings without surrounding whitespace or control characters. This validates shape, not durable uniqueness or replay.
- `validateLedgerEntry` admits only declared fields, nonzero signed safe minor units and valid IDs; returns a frozen entry with frozen money. `validateLedgerEvent` validates supplied accounts, duplicate account references, distinct entry IDs within the event, event association and account currency, then returns a frozen header and entry array. Single opening/income/expense shape and income/expense sign plus equal/opposite same-currency transfer shape are checked. Historical archived account references are permitted structurally; this is not eligibility to post. Reversal shape alone does not prove target existence, allowed target kind, correct negation, or absence of previous reversal. These remain A7 and persistence gates. No actual posting, balance calculation, idempotent execution or correction engine is exposed by these validators.

| Event kind | Proposed entries | Financial summary treatment |
| --- | --- | --- |
| Opening | One nonzero signed entry for that account; zero opening creates no entry | Exclude from income and expense |
| Income | One positive entry | Income in stored currency |
| Expense | One negative entry | Expense magnitude in stored currency |
| Transfer | Exactly two opposite entries in same currency, distinct account IDs | Exclude both from income and expense |
| Reversal | Exact negation of each original entry, with original-event reference | Negate original contribution in its own class, not a new opposite income/expense |
| Adjustment | Only an explicitly approved correction class | Classification and report behavior pending FD-07 |

Entry/event identity unique. Reject incomplete events, invalid dates, missing account refs, account-currency mismatches and zero monetary entries. Validate the whole event, not isolated rows. A financial event must not partially post. Reversal cannot reverse itself, target a missing event or silently duplicate a reversal; proposed one full reversal per original, enforced atomically in storage. Reversal of a transfer reverses both sides. Correction replacement needs a new identity and its reversal plus replacement committed together; original remains readable. **Pending FD-07 design gate:** define allowed original event kinds (including opening), whether reversal-of-reversal is prohibited, replacement lineage/root identity, re-correction of replacements, and how archived-account exceptions interact with atomic correction. Until approved, do not implement those operations or infer reporting treatment. Date/reporting policy needs approval before posting, including whether reversal belongs in original or current reporting period. Do not mutate timestamps, original event kind or monetary fields to correct errors.

A4 effective date is validated Gregorian `YYYY-MM-DD` civil date (years 0001–9999, including century leap-year rules), separate from canonical UTC `YYYY-MM-DDTHH:mm:ss.sssZ` recorded timestamp. Reject impossible dates, invalid times, leap seconds, noncanonical offsets and missing millisecond precision. This defines representation only, not admission or calendar defaults. Application supplies clock/IDs; pure functions receive them as inputs. Do not derive local financial dates by slicing UTC ISO strings. Ordering must be deterministic for equal dates/timestamps, but posting order is not a substitute for an effective date. **Pending FD-04/06/07 design gate:** specify permitted future/backdated entries, calendar/timezone source, deterministic tie-breaker, and whether balance means all committed entries, effective-date-as-of entries, or a posting-order view. Define as-of balances, reporting periods and overdraft checks for backdated events (including whether later historical balances are revalidated) before affected posting rules. No default date policy adopted by A4.

## 6. Derived balances and transfers (bounded A5/A6 implementation)

The authoritative balance of an account is the exact sum of its valid posted deltas in its currency. A query may return grouped balances but must never sum across different currencies as one number. Cached projections are out of initial scope; if later introduced, rebuildable from ledger with integrity checks. Empty valid ledger returns zero in the account's currency. Unknown account or detectable corrupt/incomplete data is an error, not zero. A pure function cannot establish that a supplied snapshot contains every committed record; the future repository must ensure completeness.

A5 implements `src/domain/ledger/history.ts`, `balance.ts` and `opening.ts`:

- `validateBasicLedgerHistory` validates the entire supplied account/event snapshot, including cross-event duplicate event IDs, entry IDs, raw operation keys and duplicate openings. It rejects special account types, negative openings and reversal/adjustment history while those policies remain pending. Archived basic accounts remain readable as historical references. Duplicate raw keys are rejected as an interim single-snapshot ambiguity guard, not a durable namespace or idempotent replay guarantee.
- `deriveAccountBalance` validates the full supplied history before deriving one known account's exact signed sum. `projectLedgerBalances` returns frozen per-account balances in supplied account order and separate currency buckets in registry order, including zero balances for known empty accounts. Income sums only income entries; expense is a positive magnitude of expense entries; opening and transfer affect balances but neither flow total. All returned totals independently enforce safe integer range using exact intermediate sums. A negative calculated balance is not authority to post an overdraft. Every supplied event is included, not an as-of/current/available balance or admission decision.
- `planAccountOpening` constructs a frozen active Cash/Bank/Wallet account candidate and either `opening: null` for a zero amount (explicit null event metadata), or one positive same-currency opening event with caller-supplied event/entry IDs, operation key and dates. It rejects an existing account ID and event/entry/key collisions with supplied history. No clock, generated identity, state mutation, posting, storage or replay. Future repository must atomically verify uniqueness, authoritative snapshot completeness, command identity for zero opening as well as positive opening, and account + event write.
- This first in-memory validator reuses whole-event validation against the supplied account list for each event. Revisit bounded history loading and indexing with the repository design; do not expose this as an unbounded storage query.

Synthetic INR example (major units for readability, all calculations in minor units):

| Event | Cash A | Bank B | Income contribution | Expense contribution |
| --- | ---: | ---: | ---: | ---: |
| Opening A | +10,000 | 0 | 0 | 0 |
| Income A | +5,000 | 0 | 5,000 | 0 |
| Expense A | -2,000 | 0 | 0 | 2,000 |
| Transfer A to B | -3,000 | +3,000 | 0 | 0 |
| Totals | 10,000 | 3,000 | 5,000 | 2,000 |

A transfer changes per-account balances, not the combined same-currency net position.

A6 implements `src/domain/ledger/transfer.ts`:

- `planTransfer` accepts exact command fields, caller-supplied IDs, dates and operation key; validates the whole supplied basic-account history and distinct known active Cash/Bank/Wallet endpoints, positive safe Money and matching currency. It constructs one immutable transfer event with exactly two distinct equal/opposite entries and returns frozen source/destination before/after balances. It rejects duplicate event/entry/raw operation-key identities through appended-history validation, malformed references, unsupported histories and any unrepresentable before/after projection total. Transfer leaves income, expense and currency-wide balances unchanged.
- Conservative simulation guard: source's supplied-history balance must cover the amount; candidate effective date must not precede any supplied event effective date. Equal effective dates are accepted without claiming intra-day ordering. This prevents later-effective credits in the supplied snapshot from funding an earlier candidate; it does not establish current time, date admission, complete history, holds, overdraft policy or actual available funds. No fees, FX, special-account transfers or repayment semantics admitted. No input mutation or actual write. A repeated command is rejected on a colliding supplied identity (or another validation gate); durable equivalent-command replay is not implemented.
- Future repository must atomically check authoritative complete history, applicable dates, account eligibility, available funds, identity and concurrency, then write both entries or neither. Repeated validation in this first pure implementation favors correctness over loading performance; review indexing and bounded reads before storage integration. On duplicate operation key with identical canonical payload, return the original committed result; conflicting payload rejects without writing. **Pending FD-08 design gate:** define durable operation-key namespace and lifetime, versioned canonical command fields, stable semantic values vs generated event/entry IDs and recorded timestamps, and replay ordering (duplicate detection and original committed result before mutable lifecycle/balance validation). Require atomic uniqueness and comparison inside the write transaction. A4 validates operation-key shape only; no durable retry namespace or canonical payload scheme adopted. Before actual posting, compare the full versioned semantic command excluding generated IDs/timestamps when not semantic, and atomically return the original result on equivalent replay before mutable-state admission. Do not treat a partial fingerprint as proof of equivalence. Cross-currency transfers and converted posting remain unsupported. Card repayment is a potential same-currency transfer under the proposed signs, not automatically an expense; special-account admission remains pending. No automatic EMI or recurring posting.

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
| A3 | Account identity/type and lifecycle validation (bounded candidate implemented; review/CI pending) | FD-03/09 common-model parts; dependent metadata decisions pending |
| A4 | Immutable event/entry types and structural validation (bounded candidate implemented; review/CI pending) | FD-04/08 structural parts; date admission and durable replay pending |
| A5 | Opening plan and exact supplied-history balances (bounded candidate implemented; review/CI pending) | FD-03/04/05 partial; authoritative storage, date admission and special account rules pending |
| A6 | Same-currency basic-account transfer plan (bounded candidate implemented; review/CI pending) | FD-06 partial; actual admission, available funds, special accounts, durable replay and atomic storage pending |
| A7 | Reversal and correction invariants | FD-07 |
| A8 | Independent domain review, test suite integration and exact-head CI | All applicable #9 acceptance |
| B (#8) | Typed SQLite adapter, migrations and atomic persistence | Domain contract and FD-10 |
| C (#10) | Account management UI wiring, first approved account types, then special types | Actual repository/device acceptance and applicable FD decisions |

Deterministic fixtures: A2 Money, A3 Account common-model, A4 Ledger structure, A5 Opening/Balance and A6 Transfer cases are implemented in `tests/domain/{money,account,ledger,balance,opening,transfer}.test.ts`, tested in an isolated local environment (66 tests). A5 adds 18 tests for exact projection, flow classification, currency buckets, zero/positive opening, identity collisions, whole-history integrity, rejected unsupported cases, order-independent sums and overflow. A6 adds 13 tests for exact two-entry transfer and before/after balances, flow/net conservation, all supported basic types/currencies, insufficient funds, ineligible endpoints, malformed amount/metadata, date guard, duplicate identities, invalid histories, safe boundaries and overflow, immutable deterministic plans. Actual posting/admission, full reversal/correction, durable replay and special-account cases remain proposed, not executed.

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
| Account identity, six classifications, canonical name, currency and lifecycle | Immutable common model; invalid/extra fields rejected; no persisted balance |
| Archive candidate | Matching ID/currency and zero balance; nonzero/mismatch/malformed evidence rejected; archived active-state operations rejected; original unchanged |
| Invalid leap day / same-day ordering | Deterministic validation and order |
| Display currency/decimal preference change | No stored monetary mutation |

A2–A8 must run pure Node TypeScript tests. A2 adds `npm run test:domain` (`tsx --test tests/domain/*.test.ts`). Existing mobile CI invokes `test:theme` and `preview:test` only; the dedicated domain command is not yet integrated. Run it explicitly; durable CI integration requires separately authorized protected workflow scope before A8 merge consideration. Do not claim unexecuted new tests passed from existing green CI. Maintain dumb-screen and import-boundary tests. #8 must prove fresh DB, migration upgrade, foreign-key enforcement, duplicate retries, failed second-side rollback, interrupted write recovery, persistence on restart and actual Android/iOS adapter behavior. #10 adds UI validation, Save single-flight and retry, no phantom balances and device acceptance. No new native verification claimed by this proposed contract.

## 9. Approval and next action

Review the A6 candidate and exact-head checks. FD-01/02 and bounded FD-03/04/05/06/08/09 are adopted under owner scope. Obtain FD-07 and applicable original-event, reversal-date, sign, reporting and correction decisions plus separate A7 scope before implementing reversal/correction candidates. Retain other pending policies before affected slices. A6 does not satisfy full Issue #9 acceptance. Draft PR only, no merge authorization, no changes to Issues #8/#10/#11/#12 or PR #26. See the [active task](../../.ai/tasks/2026-12-07-finance-domain-foundation.md).
