# Account persistence and group-isolated management

Status: A9 group-isolated design and B1a driver-independent SQLite candidate implemented; native dependency, adapter, unresolved financial/security decisions and activation remain pending. [B1 scope](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7490934971). [Finance domain](FINANCE-DOMAIN.md) remains authoritative for approved money and ledger invariants. Refs [#9](https://github.com/im-tnyx/TK-Money/issues/9), [#8](https://github.com/im-tnyx/TK-Money/issues/8), [#10](https://github.com/im-tnyx/TK-Money/issues/10), [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31).

## 1. Goal and scope

A working offline Add Account -> Account list -> Manage Accounts vertical slice. Keep one shared finance foundation and isolate each financial account type's command, metadata validation, admission, persistence mapping and edit policy. Reuse existing UI forms, tokens, currency preferences and navigation. No redesign, generic transaction posting UI, cloud, auth, bank connections or FX. PR #32 owns ongoing account screen/keyboard changes; do not touch overlapping UI until it is merged and the branch is reconciled (or a coordinated alternative is approved).

## 2. Module boundaries

Proposed layout (create folders only as a concrete slice needs them; retain current common domain modules):

```text
src/domain/
  money/                       existing
  ledger/                      existing
  accounts/
    account.ts                 existing common immutable model
    account-type.ts            existing discriminants
    account-validation.ts      existing common validation
    account-lifecycle.ts       existing common lifecycle
    cash/                      cash-specific command and admission
    bank/                      bank-specific command and payment-mode rules
    wallet/                    wallet-specific command and admission
    credit-card/               card-specific policy (deferred)
    loan/                      loan-specific policy (deferred)
    investment/                investment-specific policy (deferred)
src/features/accounts/
  application/                 typed use cases and repository ports
  groups/
    cash/                      draft-to-command adapter
    bank/                      draft-to-command adapter
    wallet/                    draft-to-command adapter
    credit-card/               deferred
    loan/                      deferred
    investment/                deferred
  ...                          existing screen/controllers and drafts retained
src/data/
  sqlite/                      connection, migrations, write serialization
  accounts/                    account repository and type-specific mappings
```

Domain imports neither feature nor data code. Application imports pure domain and owns repository interfaces; SQLite implementations satisfy those interfaces. Composition injects dependencies. Do not split into six databases, duplicate money arithmetic, or add a generic service framework. Dispatch by exhaustive discriminated command union, not by mutable UI label. Each group module accepts only its own fields/type and rejects unexpected fields; no cross-group imports of policy. Shared basic opening helper delegates to existing planAccountOpening; it must not become a generic special-account opening function. Existing transient group drafts remain isolated; only the active group's approved snapshot is submitted. No stale callback/currency origin may save the wrong group.

## 3. Group decision matrix

| Type | Existing UI fields | Proposed first persisted scope | Pending approval / gate |
| --- | --- | --- | --- |
| Cash | name, currency, opening amount | common account plus optional opening event | empty amount handling, naming/count rules, local effective date |
| Bank | common fields, payment mode drafts | common account, optional opening, separately typed mode metadata | mode types/caps/names, stable IDs, edit/remove rules; never credentials |
| Wallet | common fields | common account, optional opening | provider metadata not collected; independent command |
| Credit card | name, currency, available limit, credit limit, billing/due day | separate liability metadata and approved opening debt model | actual outstanding must be explicit; do not infer debt from limit minus availability; statement/calendar/credit policy |
| Loan | name, currency, principal, EMI, fees, interest, first EMI date | separate borrowed-loan model and approved outstanding/schedule | principal vs outstanding, fees, rate, rounding, schedule, disbursement semantics |
| Investment | name, currency, amount, start date, tenure | separate capital/holding metadata and approved opening semantics | contribution vs value, asset classes, valuation and maturity rules |

The first vertical slice is Cash, followed by Bank, then Wallet; card/loan/investment Save remains disabled until their individual contracts are approved and tested. Do not silently discard unsupported bank modes or special fields. Until Bank metadata contract is implemented, either block Bank Save with modes or keep that group unavailable for Save; final product choice pending. Existing custom groups are AsyncStorage display labels only, not new financial account types. Assigning accounts to custom groups requires stable relational mapping and explicit removal/reassignment policy; no migration of display preferences in the initial slice.

## 4. Proposed storage contract (FD-10, not approved)

Single local SQLite database; verify Expo SDK/Expo Go compatibility before adding expo-sqlite. Keep settings in existing AsyncStorage; financial records must not be stored there. One versioned migration chain; enable foreign keys on every connection before transactions, verify PRAGMA state, serialize writes, use bound parameters and reject invalid rows when decoding. Keep database initialization single-flight, migrations ordered and atomic with version updated only on success. No silent destructive reset; preserve DB on failure and show redacted actionable error. Reject unsupported newer schema. Decide backup exclusion, encryption/threat model, device-local storage lifecycle and recovery before writing real financial data; do not assume default SQLite is encrypted or excluded from OS backup.

Candidate tables (not executable DDL):

| Table | Required concept |
| --- | --- |
| accounts | opaque PK, canonical name, immutable type/currency, active/archived state, approved creation metadata |
| ledger_events | opaque PK, kind, effective date, UTC recorded timestamp, unique event operation key, reversal/replacement links where applicable |
| ledger_entries | opaque PK, event/account foreign keys, signed nonzero integer minor units, currency matching account; no mutable balance |
| operations | durable unique command key, command version/kind, canonical semantic payload, committed result reference; covers zero opening as well |
| bank_payment_modes | bank account FK, stable mode identity, approved kind/name; no secrets; only when approved |
| later type metadata | separate typed relations keyed to accounts; only approved group fields; no generic nullable mega-table |

Index ledger entry account/event references and account type/status; verify bounded reads and explain query plans before scale. Enforce safe integer bounds at decoder, SQL constraint and aggregate projection; use exact domain arithmetic, avoid unsafe SQLite aggregate conversion. Never sum across currencies. Preserve originals and FK integrity; no cascade deletion of posted history. Account/ledger row currency consistency and type-specific metadata invariants require both schema and transaction validation. Exact DDL, driver APIs, migration version and durable ID generation are B1 decisions; no dependency or lockfile change in A9.

## 5. Command and transaction contract (proposed)

Typed create commands are a discriminated union; first Cash command contains kind, name, currency, opening amount and an operation key, with generated identity/time supplied by application/repository using approved providers. Semantic payload canonicalizes validated name and exact minor units; do not include generated IDs or recorded timestamps as semantic fields unless the policy explicitly requires them. Effective date is semantic if explicitly selected, and an approved default must be captured consistently for retries. Keep full versioned canonical payload, not only a hash. The group-specific adapter cannot manufacture a balance from a draft.

Within one serialized write transaction: lookup durable operation key first; if committed and same semantic payload, return original result (even if account later archived); if conflicting, reject. Otherwise load authoritative complete relevant history, validate applicable group and financial rules, use existing opening planner and safe projections, insert account plus approved metadata and optional opening event/entry, insert committed operation result and commit. Zero opening must still insert account and operation record; no zero ledger entry. Any failure rolls back all rows; UI must not publish a phantom account. On uncertain response, retry same key and payload, not a new key. Edited command after definitive failure gets a new key; never silently convert a retry into a new create. Define operation namespace/lifetime and crash/retry UI behavior before implementation. No claim that pure domain supplies atomicity or complete history.

Rename preserves type, currency and ID; reject archived edits. Archive uses authoritative zero balance checked inside write transaction; nonzero archive, restore, hard delete, opening edit, type/currency changes remain unapproved. No fake zero for corrupt/incomplete history. No account count cap, duplicate-name policy or Default Cash auto-create adopted without approval.

## 6. Read model and UI integration

Account screen and Manage Accounts share committed repository-backed query state. Build grouped read model using stable built-in type IDs and per-currency Money; display formatting does not change stored amounts. Active list excludes archived accounts; Manage Accounts may show archived section after UX approval. No aggregate cross-currency balance, no direct SQL from React screens. Refresh/invalidate after committed writes and on appropriate route focus, guard stale async results. Loading/empty/error/saving states; preserve draft on failure and block repeated presses with single-flight Save. Navigation back only after commit/replay success; preserve existing keyboard clearance, accessibility, shared components and theme. Account Edit is metadata-only; no opening balance mutation. UI remains disabled until underlying group is fully implemented and verified.

## 7. Sequenced delivery in Draft PR #31

| Slice | Deliverable | Gate |
| --- | --- | --- |
| A9 | this design and task brief | owner group separation requested; pending decision review |
| B1 | approved FD-10, SDK-compatible driver, migration and transaction infrastructure | explicit dependency/schema/security scope approval |
| B2 | Cash typed repository, operation replay and atomic opening | approved Cash admission/date/identity policy; DB rollback and restart evidence |
| C1 | Cash Save, Account list and Manage Accounts (rename/archive) end-to-end | PR #32 merged/reconciled or coordinated nonoverlap; real device validation |
| C2 | Bank vertical slice including approved payment-mode handling | Bank metadata approval; isolated tests |
| C3 | Wallet vertical slice | Wallet approval and independent tests |
| C4+ | Credit Card, Loan, Investment individually | separate financial contracts and scope for each |
| D | integrated review, CI, native acceptance, owner merge | existing integrity blocker, independent exact-head review, separate merge decision |

Separate commits per slice; do not use PR expansion to bypass protected checks. #9, #8, #10 remain canonical non-closing references; #28 remains separate. No code/DDL in A9.

## 8. Acceptance fixtures for later implementation

- Cash positive/zero opening; invalid precision, unsafe values, unsupported currency, negative opening rejected; no other group's fields accepted.
- Atomic rollback after account insert, after opening event insert, after entry insert and before operation result; no partial records.
- Same-key equivalent retry returns same account including zero opening; conflicting payload rejects; concurrent writes and uncertain response do not duplicate.
- Fresh database, migration upgrade, failed migration preservation, foreign keys, corrupt row fail-closed, restart and offline persistence on Android and iOS.
- Group isolation: switching forms never persists previous group's data; Cash cannot write Bank/card/loan/investment metadata; each group's error stays isolated; existing stored accounts unaffected by a newly enabled type.
- Grouped account list, currency-separated balances, rename and zero-balance archive, no mutable opening edit, no phantom row after error, no duplicate save.
- Existing theme, 16dp keyboard behavior, navigation, currency origin and accessibility regression checks. Native runtime evidence is required, not inferred from bundles.
- All domain tests and repository tests executed under declared toolchain and native adapter checks as applicable. Independent review and existing protected-change disposition before merge.

## 9. Decisions needed before B1/B2

Proposed only: SQLite driver and exact SDK compatibility; schema/migration and local privacy/recovery strategy; stable ID and operation-key generation/namespace/lifetime; local effective date and timestamp policy; blank opening amount semantics; name/duplicate/count policy; archived visibility and UX; Bank metadata and custom group assignment. Existing approved safe integer/currency/lifecycle restrictions remain. Cash is the first bounded vertical slice, not authority to enable all six Saves. Record explicit approvals before implementation.


## B1a driver-independent SQLite candidate (2026-12-07 IST)

[Owner scope](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7490934971) authorizes B1; reconciled baseline 30c24e9c94f9840078fd8d27818d735386470f33 includes PR #32. B1a implements only common SQLite infrastructure, not an activated native database. Source: src/data/sqlite/schema.ts and database.ts. One versioned STRICT migration creates accounts, ledger_events, ledger_entries and account_create_operations (creation-specific durable key/result storage, not implemented replay). Six common type discriminants are representable in the schema, not Save admission. Special metadata, actual dates, durable command canonicalization, ID generation and business policies remain gated. SQL constraints enforce currency-reference consistency, unique identities/keys, nonzero safe integer entries and referential links; they do not replace domain validation or enforce all event cardinalities and immutable posting semantics. No mutable balance. The migration is a candidate until native activation; future type metadata uses separate tables.

The driver-neutral manager has one lazy private connection and an ordered queue for initialize/read/write/close, enables and verifies foreign keys, checks schema version and foreign-key consistency, atomically runs ordered migrations with user_version, rejects unknown newer/unversioned nonempty DBs and preserves data on migration failure. Writes use BEGIN IMMEDIATE and roll back on failure, including swallowed statement failure; rollback failure poisons the manager. Callbacks use scoped parameter-binding interfaces, not raw native handles. This is a trusted repository API, not a SQL sandbox or SQLite authorizer; do not pass untrusted SQL or re-enter the manager from a callback. Native driver must supply an exclusive connection and no out-of-band writes; full schema-drift diagnostics, decoder/canonical-payload contracts, crash recovery and native security remain pending.

Expo SDK 58 docs recommend expo-sqlite ~58.0.18 and list Expo Go support: https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/. Local npm view failed EAI_AGAIN and git ls-remote failed DNS; no actual install or generated lockfile available. Do not infer registry resolution, native SDK compatibility check, or native database encryption/backup exclusion. Package dependency and lockfile unchanged; test:data script only added. No app initialization or financial data write, no group/UI/Save change. B1b must install through npx expo install expo-sqlite in an accessible checkout, verify exact lockfile, implement and test the native adapter, resolve local security/backup/recovery policy before activation and obtain declared-toolchain/native evidence. No protected workflow edit; test:data not yet invoked by CI.

Isolated local strict TypeScript 5.8.3 ES2022 compilation, Node 22.16.0 built-in SQLite 3.49.1: 8/8 synthetic tests PASS after fixing a test assertion for SQLite's null-prototype result objects. Tests use real in-memory/file SQLite, not mocks for normal operations: initialization, foreign keys, zero/positive opening fixture persistence across close/reopen, currency and safe integer rollback, duplicate keys and caught statement errors, serialization/escaped session, failed migration rollback and upgrade, unsupported version/unversioned DB rejection and injected rollback failure. These are fixture-level database tests, not Account Repository or native Expo tests. Source/test Git blob hashes matched local tested files; exact full checkout and declared Node 24/TS6/tsx execution unavailable. Fresh PR checks pending, existing integrity guard blocker and independent review remain. No main write, merge, issue closure or rule change. Project PENDING_SYNC; #8 implementation started, intended In Progress with native dependency blocker; #9 last Blocked; #10 pending. No board mutation.


## B1b partial — injected Expo adapter (2026-12-07 IST)

[Owner scope](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7491093552). Baseline b87d00f1ff4e72ccf81a1b3f6b5155909f95a7f6. New src/data/sqlite/expo-driver.ts is an injected structural adapter for the documented Expo async SQLite API, not an installed expo-sqlite integration. Lazy opening takes an explicit trusted composition location; snapshots name/directory, rejects malformed names, requests useNewConnection with change listeners disabled, maps execAsync/getFirstAsync/getAllAsync/runAsync/closeAsync, copies bound parameter arrays and exposes only the existing SqliteDriver. The single manager still controls BEGIN IMMEDIATE, foreign keys, rollback and redacted errors; no Expo transaction helper or extra connection during writes. The location validation is not a sandbox or proof of local-only storage/backup exclusion. Do not invoke this adapter for real data before platform location, encryption/threat model, backup and recovery decisions are approved and verified. SDK reference: https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/ (search index verified API; direct page access unavailable). Exact native package types must be checked after installation.

Local npm view expo-sqlite@58.0.18 failed EAI_AGAIN again; no generated lockfile or full checkout. No dependency, lockfile, schema, manager, workflow or UI change. Isolated TypeScript 5.8.3 strict ES2022 and Node 22.16.0 SQLite: 4/4 new tests passed using real file SQLite behind an Expo-shaped test double, verifying lazy fresh connection, explicit location, bound data, close/reopen persistence, FK rollback and error redaction. Exact existing manager/schema blob hashes and new source/test hashes verified before publishing. Prior 8/8 B1a evidence is separate, not rerun in this slice. No actual Expo import, package compatibility check, native test, declared-toolchain test:data execution or real Account Save. Remaining B1b requires accessible locked installation, actual native type binding, approved privacy/storage policy and device runtime evidence. Do not interpret this as B2 approval.


## B2 isolated Cash repository candidate (2026-12-07 IST)

[Scope record](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7491378033). Baseline 7c1f359c22f3e182b2ec36093a8ce0fddbd7bbd0; native B1b installation remains blocked by reproduced registry EAI_AGAIN. To unblock group-specific engineering without activating real financial writes, implement Cash-only synthetic-fixture candidate: src/domain/accounts/cash/create-command.ts, src/features/accounts/application/cash-repository.ts, src/data/accounts/basic-history.ts and cash-repository.ts. No new runtime composition. The command accepts only Cash, requires explicit valid decimal opening amount and effective date, supplied opaque IDs/operation keys and positive-opening UTC timestamp; zero opening requires null event metadata. Existing domain parser and opening plan are reused. V1 canonical semantic payload records type, canonical name, currency, exact minor units and effective date; generated identities/timestamp are not semantic. No default amount/date, ID generation, global key namespace, retention, name uniqueness or business date-admission policy adopted. Pending decisions remain gates before activation.

Creation runs in one serialized write transaction. Lookup durable operation key before new admission; version mismatch fails, different canonical payload conflicts, same payload validates existing basic history and original Cash opening evidence and returns the original account ID even after rename/zero-balance archive. New admission loads all accounts/events/entries (including archived), validates history via existing domain, invokes planAccountOpening, inserts account and optional opening event/entry plus operation record atomically; each insert must affect one row. Zero opening has no entry. The list method derives balances from the same complete basic-history projection, returns only Cash rows (including status; UI filtering deferred) and never stores mutable balances. Full history read depends on one private serialized manager with no out-of-band writer. It fails closed for corrupt or special-account histories, including same-payload replay; it is not a general future mixed-account query. Existing O(E*A) validation and unbounded snapshot size remain scale limitations. Canonical-payload version migration, cross-command key namespace, durable UI retry-key retention across process death, explicit date/identity policy, corruption/recovery and security review remain pending. No claim of tamper-proof storage or automatic crash recovery in the app.

Isolated strict TypeScript 5.8.3 ES2022 / Node 22.16.0 SQLite 3.49.1: 9/9 new Cash tests + 4/4 existing Expo-shaped adapter tests PASS in same run (13/13). Fixtures cover group rejection, exact amounts, zero/positive creation and file reopen, same-key equivalence and conflict, concurrent retry, each of four write failures, duplicate identity, aggregate overflow, corrupt/special history, archive/rename replay, missing opening and simulated lost COMMIT response with fresh-connection replay. INR/USD balances remain distinct. All 19 reused source and adapter-test Git blob hashes match baseline; five new source/test hashes match tested files. No full checkout or declared Node24/TS6/tsx data run; previous 8 B1a tests were not rerun. No native package install, DDL, manager, dependency, lockfile, UI, workflow or other group changes. Save stays disabled. Exact baseline mobile and fixtures success (jobs 146858504315 and 146858506300), attribution success (146859091146), integrity failure (146859109373), runner logs 146858486758 confirm solely protected mobile.yml. Fresh CI/independent review pending; no bypass/merge. Project #3 PENDING_SYNC; #8/#10 remain open and #9 merge blocker preserved. Next: native B1b dependency/binding and local storage policy; Cash lifecycle and draft/controller integration candidate after applicable scope approval. No production DB access until all activation gates satisfied.


## B3 isolated Cash lifecycle candidate (2026-12-07 IST)

[Scope record](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7491556368). Baseline 5c2dbf99ebda3693fc81d143eb024515acc2fcd8. Cash-specific strict discriminated commands cash.rename and cash.archive in src/domain/accounts/cash/lifecycle-command.ts; typed manage port in src/features/accounts/application/cash-repository.ts and implementation in src/data/accounts/cash-lifecycle.ts delegated by the Cash repository. Name-only rename; canonical expectedName rejects stale form against current account name. This is an optimistic name comparison, not a revision counter or ABA-proof concurrency policy. No automatic lifecycle replay after an uncertain commit; reread the current persisted state, then require a fresh user decision. No arbitrary field update, opening edit, currency/type/ID change, restore or deletion. Only active Cash can be updated; missing, wrong basic type, archived, stale and nonzero archive receive explicit statuses. Unchanged rename writes no row. Both successful updates run inside the existing serialized write after reading and validating complete supplied basic history; reuse domain renameAccount, projectLedgerBalances and proposeAccountArchive. Both positive and negative balances reject archive. SQL binds values and checks active Cash, original name and currency, requiring exactly one changed row. Archive changes status only; ledger and creation operation evidence unchanged. Cash list still returns both lifecycle states; presentation filtering deferred. Existing full-history, corruption-detection and scale limits remain (not tamper-proof; missing whole records cannot necessarily be detected). Unsupported special-account history fails closed. Production lifecycle versioning/retry, activation and local security/recovery policies remain pending.

Isolated strict TypeScript 5.8.3 ES2022 / Node 22.16.0 SQLite: 21/21 PASS (8 new Cash lifecycle, 9 B2 Cash create/list, 4 Expo-shaped adapter tests). Exact reused source/test hashes and all five candidate code/test hashes matched local validated files. New fixtures cover strict command shapes, rename/no-op/reopen, zero balance with posted synthetic history, positive/negative rejection, stale queued operations, Bank/Wallet isolation, rollback and corrupt/special-account history rejection. Creation replay and ledger records preserved through rename/archive. No full repo checkout or declared Node24/TS6/tsx run, no native device test, earlier eight B1a fixtures not rerun. Baseline B2 exact mobile and fixture checks success (jobs 146867645840, 146867646239), App attribution success (146868701299), integrity failure (146868720978), runner logs 146867965366 confirm solely protected mobile.yml. New-head CI and independent review pending. Registry/GitHub DNS block persists. No schema, dependency/lockfile, UI, other account type, workflow/protection, production posting or Save activation change. Project #3 PENDING_SYNC, canonical #8/#10 open, #9 blocker preserved. Keep Draft. Next: bounded Cash form/controller and list/manage read-model candidate; native B1b install, actual binding, approved storage/identity/date/retry policies and device verification remain mandatory before real Save.


## C1a isolated Cash form/save controller candidate (2026-12-07 IST)

[Scope record](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7491831256). Baseline 3cdc7677cb7f7082860997b9b57f3f3469cbab79. Two group-specific feature modules under src/features/accounts/groups/cash: cash-form.ts validates active Cash draft, interaction readiness, current configured posting currency, exact explicit amount and canonical name with existing domain functions. Cash form origin uses both revisions and raw name/currency/amount, compared with fresh live context before identity preparation and immediately before the write. Caller must supply current committed editor context (external readiness excludes controller's own saving state); one controller per editor session, not a global singleton. cash-save-controller.ts injects repository create port, explicit identity/date preparation and list refresh; no direct SQLite or UI imports. It snapshots/freeze-copies the validated command, serializes save/retry/refresh and exposes observable state; ignored versus handled boolean does not mean success. No default amount, identity/date generation, FX or other group rules. No new state library.

A repository rejection or malformed success result is treated as uncertain: preserve the exact command and key, block a new Save, only retry the same command if the live origin remains valid and equal. Changed context yields retry-blocked and requires reconciliation; no automatic re-key/discard path. Key conflict is terminal for this editor. Committed created/replayed result is known before refresh; refresh failure keeps committed account ID and enables refresh-only retry without a second create. No raw exception text in controller state. These are bounded engineering safeguards, not a durable process-death recovery or navigation policy: production composition must retain unresolved attempts, prevent editor closure/remount/group change while appropriate, implement durable identity/retry policy and explicit reconciliation, and not equate the injected refresh callback with a validated shared list store. Current UI saveAction remains disabled and all existing drafts/screens untouched. No schema, repository, other group, dependency/lockfile, workflow, native activation or protection change.

Validation: isolated TypeScript 5.8.3 strict ES2022 compile (available Node types from ts-node) and Node 22.16.0 SQLite 3.49.1; 31/31 executed (10 new controller/form tests + 21 prior Cash lifecycle/create/adapter tests). First compile invocation used wrong typeRoots and failed missing Node declarations; corrected actual typeRoots and compiled all included files successfully. Existing 30 source/test Git hashes verified against baseline; three new tested hashes verified exactly before commit. Earlier eight B1a tests not rerun. New tests cover input/currency/revision checks, stale group/text, single-flight commit/refresh, subscriber failure, frozen same-command retry and changed context block, independent refresh retry, key conflict, preparation failure, invalid success identity, explicit zero and real SQLite response-loss replay followed by list refresh. No full checkout or declared Node24/TS6/tsx run; no actual native device. GitHub/npm registry DNS failures reproduced; package and lockfile remain untouched. B3 baseline executable mobile/fixtures passed; metadata-only skipped run does not supersede results. Required attribution success and integrity failure (latest check IDs 146875655362 and 146875681418); prior exact-head runner 146872578939 established protected mobile.yml finding. Fresh C1a CI and independent review pending. Project #3 direct sync unavailable PENDING_SYNC; #8 and #10 open, #9 merge blocker preserved. Keep Draft. Next C1b Cash list/manage read-model and refresh state candidate, then actual composition only after B1b locked install, storage/security/identity/date/recovery decisions and native device evidence.
