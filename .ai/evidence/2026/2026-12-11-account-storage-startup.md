# D04.5b — Automatic Storage Bootstrap and Splash Readiness

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-11-account-storage-startup.md); earlier path-retention statements refer to their original checkpoint. Preserve unresolved gates and all original evidence; only documentation link destinations are rebased. Project/local sync remains PENDING_SYNC where recorded in the active follow-up.

> **HISTORICAL EVIDENCE — 2026-12-13 IST classification.** D04.5b storage startup/bootstrap candidate evidence. D04 synthetic V10 development was delivered through PR #40; this local receipt is not independent proof of exact native startup, recovery, retained-data or production acceptance. Start with the [compact Account handoff](../../tasks/active/account-persistence.md) and [canonical delivery acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). All original status rows, assignments, instructions, headings and test results below are retained as evidence at their recorded revisions, not current authority or acceptance. [Immutable original](https://github.com/im-tnyx/TK-Money/blob/ef9cc789bc49069760f47baac423a28107658209/.ai/tasks/2026-12-11-account-storage-startup.md).

| Field | Value |
| --- | --- |
| Status | Local correction for publication review; native acceptance pending |
| Objective | Start and verify selected development Account storage during Splash without manual initialization |
| Implementation owner | Codex (this session); self-review only |
| Coordinating owner | Repository owner |
| Approval evidence | Owner's D04.5b instruction in this session; implementation and local validation only |
| Branch / base SHA | feat/account-v10-integration / d255e09926fa7b246b62d5bf353b7a29a5074299 |
| Last implementation commit | No new commit or publication; exact candidate tree in external local validation receipt |
| PR | https://github.com/im-tnyx/TK-Money/pull/40 — verified open Draft at baseline |
| Tracking Issue / Project item | https://github.com/im-tnyx/TK-Money/issues/9 — verified open; canonical Project item unavailable |
| Project status / metadata | Live Project status unverified; PR baseline records Blocked/PENDING_SYNC; preserve metadata |
| Project sync | PENDING_SYNC, 2026-12-11 UTC: no Project capability available; no external mutation authorized in this publication-review handoff |

## Required context

Read root AGENTS.md, current pointer, finance rules, Project/review guides, D04 preflight and the existing development activation record. The idle current pointer was stale against the owner's explicit D04.5b authorization and live PR #40. Historical PR #31/activation receipts are not current candidate validation.

## Scope and decisions

- Selected Android/iOS development owner remains inert at construction. AccountsProvider's application effect starts its process-retained coordinator. StrictMode replay, Fast Refresh and remount use the canonical owner's same bounded task; cleanup never closes SQLite. A policy marker rejects pre-bootstrap owners retained from the old manual build and requires a full restart, so Fast Refresh cannot reuse their migration authority.
- Automatic development composition admits only a truly empty version-zero database or exact valid V10. Older retained/interrupted checkpoints and unexpected schemas fail closed. D04.5b originally committed ordered checkpoints separately; D04.5b.1 below supersedes that fresh-bootstrap decision. Historical isolated migration fixtures retain their separate contract.
- The 8-second storage deadline releases presentation only; the operation continues, remains observed and cannot authorize a concurrent retry or unverified writes. Root readiness waits concurrently for Theme/Fonts, Currency and Account storage; its overall 12-second deadline also covers stalled preferences. Native and in-app Splash share that gate. Existing launch destination remains Transactions.
- Normal Account flow has no Initialize action or idle initialization invitation. Slow startup shows a wait/restart notice; verified late completion replaces it. Failure and pending recovery retain existing explicit inspection, resume/cancel/acknowledge controls. Explicit inspection can safely retry empty bootstrap or exact V10, never retained migration. No automatic financial replay.
- Existing immutable runtime publication, six groups, Save/Rename/Archive/Payment Mode refresh, currency/confirmation/editor gates and synthetic-data notice remain. No focus refresh, polling, new dependency, finance rule, retained V3 access, production activation, reset/deletion or protected workflow changes.
- Allowed paths: root layout/launch, native development composition/provider/startup coordinator, integrated adapter and Account route, focused data/source initialization tests, bridge inventory, this brief and current pointer. No visual geometry or shared token change.

## Validation and review

Node 24.22.3 / npm 11.19.1 on Linux Cloud. Locked npm ci succeeded with package/lockfile unchanged. Full compiler, Expo SDK compatibility, Domain/Data/Theme/Preview suites, attribution/integrity fixtures and both local JS exports are recorded with exact final tree, paths, exit codes and counts in the local validation receipt. Full and production npm audits report six moderate affected entries, no high/critical findings; no waiver, update, suppression or audit fix. The existing esbuild install-script policy warning remains deferred.

Initial validation exposed stale initialization source assertions and bridge inventory; updated only the authorized startup contract, retaining construction, platform/exclusivity and recovery assertions. Signing fixtures initially rejected inherited token variables; rerun in a credential-free child environment without changing their assertions. tsx and port fixtures require command execution outside the network-isolated sandbox. No skipped/disabled tests used to obtain a pass.

Added 21 data regressions and one Preview source regression: inert/duplicate startup, timeout and late completion, rejection, readiness combinations, empty/cold reopen, retained V2–V9 rejection, pending V10 create and Bank operations in both phases without replay, unexpected schema, actual delayed SQLite entry denial, safe inspection retry and corrupt/retained checkpoint rejection. Existing six-group and verified lifecycle regressions run in full. The JDK-17-only signing fixture runs with a checksum-verified temporary Temurin JDK 17; the installed system JDK is 21. No app dependency change.

Review type: self-review plus locked automated validation; independent/formal review unavailable. Hosted exact-head required App checks cannot apply to an unpublished tree. No approval or merge readiness inferred from local fixture checks.

## Handoff

Do not publish, merge, create another PR or dispatch APK builds in this scope. Publication reviewer should inspect the exact candidate tree and local patch/receipt, then separately authorize publication to existing PR #40. Project #3 remains PENDING_SYNC; Issue #9 remains open.

Native gaps: mounted React StrictMode/Fast Refresh/remount observation; Android/iOS first-install empty Overview, offline cold restart with six saved groups, Save/Rename/Archive/Bank payment-mode return paths, actual slow/failing startup and recovery UI, and visual/keyboard/accessibility checks. Host SQLite fixtures and Android/iOS JS exports do not establish Expo native runtime or physical persistence acceptance. Existing security disposition and independent review gates remain open.


## D04.5b.1 — Atomic fresh database correction

Owner instruction in this session authorizes the bounded P1 correction from unpublished tree `5b776d39e49b2c460f0bc50d96c7a326598f3862`; published PR #40 remains open Draft at `d255e09926fa7b246b62d5bf353b7a29a5074299`. Implementation owner remains Codex; this is self-review and automated validation, not independent/formal approval. No publication, merge, dependency upgrade, reset/deletion, retained migration or APK dispatch authorized. Project #3 remains PENDING_SYNC (live canonical item capability unavailable; preserve all metadata and Issue #9 open).

P1: independently committed V3–V9 fresh checkpoints could survive process termination and then be rejected on cold startup. Selected development fresh initialization now calls a dedicated V0-only policy in account-upgrade.ts using the existing createSqliteDatabase transaction manager. Empty V0 is verified inside the same BEGIN IMMEDIATE transaction as the unchanged ordered INVESTMENT_MIGRATIONS V1–V10 bytes. Before commit, the policy reuses the verified Investment foundation/exact schema/quick-check/FK policies, verifies foreign-key enforcement and full integrity_check, and requires every trusted V10 table to be empty (financial rows, identities, receipts, evidence and recovery). It exposes initialize/close only and rejects existing V10 too; populated V10 still reopens via the existing exact runtime owner.

The selected development branch bypasses checkpoint migration for fresh initialization only. Historical isolated checkpoint/fixture behavior and migration SQL remain unchanged. Retained V2–V9 still fail closed, including discovery-to-open races. A new atomic startup-policy marker requires a full restart if Fast Refresh retains the pre-atomic owner. Single owner/connection admission, coordinator/deadline semantics, root Splash readiness and explicit financial recovery remain intact.

Allowed delta paths: account-upgrade.ts; isolated-account-upgrade-orchestrator.ts; native-v10-account-candidate.ts; focused startup and orchestrator data tests; native storage source assertion; Data bridge case count; this brief and current pointer. No application screen, coordinator, transaction-manager, SQL-byte, financial-contract, dependency or protected-workflow change in this correction.

Added 22 regressions: failures after each V1–V10 boundary and before final COMMIT; actual SIGKILL during migration, before commit and after commit with SQLite hot-journal recovery to V0 or committed V10 and successful cold retry; discovery/open races; strict bootstrap capability rejection of existing V2–V10; final integrity/FK/empty-foundation verification failure; uncommitted fresh-bootstrap timeout without close/retry/write admission; unchanged SQL bytes/order and exactly one bootstrap write transaction/commit. Earlier populated V10 reopen, V2–V9 rejection, explicit pending-operation recovery without replay, inert construction and historical migration tests remain. Updated the existing retained-owner regression to model the previous pre-atomic policy marker. Full Data bridge expected cases: 864 (842 prior + 22 new); inventory unchanged.

Full locked validation and both local platform exports are recorded with actual counts, exit codes, exact candidate tree and both incremental/cumulative patches in the external local D04.5b.1 validation receipt. Native Android/iOS acceptance, required hosted exact-head App guards, independent storage/security review and existing audit dispositions remain open. No native process-death/device claim is inferred from Node SQLite subprocess tests. Next action: publication review of the new exact local tree only.
