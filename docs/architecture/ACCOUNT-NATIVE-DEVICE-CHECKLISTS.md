# C8d synthetic Account device checklists

> **Delivery 04 extraction context (2026-12-11):** This document preserves historical integration evidence from the immutable PR #31 source `20428930fd8c8161a150db8ca1838a23587fa453`. It is not the active task pointer or fresh acceptance evidence. D01-D03 are merged through `933575c8d042f4158f301c0ae948f58e2ea8d7cc`; D04 is an unpublished development-only candidate, with candidate validation, native device acceptance, security disposition and merge authorization pending. Deferred reminders, diagnostics, retained-file migration and production storage are outside this delivery. Historical repository links are pinned to source snapshots; dated status and approval statements below apply only to their recorded revisions.

## Owner-directed Expo Go-first / consolidated iPhone native acceptance (2026-12-11 IST)

Complete feasible preceding Android and iPhone testing in existing Expo Go first; schedule standalone iPhone native-only cases for a final consolidated device session. Keep every unexecuted native case DEFERRED / NOT RUN. Existing Android evidence stays scoped; no automatic rerun, additional installation, signing or build. C8d.4 must review any nondeferrable iOS-specific activation prerequisite; no blanket waiver or V10 selection. Target one reviewed installation only where artifact provenance and case coverage permit. Record OS termination and exact artifact/source evidence per native case. See [live tracker](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/ACCOUNT-AGENT.md) and [native integration contract](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/docs/architecture/ACCOUNT-NATIVE-INTEGRATION.md). All existing individual acceptance rows and stop conditions below remain intact.

## Owner-reported Expo Go version follow-up (2026-12-11 IST)

Owner follow-up reports Android Expo Go client `50.0.5`, Supported SDK `58`; iPhone client `58.0.8`, Supported SDK `58.0.0` (SDK 58). Preserve the reported client strings verbatim, including the unusual Android client/SDK combination; do not silently normalize to 58.0.5. No screenshot, independent verification or assertion these are the exact binaries at the earlier test time. Device models, OS versions, exact tested/served source SHA, UTC time, preview correlation and conditional recovery occurrence/action remain pending. Existing 22/22 owner-reported PASS rows unchanged. No need to repeat tests solely to reconstruct missing metadata.

See [version receipt](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-retained-v3-baseline.md#owner-reported-expo-go-versions-2026-12-11-ist) and [C8d.4 review](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-preactivation-gate-review.md).

## Case-level owner-reported V3 results (2026-12-11 IST)

Owner explicitly submitted PASS for each of the 11 named scenarios on each platform (22/22 reported; zero reported FAIL). This is case-level owner attestation, not independently observed device execution or exact-SHA acceptance. The report does not include device models, Android/iOS versions, Expo Go versions, tester identity beyond owner role, exact test UTC time, exact selected/served SHA, managed sync receipt/health or fresh-launch correlation, screenshots, internal ledger/receipt evidence or recovery phase/action. Full restart and persistence are reported PASS, not independently observed. For conditional recovery, retain the submitted PASS on both platforms but mark actual occurrence/execution and phase/action UNVERIFIED; do not infer that a pending operation occurred or manufacture a fault. If not encountered, reconcile as NOT RUN (not encountered) for executed acceptance, preserving original report. Scenario labels do not prove every expected sub-assertion (e.g. applied/unapplied mode distinction, receipt counts, rejected invalid input or exact identity preservation). Preserve all existing records; no reset or repeat solely to replace accepted evidence.

See [case-level receipt](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-retained-v3-baseline.md#case-level-owner-reported-v3-results-2026-12-11-ist). The earlier aggregate report below is historical. In the V3 tables, `PASS (owner report)` records submitted results only, not verified completion of expected sub-assertions or native acceptance. For conditional recovery, occurrence and actual execution remain unverified. Device metadata fields stay PENDING. The V10 tables remain unchanged.

## Owner-reported V3 baseline (2026-12-10 IST)

The owner reported successful Cash and Bank V3 physical baseline testing: **PASS (owner report)**. The report did not include device models, OS or Expo Go versions, exact served SHA, UTC test time, or individual case results. The case tables below remain **NOT RUN** as evidence records until those observations are supplied; this summary does not establish each listed case, a full termination/restart, native alias behavior, or V10 acceptance. The safety diagnostic below uses a separate disposable app and never the retained Account file.

Use the same installed Expo Go sandbox and the retained `tk-money-c1i-synthetic-cash-v2.db` file on each device. Record synthetic evidence only. Do not uninstall, clear app data, reset the database, force a fault in the retained file, or treat an Expo Go result as standalone APK/IPA or production security acceptance. A FAIL in retained data, balance, recovery or ownership stops activation. The V10 section is for **after** separate approval and a gated native provider change; it is NOT RUN while V3 remains selected. C8d.2b1 requires a complete Expo Go process restart before first use of the guarded V3 build: Fast Refresh cannot retrospectively register native connections opened by older unguarded code. A later V3-to-V10 handoff requires verified V3 retirement and another full process restart; provider remount is not that boundary. Record physical file identity, aliases and native fault outcomes separately.

Before each run, correlate the exact source selected by the existing managed Expo runner with a clean checkout and fresh device bundle launch. Check `git status --short --branch`, `git rev-parse HEAD`, and the successful managed PR synchronization receipt; stop if they differ or the worktree is dirty. At the reviewed `db30b10` source, `--status` checks compatible runtime fingerprint, managed listener, Metro and tunnel health, but does not itself print the served SHA. The `preview:pull -- 31` receipt reports the selected exact commit, not a direct device-bundle SHA measurement. Record the receipt, checkout SHA, healthy runner status, fresh launch on each device and any unresolved source-provenance limitation; never infer a SHA from health alone. Follow [Expo Preview](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/docs/EXPO-PREVIEW.md) and the [baseline handoff](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-retained-v3-baseline.md). Do not start a second Metro server. Enter observed results and change each status from NOT RUN only after executing that case or receiving its existing exact evidence.

In the existing dedicated PR Preview Codespace, use these commands for the **V3 baseline** after checking that no other runner owns the session:

```sh
git status --short --branch
git branch --show-current
git rev-parse HEAD
git ls-remote origin refs/heads/feat/finance-domain-foundation
node --version
npm --version
node scripts/codespaces/start-codespace-expo.mjs --status
```

If the checkout is clean, the managed runner is stopped, and the owner intends to update to the validated PR #31 head, run `npm run preview:pull -- 31`, then repeat the SHA/status checks. Use `npm run preview:start` only when no valid managed runner is active. Record the exact successful synchronization receipt, clean matching checkout, healthy managed status and fresh private Development Servers launch in SDK-58-compatible Expo Go. Do not claim the status output itself provides a SHA or that a checkout SHA alone proves the device bundle; preserve uncertainty if correlation is incomplete. For V10 acceptance, repeat these checks **only after** an approved native provider change; do not substitute this inactive candidate for an activation command.

## Disposable Android diagnostic evidence (separate sandbox, 2026-12-10 IST)

Corrected exact-source diagnostic `3deea22b7dbc7fc93ec37b2aa54239b149c0f78c` (app ID `com.tanik.tkstoragediagnostic.s3deea22b7dbc`), [build 48608181533](https://github.com/im-tnyx/TK-Money/actions/runs/48608181533), artifact 16434397517. Owner photos show fresh `Account safety: pass`, followed by a same-process inspection, then (after Force Stop/relaunch instructions) only `Account restart: pass` with fresh-run button re-enabled. Android fixture and retained diagnostic state inspection PASS (owner evidence, fresh JS state visible). Actual OS force-stop not independently observed; model, OS and exact UTC test time pending. Do not rerun the fresh action, clear either diagnostic sandbox, or apply these results to the retained Expo Go Account file. Actual native close/response failure and interruption during a transaction, iPhone, encryption and identity/security remain pending. See [full evidence](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-10-account-diagnostic-reservation.md#c8d3a-hosted-and-physical-checkpoint-2026-12-10-ist) and [continuation tracker](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/ACCOUNT-AGENT.md).

## Dual-ABI diagnostic emulator evidence (2026-12-11 IST)

Exact universal source `81872aa17fb614dbe3a40c6805a014501afa411b`, [build 48615252064](https://github.com/im-tnyx/TK-Money/actions/runs/48615252064). Codex APK-only operator report, supplied screenshots, UIAutomator XML and redacted native logs reviewed; Pixel_10 AVD, Android API 37/release 17, x86_64. Local APK SHA-256 matched hosted value. Fresh Account safety PASS; reported force-stop removed PID 20589, relaunch PID 24619, fresh-process UI and Account restart PASS; x86_64 SQLite library loaded successfully in both PIDs. No retained product database used. This is emulator development evidence only. Same universal APK physical ARM64, actual mid-transaction interruption, iPhone and retained V3/V10 checklists remain pending. R8 SQLAction release warning and local-network permission necessity remain review items. No fixture rerun or sandbox reset. [Full receipt](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-10-account-diagnostic-dual-abi.md#c8d3b-hosted-build-and-emulator-checkpoint-2026-12-11-ist).

## Universal diagnostic physical Android owner report (2026-12-11 IST)

Owner confirms the newly installed universal diagnostic shows source prefix `81872aa`, `Account safety: pass`, fresh-process `No diagnostic run.`, then `Account restart: pass`. Both reported fixture results PASS. Associated [universal build](https://github.com/im-tnyx/TK-Money/actions/runs/48615252064); physical model/OS/API, runtime ABI, independent local checksum, full source SHA, exact UTC time and captures pending; no independent physical PID observation. Do not rerun the fresh fixture or reset either sandbox. This is distinct from the retained V3/V10 cases below and from a mid-transaction interruption test. [Detailed receipt](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-10-account-diagnostic-dual-abi.md#c8d3b-physical-android-owner-checkpoint-2026-12-11-ist).

## Disposable pre-commit interruption emulator checkpoint (2026-12-11 IST)

Exact source `2e78a3b6b6f50d1455453c128654658d69264788`, [universal build](https://github.com/im-tnyx/TK-Money/actions/runs/48627454192). Codex APK-only Pixel_10 Android 17/API 37 x86_64 report and screenshots/XML/termination record/redacted logs reviewed; APK checksum matched hosted value. Ready/uncommitted displayed, eight buttons and confirmation switch disabled. External force-stop removed PID 22982 (operator record), new PID 25329 and fresh UI, aggregate recovery PASS. Native x86_64 library loader ok in both. Exact source checks baseline balance/schema/receipt/marker/integrity and closure; per-field independent DB observation not supplied. Physical same-binary pre-commit interruption, post-commit, actual native close/response faults and iPhone remain pending. No retained product-file test implied; no fresh rerun. [Full evidence](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-native-process-interruption.md#c8d3c-hosted-build-and-emulator-checkpoint-2026-12-11-ist).

## Disposable pre-commit interruption physical Android owner report (2026-12-11 IST)

Owner reports new diagnostic installation, matching source prefix `2e78a3b`, fifth-button `Interruption arm: ready / uncommitted`, sixth-button `Interruption recovery: pass`. Screenshots reportedly retained on another mobile, not supplied. Accept owner-reported physical readiness and aggregate recovery PASS only. Actual force-stop/fresh UI/disabled-control and PID evidence, physical model/OS/API/ABI, local checksum, full source and UTC test time remain pending. No independent physical OS termination or per-field verification. Do not rerun the fresh arm or reset the sandbox. [Detailed receipt](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-native-process-interruption.md#c8d3c-physical-android-owner-checkpoint-2026-12-11-ist). Retained V3/V10 checklist rows unchanged; iOS and remaining native fault gates open.

## Disposable post-commit interruption checkpoint (2026-12-11 IST)

Exact source `d07d4eacf6f50acabaa1614a5c95cd8d6767d3a4`, [universal build](https://github.com/im-tnyx/TK-Money/actions/runs/48635102456). Owner physical report at matching source prefix: ready/committed-unacknowledged, recovery PASS, balance 12500, schema 2, synthetic-op-v1, one operation, two receipts including one operation receipt, integrity ok, both closed. Physical process/metadata/checksum evidence pending; do not repeat fresh arm. Codex emulator verified APK and installed successfully; stopped before arm because single viewport showed eight buttons and no switch. XML confirms scrollable container; exact source defines remaining two buttons and switch below. Full-scroll inventory required before consuming arm, same APK, no reinstall/reset or acceptance waiver. Emulator runtime NOT RUN. [Detailed receipt](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-postcommit-interruption.md#c8d3c-postcommit-physical-and-emulator-preflight-checkpoint-2026-12-11-ist). Retained product checklists unchanged.

## Disposable post-commit emulator continuation acceptance (2026-12-11 IST)

Exact source `d07d4eacf6f50acabaa1614a5c95cd8d6767d3a4`. Same installed verified universal APK; previous single-viewport blocker resolved by full scrolling. Codex report and supplied screenshots corroborate ten buttons and one switch, fresh state, exact ready/committed-unacknowledged, all disabled, and recovery PASS. Operator-reported external force-stop PID 5293 absent, relaunch PID 18379 and fresh state, exactly one inspect. Full app assertion output matches balance 12500, schema 2, synthetic-op-v1, one operation, two receipts including one operation receipt, integrity ok, both closed. Accept named x86_64 emulator scenario only; raw continuation PID/log/XML files referenced but not supplied, no independent field query or production retry/native reply-loss/close-failure proof. Preserve sandboxes. Physical evidence gaps and iOS remain pending. [Detailed receipt](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-postcommit-interruption.md#c8d3c-postcommit-emulator-continuation-acceptance-2026-12-11-ist). Retained V3/V10 cases unchanged.

## Stock actual native close physical Android owner report (2026-12-11 IST)

Hosted source `8f080177ce16a45a018721748e1718447c158953`, [build](https://github.com/im-tnyx/TK-Money/actions/runs/48660242476) PASS. Owner reports exact arm and recovery assertions PASS (SQLITE_BUSY(5), terminal guard, balance 10000, schema 1, one seed receipt, integrity ok, witness verified, both recovery connections closed). Physical provenance/termination pending, no duplicate emulator or repeat arm. [Detailed receipt](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-native-close-failure-review.md#stock-close-physical-android-owner-receipt-2026-12-11-ist). V3/V10 rows unchanged; remaining native gates open.

## Android physical checklist

- Exact served SHA: **PENDING**
- Platform and model: **Android / PENDING**
- OS version: **PENDING**
- Expo Go version: **50.0.5 client / SDK 58 (owner report; unverified)**
- Tester and UTC time: **PENDING**

### Before activation: V3 baseline

| Test case | Expected result | Actual result | PASS / FAIL / NOT RUN |
| --- | --- | --- | --- |
| A-V3-01 Existing Cash accounts | Original IDs, names, balances and history visible | Owner reports PASS for Existing Cash accounts and balances; detailed evidence pending | PASS (owner report) |
| A-V3-02 New Cash Save | Valid positive or zero opening saves once; invalid input is rejected | Owner reports PASS for New Cash Save; detailed evidence pending | PASS (owner report) |
| A-V3-03 Cash rename | Name changes; ID, balance and history remain exact | Owner reports PASS for Cash Rename; detailed evidence pending | PASS (owner report) |
| A-V3-04 Cash archive | Exact-zero account archives; nonzero account cannot archive | Owner reports PASS for Zero Balance Archive / Nonzero rejection; detailed evidence pending | PASS (owner report) |
| A-V3-05 Bank positive opening | +123.45 INR (or recorded equivalent) saves exactly once | Owner reports PASS for Bank Positive +123.45 INR; detailed evidence pending | PASS (owner report) |
| A-V3-06 Bank negative opening | -50.00 INR (or recorded equivalent) retains signed amount | Owner reports PASS for Bank Negative -50 INR; detailed evidence pending | PASS (owner report) |
| A-V3-07 Bank zero opening | Blank or explicit zero creates account without an opening entry | Owner reports PASS for Bank Zero Balance; detailed evidence pending | PASS (owner report) |
| A-V3-08 Linked Bank modes | Applied Debit Card/UPI order retained; unapplied draft excluded | Owner reports PASS for Debit Card / UPI Payment Modes; detailed evidence pending | PASS (owner report) |
| A-V3-09 Duplicate Save taps | One account, one receipt and at most one opening entry | Owner reports PASS for Duplicate Save Prevention; detailed evidence pending | PASS (owner report) |
| A-V3-10 Full termination/restart | Same sandbox reopens with all old/new records and balances reconciled | Owner reports PASS for Full Restart & Persistence; detailed evidence pending | PASS (owner report) |
| A-V3-11 Recovery if encountered | Only displayed phase action accepted; no automatic replay or repeat Save | Owner reports PASS; occurrence/phase/action not supplied | PASS (owner report; execution unverified) |

### After approved activation: V10 acceptance

| Test case | Expected result | Actual result | PASS / FAIL / NOT RUN |
| --- | --- | --- | --- |
| A-V10-01 Same-file upgrade | Reserved file advances by adjacent checkpoints; no reset or second owner | Pending | NOT RUN |
| A-V10-02 Retained Cash and Bank | Original IDs, ledger, receipt evidence, modes, currencies and balances exact | Pending | NOT RUN |
| A-V10-03 Cash Save | Valid positive/zero cases save once; invalid/currency mismatch rejected | Pending | NOT RUN |
| A-V10-04 Bank Save | Positive, negative and zero openings exact; applied modes retained | Pending | NOT RUN |
| A-V10-05 Wallet Save | Positive/zero opening and Detail exact; invalid form rejected | Pending | NOT RUN |
| A-V10-06 Credit Card Save | Signed/zero liability and limit rules exact; in-card Billing Cycle, Outstanding, Total Limit and Utilisation correct | Pending | NOT RUN |
| A-V10-07 Loan Save | Existing affirmative confirmation required; original terms, balance and monthly cards exact | Pending | NOT RUN |
| A-V10-08 Investment Save | Existing affirmative confirmation required; recorded position and monthly cards exact | Pending | NOT RUN |
| A-V10-09 Account Detail | Cash/Bank/Wallet calendar months and daily cards; Card cycle/daily; Loan/Investment monthly without period selector | Pending | NOT RUN |
| A-V10-10 Currency totals | Separate per-currency totals; no inferred conversion or opening monthly flow | Pending | NOT RUN |
| A-V10-11 Duplicate/stale actions | Duplicate Save, stale editor/Detail, Back and refresh cannot duplicate or misapply writes | Pending | NOT RUN |
| A-V10-12 Full termination/restart offline | All six groups, original evidence and exact balances persist without network | Pending | NOT RUN |
| A-V10-13 Themes and interaction | Light, Dark, Liquid; keyboard, BottomSheet, scroll, Back and navigation retain existing behavior | Pending | NOT RUN |
| A-V10-14 Manage Accounts | Supported Cash rename/archive and Bank lifecycle only; no unapproved group lifecycle | Pending | NOT RUN |
| A-V10-15 Recovery if encountered | Prepared/committed create and Bank lanes use exact phase action; old-version recovery requires explicit Continue Upgrade | Pending | NOT RUN |

## iPhone physical checklist

- Exact served SHA: **PENDING**
- Platform and model: **iPhone / PENDING**
- iOS version: **PENDING**
- Expo Go version: **58.0.8 client / SDK 58.0.0 (owner report; unverified)**
- Tester and UTC time: **PENDING**

### Before activation: V3 baseline

| Test case | Expected result | Actual result | PASS / FAIL / NOT RUN |
| --- | --- | --- | --- |
| I-V3-01 Existing Cash accounts | Original IDs, names, balances and history visible | Owner reports PASS for Existing Cash accounts and balances; detailed evidence pending | PASS (owner report) |
| I-V3-02 New Cash Save | Valid positive or zero opening saves once; invalid input is rejected | Owner reports PASS for New Cash Save; detailed evidence pending | PASS (owner report) |
| I-V3-03 Cash rename | Name changes; ID, balance and history remain exact | Owner reports PASS for Cash Rename; detailed evidence pending | PASS (owner report) |
| I-V3-04 Cash archive | Exact-zero account archives; nonzero account cannot archive | Owner reports PASS for Zero Balance Archive / Nonzero rejection; detailed evidence pending | PASS (owner report) |
| I-V3-05 Bank positive opening | +123.45 INR (or recorded equivalent) saves exactly once | Owner reports PASS for Bank Positive +123.45 INR; detailed evidence pending | PASS (owner report) |
| I-V3-06 Bank negative opening | -50.00 INR (or recorded equivalent) retains signed amount | Owner reports PASS for Bank Negative -50 INR; detailed evidence pending | PASS (owner report) |
| I-V3-07 Bank zero opening | Blank or explicit zero creates account without an opening entry | Owner reports PASS for Bank Zero Balance; detailed evidence pending | PASS (owner report) |
| I-V3-08 Linked Bank modes | Applied Debit Card/UPI order retained; unapplied draft excluded | Owner reports PASS for Debit Card / UPI Payment Modes; detailed evidence pending | PASS (owner report) |
| I-V3-09 Duplicate Save taps | One account, one receipt and at most one opening entry | Owner reports PASS for Duplicate Save Prevention; detailed evidence pending | PASS (owner report) |
| I-V3-10 Full termination/restart | Same sandbox reopens with all old/new records and balances reconciled | Owner reports PASS for Full Restart & Persistence; detailed evidence pending | PASS (owner report) |
| I-V3-11 Recovery if encountered | Only displayed phase action accepted; no automatic replay or repeat Save | Owner reports PASS; occurrence/phase/action not supplied | PASS (owner report; execution unverified) |

### After approved activation: V10 acceptance

| Test case | Expected result | Actual result | PASS / FAIL / NOT RUN |
| --- | --- | --- | --- |
| I-V10-01 Same-file upgrade | Reserved file advances by adjacent checkpoints; no reset or second owner | Pending | NOT RUN |
| I-V10-02 Retained Cash and Bank | Original IDs, ledger, receipt evidence, modes, currencies and balances exact | Pending | NOT RUN |
| I-V10-03 Cash Save | Valid positive/zero cases save once; invalid/currency mismatch rejected | Pending | NOT RUN |
| I-V10-04 Bank Save | Positive, negative and zero openings exact; applied modes retained | Pending | NOT RUN |
| I-V10-05 Wallet Save | Positive/zero opening and Detail exact; invalid form rejected | Pending | NOT RUN |
| I-V10-06 Credit Card Save | Signed/zero liability and limit rules exact; in-card Billing Cycle, Outstanding, Total Limit and Utilisation correct | Pending | NOT RUN |
| I-V10-07 Loan Save | Existing affirmative confirmation required; original terms, balance and monthly cards exact | Pending | NOT RUN |
| I-V10-08 Investment Save | Existing affirmative confirmation required; recorded position and monthly cards exact | Pending | NOT RUN |
| I-V10-09 Account Detail | Cash/Bank/Wallet calendar months and daily cards; Card cycle/daily; Loan/Investment monthly without period selector | Pending | NOT RUN |
| I-V10-10 Currency totals | Separate per-currency totals; no inferred conversion or opening monthly flow | Pending | NOT RUN |
| I-V10-11 Duplicate/stale actions | Duplicate Save, stale editor/Detail, Back and refresh cannot duplicate or misapply writes | Pending | NOT RUN |
| I-V10-12 Full termination/restart offline | All six groups, original evidence and exact balances persist without network | Pending | NOT RUN |
| I-V10-13 Themes and interaction | Light, Dark, Liquid; keyboard, BottomSheet, scroll, Back and navigation retain existing behavior | Pending | NOT RUN |
| I-V10-14 Manage Accounts | Supported Cash rename/archive and Bank lifecycle only; no unapproved group lifecycle | Pending | NOT RUN |
| I-V10-15 Recovery if encountered | Prepared/committed create and Bank lanes use exact phase action; old-version recovery requires explicit Continue Upgrade | Pending | NOT RUN |
