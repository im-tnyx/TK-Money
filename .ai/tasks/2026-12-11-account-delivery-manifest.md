# Account delivery baseline and exact file ownership manifest

Date: 2026-12-11 IST. Step 08g + Phase 2.2. Status: source baseline frozen and file ownership inventory complete; delivery branch creation, independent review, per-branch dependency/build closure, protected workflow disposition and merges pending. Coordinating owner: repository owner. Planning implementation owner: ChatGPT. [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31); [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) remains open. [Activation brief](2026-12-11-v10-development-activation.md) records preceding work.

## 1. Immutable extraction baseline

- Source: `20428930fd8c8161a150db8ca1838a23587fa453` on `feat/finance-domain-foundation` (293 commits at freeze), [commit](https://github.com/im-tnyx/TK-Money/commit/20428930fd8c8161a150db8ca1838a23587fa453). Source tree `c1915037047b1d0f004a7dc6043419dc47d2d621`.
- Observed delivery base: `6c855788e280bc59ebf131509cd1788fc3393d8c` on `main`, tree `9f55ae53da19f1d4bd734418cc7f49f27a874ce9`. Re-read live main before creating each branch; do not use an outdated main or chain delivery branches from the integration HEAD.
- Both complete recursive Git trees compared by path, blob SHA and mode; 370 additions, 88 modifications, 3 deletions = 461 distinct paths. Exact agreement with paginated PR file list. Manifest covers these original paths only, not the documentation-only freeze commit that records it. All row assignments below are mutually exclusive; zero unassigned/duplicate paths. Preserve the source commit and draft PR as recovery/reference, never reset or delete the branch.
- [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48776244383/job/149952741460) completed 2026-12-11T11:48:49Z: locked npm install, Expo version compatibility, TypeScript, theme 287/287, finance 287/287, data 902/902, preview 570/570, Android/iOS JS export PASS; 2046/2046, no failures, cancelled or skipped test bodies. Corrected Loan assertion and both Step 08b-08c regressions PASS. This is evidence for the frozen whole, not any extracted intermediate tree.
- [Trusted guard runner](https://github.com/im-tnyx/TK-Money/actions/runs/48776241298/job/149952731517): 501 attribution / 18 integrity fixture tests PASS; required Commit attribution guard PASS, required Attribution guard integrity FAIL on the three existing protected workflow paths. Six moderate npm vulnerabilities remain; advisory identities not verified. APK candidate and main publication skipped. Project #3 PENDING_SYNC, independent reviewer unavailable; no local working tree or intermediate builds available.
- Owner reports satisfactory testing so far; prior six-group Save/keyboard/calculator OK/error receipts stand. Owner directs ordinary remaining refinement and acceptance to individual delivery branches, including Manual Refresh. Step 08f consolidated remaining device walkthrough is rescheduled, not a blanket physical PASS; exact Detail/Manage/persistence/metadata/Liquid evidence remains outstanding. Freeze development scope, not product/production approval.

## 2. Delivery ownership and sequence

| ID | Proposed branch | Original paths | A/M/D | Scope |
| --- | --- | ---: | --- | --- |
| 01 | `feat/finance-domain-core` | 90 | 88/2/0 | Finance domain and policy |
| 02 | `refactor/shared-design-system` | 49 | 18/31/0 | Shared design system and persistent tab shell |
| 03 | `feat/account-storage-runtime` | 180 | 162/18/0 | SQLite V1-V10, application contracts, pure adapters and read models |
| 04 | `feat/account-v10-integration` | 101 | 62/36/3 | Development-only Account UI and native route integration |
| 05 | `ci/finance-validation` | 2 | 1/1/0 | Protected CI validation change (blocked) |
| D1 | `feat/payment-reminders` | 19 | 19/0/0 | Deferred Payment Reminders |
| D2 | `chore/native-account-diagnostics` | 20 | 20/0/0 | Deferred native diagnostic tooling |

01 -> 02 -> 03 -> 04, each from the latest verified main after the previous authorized squash merge. 05 is a separate guarded lane after its test scripts and suites exist (may be evaluated once 03 is merged; not a dependency that permits bypass). No protected path is included in 01-04. D1/D2 are deferred; neither is required to be delivered just to freeze the synthetic Account baseline. Four product squash commits planned, plus one CI commit only if separately authorized and permitted by the existing protection process. Branch names and partition are a planning decision; this document authorizes no ref creation, PR opening, production activation, protected edits or merge. Do not assume five merges are already achievable.

### 01 — Finance domain core

All non-reminder domain rules, exact amount parser/calculator, currency handling, ledger, account commands/codecs, six-group rules and their domain fixtures/policies. No native dependency or active UI. Run `npx --no-install tsx --test tests/domain/*.test.ts` against the actually extracted domain suite, plus current main checks. Existing main mobile workflow does not run domain/data suites; explicit exact-head evidence is required even when existing workflow is green. No live transaction/transfer module is authorized just because pure ledger rules exist.

### 02 — Shared design system

Theme semantic/component tokens, MaterialSymbol, buttons/inputs, bottom sheets, shared keypad, sticky summary primitives, keyboard lifecycle and persistent tab toolbar provider plus its tabs layout. Depends on 01 calculator (amount-keypad-session imports domain/money/calculator). Do not activate Account storage or native entry routes. Validate existing main screens as well as affected components under Light/Dark/System, Solid/Liquid, accessibility and relevant device keyboard states. Keep current feature screens compatible. Shared component tests that assert new Account consumers (shared-button, shared-card, shared-bottom-sheet, shared-input-field, shared-selection-row, shared-toggle, editor-keyboard-integration, navigation-visual-regression, currency-exchange-icon, top-bar-action and mixed amount-keypad integration) have their final frozen versions assigned to 04, not copied blindly into 02. Existing main tests remain active; if shared API/style changes require a transitional test/consumer edit, coordinator must record the exact path/hunk, preserve equivalent assertions for the actually present consumers, and re-run checks. No skipping or deleting tests to force an intermediate green. If this cannot be made compatible within bounded changes, revise grouping/sequence with owner before branch creation or merge.

### 03 — Account storage runtime and pure adapter contracts

One ordered migration/journal chain, V1 SQLite -> V2 Cash journal -> V3 shared Cash/Bank -> V4 Bank lifecycle -> V5 lifecycle journal -> V6 Credit Card -> V7 outstanding Card -> V8 Wallet -> V9 Loan -> V10 Investment. Shared-v6-account-journal, shared-storage-evidence and account-upgrade span groups; runtime V10 -> V9 -> V8 -> V7 -> V6 -> shared runtime. Keep their dependencies, all six repositories, data tests, historical retained-file fixtures and nine host-test fixture modules together. Host fixture modules under tests/native are not an APK or physical-device receipt; keep their deterministic safety/recovery tests rather than discarding them with deferred tooling.

Pure account setup/draft rules, read models, application forms, navigation ticket contracts and integrated bindings belong here because shared-v7-account-runtime imports account-overview/account-detail-model, shared runtimes consume account-setup-session and drafts, and isolated-account-upgrade-orchestrator.test.ts exercises integrated adapters/bindings. Keep UI hooks/screens and the active AccountsProvider/root provider selection out of 03. The native-v10-account-candidate may exist inertly, but nothing registers or initializes it from main app routes in 03. Validate legacy screens against the pure-rule changes and retained test suites; no real-file open or migration execution.

Package ownership is centralized here for `package.json` and `package-lock.json`: frozen source contains `expo-sqlite ~58.0.18`, `expo-notifications ~58.1.11`, and test:domain/test:data scripts. Reconstruct only the SQLite + applicable script change against the actual base with the declared toolchain and preserve existing resolutions where possible. Do not copy the full frozen lockfile if that imports the deferred notification dependency. D1 later owns only the separately approved notification delta under coordinator-controlled shared-file review; it has no second claim on the original full files. Verify locked install, Expo compatibility, no unintended dependency churn, and advisory assessment without forced upgrades.

### 04 — Account integration and branch-specific refinement

All remaining Account screen/controller/route changes, More navigation, native provider registration, three obsolete UI-hook deletions, presentation-only rules and cross-layer preview tests. This is the first intended delivery stage selecting the fresh-file V10 owner on Android/iOS in development only. Keep `__DEV__` and platform gates, explicit Initialize, exclusive fixed `tk-money-development-accounts-v10.db`, no V3 fallback or retained-data mutation. Preserve read-only Manage for Card/Wallet/Loan/Investment; only approved Cash/Bank lifecycle writes. A main Expo Go Projects card publication is not production admission. Main workflow auto-publishes on an actual main push; merge requires separate approval acknowledging that side effect.

Owner-directed Manual Refresh refinement belongs here: trace normal Save/Edit/Archive and Detail/Manage return transitions through use-integrated-account-overview, integrated-account-overview-presentation, the adapter/runtime snapshot and native entry routing. Require automatically visible verified committed results without manual pull-to-refresh, no duplicate writes/refresh, stale focus/snapshot rejection and serialized reads; recovery Retry stays explicit. Do not implement a blanket focus refresh or timer. If an earlier 03-owned pure adapter needs a bounded follow-up, record the exact related patch against the already merged implementation with coordinator review; never replace an earlier branch's refinements from the frozen source. Verify physical Detail/Manage/restart persistence, exact app/device metadata and remaining Liquid/keyboard appearance here or in their actual owning earlier branch. Prior successful Save tests need not be duplicated unless a relevant change invalidates their evidence.

### 05 — CI validation protected lane

Only the changed mobile workflow and its historical QA brief. Main mobile workflow currently runs theme + preview + typecheck + export, while frozen workflow adds finance/data tests. Do not copy this workflow into 01-04 or assume new tests are automatically run by main CI. Each product branch must provide explicit full applicable script evidence through an existing approved execution environment, plus required guards. The integrity failure is not waived; any later workflow edit/PR requires separate action-specific approval and a compliant disposition under the existing policy. No bypass, ruleset weakening or replacement workflow trick is authorized. If the protected change cannot be lawfully delivered, keep main workflow unchanged, keep 05 blocked, and use approved existing validation capability. Independent review and vulnerability assessment still required.

### D1 — Payment Reminders

Separate domain, application, data/schema, platform and test modules. No UI activation, automatic scheduling, permission changes or notification dependency in core Account delivery. Later branch must explicitly decide timing, OS permission and reconciliation policy. Frozen package files are mixed and owned by 03; notification dependency is deferred by content, not by copying the shared files.

### D2 — Native diagnostics

Seven generated-project/native diagnostic scripts, two protected workflows, three diagnostic preview checks, and their historical task briefs. Native diagnostic build/re-run and any APK are separately authorized tasks; preserve prior stock-close evidence, failed NRL Kotlin run 48719179415 (no artifact), retained-migration/production gates and physical evidence gaps. Keeping host-side safety fixtures in 03 does not activate or validate actual native instrumentation. Do not add the deferred workflow paths to ordinary feature PRs.

## 3. Extraction, validation and handoff contract (Phase 2.3 prerequisite)

1. Re-read source and live main, check ancestry and any concurrent changes, review ownership and branch availability, and record scope/owner in a focused brief before creating a branch. Use a fresh isolated worktree or equivalent approved environment. Extract A/M files from the pinned source and apply D entries only in their owner stage. Never restore the entire source tree or cherry-pick the 293-commit integration history. For M paths use a three-way scoped diff against the frozen original base and live delivery base so unrelated main changes and earlier refinements survive. Do not copy mixed package files or active tracker text verbatim.
2. Before remote branch publication or merge: inspect import/type/module dependencies (including unchanged main callers and dynamic references), source-test fixtures, existing scripts, relative documentation links, test discoverability and build graph; run `git diff --check`, `npm ci`, `npx --no-install expo install --check`, `npm run typecheck`, every applicable theme/domain/data/preview suite (use declared tsx commands until npm scripts exist), and both Expo exports. Preserve all baseline assertions relevant to the stage; do not skip existing tests. Record exact test totals for that stage rather than expecting 2046 on every partial tree. Do not merge a broken intermediate stage; if closure requires more paths, document/reconcile with the owner before changing the manifest or creating a different branch. Full dependency closure, local execution and independent review were NOT performed in Phase 2.2.
3. Historical `.ai/tasks` and architecture documents in the lists are assigned to a scope, not automatic claims of delivery. Many contain historical states or cross-scope links (Finance links to future persistence; Account Native Integration links to removed legacy hooks; Storage Recovery links to deferred scripts). Reconcile current-status headers, links and approved/implemented/pending distinctions during the assigned branch review; use immutable source links for evidence not yet delivered and keep original history on the frozen integration branch. Do not copy `.ai/current.md` as an active pointer over unrelated live main work; reconcile with coordinator at each handoff. New planning document and checkpoint-only edits are retained as integration planning evidence, not additional product paths.
4. Compare candidate against its owner rows and explicitly approved compatibility hunks. Every final delivered path has one original ownership assignment; compatibility changes to earlier-owned or later-owned mixed files are recorded exceptions, not duplicate wholesale extraction. Maintain a manifest disposition for every row (delivered at actual SHA, adapted, deferred, or blocked). A subsequent branch cannot overwrite a prior accepted refinement.
5. Run exact-head GitHub checks, review and device acceptance applicable to that slice, including required Attribution and Integrity checks and security findings. Separate owner approval for each merge; squash only after all applicable gates. Verify main resulting SHA/checks and Expo Go publication status as applicable; follow post-merge sync and keep Issue #9 open until actual canonical acceptance. No final PR #31 bulk merge and no branch deletion until separate owner disposition.
6. After core deliveries, compare final main against the frozen source by ownership, with reviewed refinements, mixed-file exceptions and deferred paths explicitly accounted for. Do not assume full-source CI evidence proves a candidate, physical receipt, native compile, production storage, or merge readiness. Project #3 remains PENDING_SYNC while connector cannot read the canonical item; intended overall Blocked on required guard/production gates, development delivery plan reviewable, no Project write.

## 4. Exact path inventory

Each fenced TSV block is one owner's original path set. Columns: operation, repository-relative path, original main blob SHA, frozen source blob SHA. A missing side is `-`. These are extraction fingerprints, not a mandate to overwrite live main. The 3 D rows are legacy UI hook deletions, all in 04. Inventory equality was checked against both complete Git trees and PR filename pagination. No modes changed independently of content. The 461-path coverage is verified; the grouping is a proposed ownership plan pending intermediate build validation.

### 01 — Finance domain and policy (90 paths)

```tsv
op	path	base_blob	frozen_blob
M	.ai/core/finance.md	a3357b7b20a4e3bf489f9054f57621625cf3937c	99138adf45abe26f0005a0cd00f878ee22b26c90
A	.ai/tasks/2026-12-07-finance-domain-foundation.md	-	ef3cff5296d5ec2da293aeb61887999b05cee57e
A	.ai/tasks/2026-12-09-credit-card-domain.md	-	b79c92df6359be103aac0d98cc34bf44e231391a
A	.ai/tasks/2026-12-09-investment-domain.md	-	4d4e2ff5a51a8ea334e7f16a6eb4dd1719bea550
A	.ai/tasks/2026-12-09-loan-domain.md	-	b3476b555ab939a5bd8a8b1deff31fbf4869ccde
A	.ai/tasks/2026-12-09-wallet-domain.md	-	7f6a8f78c68bf721ab2cb9dce7904fb90016b810
A	docs/architecture/ACCOUNT-AMOUNT-POLICY.md	-	50b12ba5d332f91ef2c7792d8c4a21fbcbc3f79b
A	docs/architecture/CREDIT-CARD-DOMAIN.md	-	a48bf93d2ce5ecf419701192a85bb115caaa507c
M	docs/architecture/CURRENCY-PREFERENCES.md	bebe6c7ab806b870413a2c1d061a1f664e83b915	01f54f2131b97d725b940f91a17c2dccac63a3cf
A	docs/architecture/FINANCE-DOMAIN.md	-	7f907487bbc0416e7f9339f5071ef09dd19f6854
A	docs/architecture/INVESTMENT-DOMAIN.md	-	20285a23b09c59e5115cd66fea129cf1e564c93b
A	docs/architecture/LOAN-ADVANCED-ROADMAP.md	-	e79138beac015c86caec0358ce842d2dd600a18a
A	docs/architecture/LOAN-DOMAIN.md	-	14677bc7349736ef776b5692ff51f08f46c6fc96
A	docs/architecture/WALLET-DOMAIN.md	-	643f3f70b741e826ac09f7dcd6bffab29dc4f07e
A	src/domain/accounts/account-lifecycle.ts	-	08a9ae279f4971e80c3fe4b8b09b2859095c6f66
A	src/domain/accounts/account-type.ts	-	46161ba75ab0876af6f14d9b376bea27a943a73a
A	src/domain/accounts/account-validation.ts	-	411183a3feac9475e059b093082edc5b71f80043
A	src/domain/accounts/account.ts	-	94d049aca82360c81afb00bc24f0544d975dfd72
A	src/domain/accounts/bank/create-codec.ts	-	ed1642ca5e97de0b34861aa90029d917deeef8af
A	src/domain/accounts/bank/create-command.ts	-	95233196946b3cd2d5827cbf02fa7289a717400a
A	src/domain/accounts/bank/lifecycle-codec.ts	-	b6d7f5820ce68e2b6a00a31b9068aea00d78aa3c
A	src/domain/accounts/bank/lifecycle-command.ts	-	b5daa430231d0b303451892382258d4869bb074f
A	src/domain/accounts/bank/payment-modes.ts	-	1ac2980a838df8f92418014e796ded1931aa119e
A	src/domain/accounts/cash/create-command.ts	-	b4fabc205417bfb5d2487ebb3f4b7e35d1c014e3
A	src/domain/accounts/cash/lifecycle-command.ts	-	b283d914a77658cbd3c61871ec8f9d707d95ac6c
A	src/domain/accounts/credit-card/billing-cycle.ts	-	4381b71ee203fe82266348a94ccd69e518a752ea
A	src/domain/accounts/credit-card/create-codec.ts	-	2125209ad458f2f749cf02dc9516afc15b2d3454
A	src/domain/accounts/credit-card/create-command.ts	-	303fb773785d05c2d8ec1f3d67040c33e97ce74b
A	src/domain/accounts/credit-card/limit-usage.ts	-	d57ed25cf520b3f41df6d2cc120c37b56cb26926
A	src/domain/accounts/credit-card/outstanding-create-codec.ts	-	d004b1e1f067f30ebcce185ff9e792bbce1988b8
A	src/domain/accounts/investment/basic-opening.ts	-	b85cf401f560065970e4a454036f2b696c58dfe8
A	src/domain/accounts/investment/create-codec.ts	-	e663305e5837e16e54f413c1750c16a5424946a2
A	src/domain/accounts/investment/entered-terms.ts	-	0704d8c04c37a2954d2457a9fd3620f356b27227
A	src/domain/accounts/investment/read-terms.ts	-	229769aa72e521478ed91bdbed68bb74752cb99f
A	src/domain/accounts/investment/tenure.ts	-	8649a3e2094c56b990e7259fee1e990c5710488d
A	src/domain/accounts/loan/basic-amortization.ts	-	ee527304680ceb24a23d8bb309b8985b248a0db2
A	src/domain/accounts/loan/basic-loan-statement.ts	-	63167fc103089a0cef3ce1761d83dc85a9bfa462
A	src/domain/accounts/loan/basic-opening.ts	-	c351110494e3c60503abc81780422e55d76bbb32
A	src/domain/accounts/loan/create-codec.ts	-	f387202232e2ee5b728b421e2765de6edbbdaa09
A	src/domain/accounts/loan/entered-terms.ts	-	a727006461182bbafcf6a7fed209a07f885e2c42
A	src/domain/accounts/loan/read-terms.ts	-	974dac043a5a606450e7cdf85c1f452d6e479f7c
A	src/domain/accounts/wallet/create-codec.ts	-	408c50e458348aa510a4646a11dcc7dbb0d75baa
A	src/domain/ledger/balance.ts	-	7b6665da4bca5aeab44cc07a04c37a952bc4d139
A	src/domain/ledger/card-opening-history.ts	-	d0fe727b0345860c75c075b55e9e973e6c743e67
A	src/domain/ledger/entry.ts	-	367b2527763b7cae8781116006eebeb1e692247a
A	src/domain/ledger/event-type.ts	-	152242b558da8ffbc888980956062c234c015bab
A	src/domain/ledger/event.ts	-	5ffc7754a63aa27a76bd96af6e67352c5af2b134
A	src/domain/ledger/financial-date.ts	-	a76f15f6caf72a612eca3102638f8ac7ef8eb313
A	src/domain/ledger/history.ts	-	599e387bf5d9beae7039314ee8d9ec20b5f27d4d
A	src/domain/ledger/ledger-validation.ts	-	b0712d0f360f49f2ccec1a5d41cc75be4095bd66
A	src/domain/ledger/opening.ts	-	1907b3460e1f0128ec17c1c9d5c3b2942028e8f3
A	src/domain/ledger/operation-key.ts	-	6754aaf66064dd7497840799fbe674da3ea71103
A	src/domain/ledger/record-validation.ts	-	dfbb6a36425ea8e460c301be24555f54bcaec056
A	src/domain/ledger/reversal.ts	-	e2d1be95252d74ea0f90e4685bb09463c0b1828c
A	src/domain/ledger/transfer.ts	-	aca4205bfff1f6ef112a32e03704e8c57d950b08
A	src/domain/money/amount-policy.ts	-	b5a9a71276176571d1506f905fae2bd2ef186a75
A	src/domain/money/arithmetic.ts	-	03767d6737dd643cb5ecbfddc947ed7fe1e46613
A	src/domain/money/calculator.ts	-	42537bc23da7fc9f89da265b41063448a9498cef
A	src/domain/money/currency.ts	-	32b4981429367848872b83b1f6e7fec06ed32865
A	src/domain/money/money.ts	-	873f40d934941d3129e880aaf6ba4bdbd5768137
A	src/domain/money/parser.ts	-	adc6d66f42103db9820b92ec234aa77837bbdccf
A	tests/domain/account.test.ts	-	9be44ce2395ae9a9363ff5025d74be961392eeab
A	tests/domain/amount-calculator.test.ts	-	5987a070ae8b70314b0c866bd84c0c132505541a
A	tests/domain/balance.test.ts	-	2cfd576eea94bc2635c19f1b2c1af2e1ff38c26f
A	tests/domain/bank-create-codec.test.ts	-	f5cc181ba544930ed33272b6bc7e21a1263a2e55
A	tests/domain/bank-create.test.ts	-	b3198f0eb3e0c3cde9a55a818d769eb612df2b30
A	tests/domain/bank-lifecycle-codec.test.ts	-	feed151e35b4f9b310d0235ebc2d4b443ac618b4
A	tests/domain/bank-lifecycle.test.ts	-	b765c259cd84962c6e6771579e356ee4f6752d14
A	tests/domain/basic-investment-create-codec.test.ts	-	ed6822f4eb34389f63ff05a5de434c065457c244
A	tests/domain/basic-investment-opening.test.ts	-	6ea6427065343718b20769d23231f1f2b96f8a38
A	tests/domain/basic-loan-amortization.test.ts	-	a261f697166469d79fa20bba926524c7e7f8c38c
A	tests/domain/basic-loan-create-codec.test.ts	-	ca2e72dba72c6c91ef7bf6972e7610964406023c
A	tests/domain/basic-loan-opening.test.ts	-	ef03e77291f86c55a04620538bab2583d5b30116
A	tests/domain/basic-loan-statement.test.ts	-	0022aab610275d58a3871c4cf181634860e0007c
A	tests/domain/card-opening-history.test.ts	-	f3d668acc943de21f61058563eb9c7409ca60319
A	tests/domain/credit-card-billing-cycle.test.ts	-	3479339335f9df0d6f4fbe45af717b1ec312e9a5
A	tests/domain/credit-card-create-codec.test.ts	-	51d84a1abd28dfa74f816a16bd1655668b9575cf
A	tests/domain/credit-card-create.test.ts	-	e207658725b313fe7f045957b6d337a8f1cc1a1c
A	tests/domain/credit-card-limit-usage.test.ts	-	bb2bf2fbc3a6c6a26b799fdfb8a95ff5e65b3974
A	tests/domain/credit-card-outstanding-codec.test.ts	-	93dedcda2bf25b647fe8c41a763bda467af0e64f
A	tests/domain/integration.test.ts	-	b0dc06cf85079bdb489fe91973580f9ea8c6c793
A	tests/domain/investment-entered-terms.test.ts	-	ec31444733a69dc0ec73dc489e25c8461ca84ddd
A	tests/domain/investment-opening-history.test.ts	-	20a020c62dae1475172674b0b0542f16ba8a4b69
A	tests/domain/ledger.test.ts	-	9a7f05911c14f34783a6aa5c166d71f567eaf1f8
A	tests/domain/loan-entered-terms.test.ts	-	bbc8d8b81e4be16e2e901b5a24d5dbba01053bae
A	tests/domain/money.test.ts	-	66fd5466f9c98a134c9bccf95d804bf2f6f8f68d
A	tests/domain/opening.test.ts	-	f4a7ebca75b5ba51d474e431f7d65c373f058e9c
A	tests/domain/reversal.test.ts	-	b244764aae60845e1bdcd7cfb467feb6989cb90b
A	tests/domain/transfer.test.ts	-	01e948cdcc69a81068bccd8430f80eb424648c42
A	tests/domain/wallet-create-codec.test.ts	-	1d26ded08917e7614b294c7d83ac5abe488ef18a
```

### 02 — Shared design system and persistent tab shell (49 paths)

```tsv
op	path	base_blob	frozen_blob
A	.ai/tasks/2026-12-09-icon-weight-policy.md	-	84bd9de5442fe5d3dcb8c09cf95e465e8abf3b6b
A	.ai/tasks/2026-12-10-persistent-tab-shell.md	-	b0b33c822a36c3961a4f73a48e5cce4ce07a9c97
M	src/app/(tabs)/_layout.tsx	53b5937e4cbaae4816c90ac791aa148d0c019c24	09152c18657beb9e527a60d90ff2f5a8547e68cb
M	src/shared/assets/material-symbols/README.md	a42e6249aa1861737768aa8e7f1836410455faa6	ea97e321d7cffd0391978be71a19460f8b05ec7d
M	src/shared/theme/README.md	f8071156d10e6bd9f8f247420d802e145306e9d2	fa75a92a179fa0ba56fc19b3ff18f5ca5c0fcd73
M	src/shared/theme/surface-material.ts	4f6e4a9ce138b516878be6aa9cc704fbe789f7b6	61a685e6e83b1cfff59fbe9a63412cdcb70a8956
M	src/shared/theme/tokens.ts	43795ddbbc04ccd6859da0cb20d85d1188f2e64d	1163bab991a08eb254064aa1a1fab90962917637
M	src/shared/theme/tokens/components/account-form.ts	578e6bf2e1395171e322247bd64776ee347b5ab5	d88d526118fae43f83d7d14105b65a040ebf6b61
A	src/shared/theme/tokens/components/account-list.ts	-	bd3b104999850147fa3dc12a589b64bce49700e3
A	src/shared/theme/tokens/components/amount-keypad.ts	-	de48f69d85463cf8569e0a2e896890a6cf4b41f1
M	src/shared/theme/tokens/components/navigation.ts	48b956da6c368f0ca25942b3a256220d9cc51c9e	314e5915ac4c593b5fdd3129ee89e7169c016622
A	src/shared/theme/tokens/components/transaction-history.ts	-	84a85daf7b60375be9366e324e5ecaa8872e1717
M	src/shared/theme/tokens/foundation/palette.ts	1198e8b249e3697934505d5037c6e72e8ea6873a	ed13dcf03ebd3b37ca73be741952e414007148a1
M	src/shared/theme/tokens/semantic/colors.ts	198982d118ea32dd459c0378047636a4dd56e423	d326426b684f6911861b4aeb250dd0400204615d
M	src/shared/theme/tokens/typography/roles.ts	218ca605a9b5da1458aefda7bd66549722d84ade	02f4864f44b14e7b12fc3acd8c810c4ede5537fa
A	src/shared/ui/amount-keypad-session.ts	-	bc51b3f9d7b6940486aac7c909d7bc134781d285
A	src/shared/ui/amount-keypad.tsx	-	3901734f6b16b6ab69788a003f5b1fcd37106dd5
M	src/shared/ui/bottom-navigation.tsx	782753a4bd317f6d687dcd3555c3bcda6c8963b6	84900577fe09d6963cd583ea6d282389ca56f919
M	src/shared/ui/bottom-sheet.tsx	8f85c02945d974f716f24ccee290154e98daef76	beb0389effbf9a4a1b3cf5175f9a0da3649e0a9f
M	src/shared/ui/button.tsx	398f05de1b73a41d70273c0cbe14e281a2b2b49e	2370909e7e6f11ec5978883fc828f6793140fc6e
M	src/shared/ui/currency-selector.tsx	6a77cb3d4bec1c90516ec8969b9658ecbed6c6ad	3ecfd2edfbe22317710bbdfe0ce40a22e6e25a15
M	src/shared/ui/disclosure-indicator.tsx	a0218c94f4d2217ffeae5b92deade398effc2b10	842515f027fd85e581c7ad4f5caf6f74207bf8ec
A	src/shared/ui/disclosure-optical-geometry.ts	-	065c20dfb15686fa0790e218c7c78573100998b6
M	src/shared/ui/editor-input-focus.ts	b4887227ee3a5dd2701a7b828deab6d974954b98	726d8fae244e07f0d445cd227755674adb1c1689
M	src/shared/ui/input-field.tsx	dabc05d8b049538ef8b29d3efd337a4c0c329fc8	a4e0a5bdebe2305dddae29754e5fa9626063cb66
M	src/shared/ui/material-glyph.tsx	59a220fa9272d1404831ce1203f86526ba0ea2e0	14130b84276d5a4fc69eb1033c82b409992003ad
M	src/shared/ui/material-symbol.tsx	822ede54e0beacfdcd1bd1c2afc347f6e029e473	94795e53708377c0b8d335aa203adc3f45d25bc0
M	src/shared/ui/material-tab-icon.tsx	20535a9ed24e5fdb1bb3a035ee0bffa563457df5	e9b3da2da807484719c9ab6aef7c5eafecb3490e
M	src/shared/ui/option-row.tsx	1b3e8c7d1743ffe6806be95288570d4e8abfb6cd	dca43f5ee41af5ccd51deb231ca124db62b62e11
M	src/shared/ui/popup-menu.tsx	48540ca271bbe9504865bbcfcbf20d73ec554d05	51acb7d8a47f1da0b08aa702027ac969fdde7139
M	src/shared/ui/screen-scaffold.tsx	85a904b5eda8b723e28a8173e1fa9332d06f697b	dfa81ce8bc3b0121ebd3169af46127b1f6b3662d
M	src/shared/ui/selection-control.tsx	70d85e2e4056f86f98cc6881ebbcbd09ba7efea2	d214ba63f0a7ea95e3e5fe0819bdb327f98d8c9c
M	src/shared/ui/selection-row.tsx	5b7cfd0ceaf7bc4ff0ddf13a94fe8740f23b1bf2	aab7147b2e50b3d3e923d4e26c4e42c09b3981d6
A	src/shared/ui/sticky-header-dock.ts	-	6923777f35d11f7e6f4932b50f6aea31524b2761
A	src/shared/ui/sticky-summary-surface.tsx	-	def8ca994b542bdd12b8e0f7f2082f72dc9c347e
A	src/shared/ui/tab-toolbar-owner.ts	-	b207c1355cecef95d84cfe97a474a0573bbc0951
A	src/shared/ui/tab-toolbar-provider.tsx	-	1827e8607112dbae761a210adc6a3b236d3b08e7
M	src/shared/ui/top-bar.tsx	12035bdd91039c1923ab37b0ac617aa494a92f76	fad7b95e3d271e00187ae5aa47b49e7ddaa70218
A	src/shared/ui/use-amount-keypad.ts	-	e2dcca5c591b7784981bf967b8b9903db0d917d0
M	src/shared/ui/use-editor-keyboard.ts	ce9a05c77aeb264a826010525aa6bf725897c2b8	1c1f90e2f0edacbc60726ddecaaee81b693975b5
A	src/shared/ui/use-sticky-header-dock.ts	-	ffba85eac5b1f3fd729d1ab1d2ba6ea6c39b9333
M	tests/preview/theme-token-ownership.test.mjs	807880d99add94578c4d6ee541c381437b35e399	33bdb2d9bbc1c9ea26a1f311703f7c71907790c8
A	tests/theme/amount-keypad-session.test.ts	-	18fcaca2518965691e27b1cd1ffb3dc54361261a
A	tests/theme/disclosure-optical-geometry.test.ts	-	eb7ac10149b2dfa11eac6172a048beecb3c23cb8
M	tests/theme/editor-keyboard-policy.test.ts	413592a45f5260cf37cd4d1673c8700df1070e08	02bf4b73927c9b1e677f9b64ac23841355efea08
A	tests/theme/sticky-header-dock.test.ts	-	326bcf4d39d12e2088f8b3463d976f971af6ed6a
M	tests/theme/surface-material.test.ts	ae69a86ae184de2b00a9f1e9c0e287064279d50d	542fe83ec8abeae7e5b8ec5e7d014991c03dbb72
A	tests/theme/tab-toolbar-owner.test.ts	-	559cce9d06a0220f33a510ef578578854f8fa672
M	tests/theme/theme-token-contract.test.ts	433293b402dd5d2e31febba87925456e7bc51bdb	ecc0bab1d63b7ea353165ae56168a867ac7ce501
```

### 03 — SQLite V1-V10, application contracts, pure adapters and read models (180 paths)

```tsv
op	path	base_blob	frozen_blob
A	.ai/tasks/2026-12-07-account-persistence.md	-	da1512203a25240fad2091ea42cbb44c054edc0b
A	.ai/tasks/2026-12-09-bank-lifecycle.md	-	953ea0318ec7aaa9dd9f186b46490724db0dfadc
A	.ai/tasks/2026-12-11-account-preactivation-gate-review.md	-	62d13a0008d72cf513ea11cd0001d438e7cf9acc
A	.ai/tasks/2026-12-11-account-retained-v3-baseline.md	-	186867b1c245874eb90d70c5516f78e448d991d6
A	docs/architecture/ACCOUNT-PERSISTENCE.md	-	35129190033afce6b755b3781d3874c4624ea13f
A	docs/architecture/ACCOUNT-STORAGE-RECOVERY.md	-	1ffb98d4e2f4aa74eec976d61d4c3f712956a920
M	package-lock.json	c0756ea9bb0b34722e01f1af733374d2bcc7c517	1c1ed28d38b9ff1be434af00d3ebf2747a9ff071
M	package.json	40984f6870c7c5ded10ec05e8ac5209cb180f962	be542762c1787a7329dbaf543e19205175929f17
A	src/data/accounts/bank-lifecycle-journal.ts	-	0d010d2561d278afbd7fd43385c5c1c0f39d1827
A	src/data/accounts/bank-lifecycle-replay.ts	-	9646f5a2dee1c890d229b1f20bb0fcec9d4aefaf
A	src/data/accounts/bank-lifecycle-repository.ts	-	475d75483249d0a41f8ca0b4eeeeb11d0318775c
A	src/data/accounts/bank-repository.ts	-	a285984b1ad5a6a3a488a6f68abe5dddf077ae2a
A	src/data/accounts/basic-history.ts	-	e34c8fbf4e12da93bd64849b15d172a7f604e02e
A	src/data/accounts/cash-history.ts	-	a827cd995630d0c767c1d88daae775e8c480835c
A	src/data/accounts/cash-journal.ts	-	669e6935d196706e8dabcfd89e29268f25e33e27
A	src/data/accounts/cash-lifecycle.ts	-	47747022e89b4d8d6b853cfcba6d4c8f3faa885c
A	src/data/accounts/cash-repository.ts	-	b18e764d9ce718c5e2ccddd377cd4d8906304fa8
A	src/data/accounts/cash-storage-evidence.ts	-	965a5ba79750bab23659e3ff452e6e35d72b19be
A	src/data/accounts/credit-card-journal.ts	-	eb3024c887d02c0a30b61bb681946b84d8fc3b90
A	src/data/accounts/credit-card-repository.ts	-	dd297b898cf62c27c23816b9d109666e905f071b
A	src/data/accounts/credit-card-storage-evidence.ts	-	7b570e5ebde980858fe035db44b0828994f1c83a
A	src/data/accounts/investment-repository.ts	-	da5613dc02a123ebd285c5e6650779d2c88d7323
A	src/data/accounts/investment-storage-evidence.ts	-	1aa4242e5595b696b4abdbe5a1e8ad20dcb8c94f
A	src/data/accounts/loan-repository.ts	-	af1ee9b73bcc7000a2770636332c92c607e9b794
A	src/data/accounts/loan-storage-evidence.ts	-	beba02bb4c981fb9af3d4066fb504c35de953fa9
A	src/data/accounts/outstanding-card-repository.ts	-	f79794d2e81dcc1f1230f3085f8f504ea94d9edc
A	src/data/accounts/outstanding-card-storage-evidence.ts	-	6e9b3b36cbd6745c02c3abdbd0f38c77c1ae1c76
A	src/data/accounts/shared-account-history.ts	-	2f9d7989f19d8d6011f8d76c70aa2ebfba58976f
A	src/data/accounts/shared-account-journal.ts	-	59355c01cbee3acfd9914dfc73aba44960c1da30
A	src/data/accounts/shared-storage-evidence.ts	-	e02a7f8b692af7950bb9059d17dc50a6b7311beb
A	src/data/accounts/shared-v6-account-journal.ts	-	0c3b563ded361e8a84c821628d2690129559372b
A	src/data/accounts/wallet-repository.ts	-	cfdd75840b54f7564c30735376850eb695249ba2
A	src/data/accounts/wallet-storage-evidence.ts	-	2dafba6661bc2488f0202dd76bb388513ba3c909
A	src/data/sqlite/account-journal-migrations.ts	-	08cfba9cab74f3219e13b475dd84ec95e83b5d36
A	src/data/sqlite/account-upgrade.ts	-	24b21249756e206f4612617d5c10578354fb46f8
A	src/data/sqlite/bank-lifecycle-journal-migrations.ts	-	de7e9e2fd445cad773185d5e04f45a1f421c278d
A	src/data/sqlite/bank-lifecycle-migrations.ts	-	899b0d575efc98e2102b9716bc3e020ba0fba9e4
A	src/data/sqlite/cash-journal-migrations.ts	-	e61ed0a700e303ae009d22e5002e7ce8eb12fe63
A	src/data/sqlite/credit-card-migrations.ts	-	7cb52fe0e74efc5da5fac3a00abcfb0477e1c2e1
A	src/data/sqlite/database.ts	-	b75c1574e60cf4ad6b8998775a7fe96d54638b18
A	src/data/sqlite/expo-driver.ts	-	31da78c9b7bf137b9bfc2de8686e1003faca31c6
A	src/data/sqlite/investment-migrations.ts	-	ea759d5fb762feff616170a42004ce0ddf372013
A	src/data/sqlite/loan-migrations.ts	-	1d906d7ae238984954346518367e2ee350a810bf
A	src/data/sqlite/native-database.ts	-	ca7e39719c3aa2f479f506b81094283e8e2948ba
A	src/data/sqlite/outstanding-card-migrations.ts	-	679aea8e912aacabf131275742b9228f24cb2aa2
A	src/data/sqlite/schema.ts	-	7502f11f84ce1e3f0f6470e93b3f64facbe2b52b
A	src/data/sqlite/wallet-migrations.ts	-	8afa155ed9b670f8968c7e89411025f7aa6ffdce
A	src/features/accounts/account-detail-model.ts	-	75cf4067e9c4d54fb98f6859ca4e31d334750929
M	src/features/accounts/account-entry-navigation.ts	cac0264e005c3b9f24afc5c19c2319b06a956607	8fd2bc5d766634d71b6e1c45637625e5496eb3b0
A	src/features/accounts/account-management-outcome.ts	-	c663f638af5a44d54ae60e142e125cbacb75429b
A	src/features/accounts/account-overview.ts	-	edccb97a5bb381f1d1b0dc384f814bdbc577f87e
A	src/features/accounts/account-recovery-presentation.ts	-	4b0259e9b38f5cd6c1500d98b75ae3df6cff72a8
M	src/features/accounts/account-setup-session.ts	29e593f7437f20f46d4ff34884852c0ca3c89023	9fb1a4d6261f6d274c4850060d48f9d3dbe0e0ce
A	src/features/accounts/application/account-history.ts	-	2a476811f37e98aef0f3f899ac497cdb6e9d531b
A	src/features/accounts/application/bank-lifecycle-journal.ts	-	46c47745411b412cec20056e2b9f187a6f3a25d1
A	src/features/accounts/application/cash-repository.ts	-	257c077bb94c561b379c7cefe348bf74e80f309a
A	src/features/accounts/application/investment-confirmation-interaction.ts	-	2c16ee067edc2ecfe0f1cc375c107e7735b0a76b
A	src/features/accounts/application/investment-form.ts	-	16b630e7ba6b5b282f0b43815a5c8669a825293b
A	src/features/accounts/application/loan-confirmation-interaction.ts	-	351f6699d8480db0238581d93f32238344f3f503
A	src/features/accounts/application/loan-form.ts	-	a19ab540be9cee17d50ae3401d2faac685d4fbd1
A	src/features/accounts/application/outstanding-card-form.ts	-	58b00a46468c79e051e2c106300cfe7ad94b70fa
A	src/features/accounts/application/shared-account-form.ts	-	d225167aa72670ec3223f91050fadebfd26ed600
A	src/features/accounts/application/shared-account-repository.ts	-	c90f327cb83f5022cb468ba4a61c8ba9cf93cbbf
A	src/features/accounts/application/shared-account-runtime.ts	-	068033b793f5840f27f78f626fecea08c3333de7
A	src/features/accounts/application/shared-cash-management-view.ts	-	3d062205fb6715d389593ca0f42fe1176b34b9d0
A	src/features/accounts/application/shared-v10-account-runtime.ts	-	1ed5d4ec18c0b00573c507b4ede04f1609341050
A	src/features/accounts/application/shared-v6-account-form.ts	-	79e2e5d62aec76e6f4c78b3301b595ccb76415dd
A	src/features/accounts/application/shared-v6-account-repository.ts	-	60ad0777d728cb87b001f0b8a6fdf5ec3b38281b
A	src/features/accounts/application/shared-v6-account-runtime.ts	-	d601fd1b54241421cda189364441d5fbba94f85d
A	src/features/accounts/application/shared-v7-account-runtime.ts	-	8240f354835759afe6ea9e7e5bc356aa577f96a0
A	src/features/accounts/application/shared-v8-account-runtime.ts	-	b3371e14c58e09ba508098ff25b1be79ae0277d8
A	src/features/accounts/application/shared-v9-account-runtime.ts	-	4481e9e3e8d7f2d9eec818db9b9b86bbe0ed5500
A	src/features/accounts/application/synthetic-shared-identity.ts	-	01f3aeb5cf8b4901f47ae107f6ba3e78dcd8b393
A	src/features/accounts/bank-management-intent.ts	-	57bd3c9d8f26ac4dcd66c59406e74c362adf5817
M	src/features/accounts/bank-payment-mode-draft.ts	85402f04fab8dcfab25bc20bdb55cfe29066047a	9e18407f0fd000a06a167802240bde79bc2aa05e
M	src/features/accounts/calendar-date-draft.ts	9aeaee7ed6134feb647d2816303b30306920dbf0	e2f92cd3f769417a5a55ab5b71f681ec04e75b67
M	src/features/accounts/calendar-picker-navigation.ts	e646f5953768e12d053c238d989c1a331ed4e5c4	9d82ae20ebf583e004b61c1d01864fd319a3905e
A	src/features/accounts/cash-management-intent.ts	-	4c6d37a2e615abce138355a812e1f97b1649e2bd
A	src/features/accounts/credit-card-detail-model.ts	-	60925960bb266f0d67d141296250f3e1c1409916
M	src/features/accounts/credit-card-draft.ts	3327eedb476c73defc229cc22b44ad2001da4325	085bf7ca5efb0374c6e76c64c98e66705161591b
A	src/features/accounts/groups/cash/cash-form.ts	-	829356494a1f5cf5f688d00a36284a3986d38e36
A	src/features/accounts/groups/cash/cash-list-controller.ts	-	822db9547746e4a05adb4c6a6f16910e39225f52
A	src/features/accounts/groups/cash/cash-list-model.ts	-	5a7e8355f8acfc3e30fbd5b0138f443ef86f4dd9
A	src/features/accounts/groups/cash/cash-runtime.ts	-	e9c656a4ca87a484927bfe907b95df2c78de737b
A	src/features/accounts/groups/cash/cash-save-controller.ts	-	31063cfc67a6d57786edac81f4488764b6ff3f2b
A	src/features/accounts/groups/cash/synthetic-cash-identity.ts	-	61fb90ca682f79c0d5c8d727f42339aea9ea19a7
A	src/features/accounts/integrated-account-composition-navigation.ts	-	1fe69b46fbb0bcc58b7a71c4772c902d7c55a6a7
A	src/features/accounts/integrated-account-detail-binding.ts	-	4766b0d7dbc5a1c5f0f2d50ea7177a7dd96ac493
A	src/features/accounts/integrated-account-overview-presentation.ts	-	a472635d7e69cd83c281e4d3798097ab0c1cf068
A	src/features/accounts/integrated-account-screen-adapter.ts	-	2a6069b66e572cc8a45d19aee6c9e9af571b39ef
A	src/features/accounts/integrated-add-account-binding.ts	-	82b905ec23fad5e721b3cee482a5d373026bd77b
A	src/features/accounts/integrated-manage-accounts-binding.ts	-	16c0ece1797da75848614a11e553f2037739b59a
M	src/features/accounts/investment-draft.ts	e4408a4c957e01f523be310234e27d70bacae670	3bba9feb71c6275df88237bbabe2c7d72b40a9b7
M	src/features/accounts/loan-draft.ts	81b4b7c13e9ca42a2a5f00551f4870a76d1a031d	a33fab86c18d33ddd5090d1d8cc1ff801ec41f8a
A	src/features/accounts/native-v10-account-navigation.ts	-	7b4971d3f27845be416345f8d4620ba46580bf22
A	src/features/accounts/saved-bank-mode-intent.ts	-	471e3e0c1244c79d485468a68e74f88942eeae07
A	src/platform/accounts/accounts-root.ts	-	1ba051736ec8b68f1de2e0c106590cddc1a75422
A	src/platform/accounts/isolated-account-upgrade-orchestrator.ts	-	510d2a9e7e30b1889dd5e4a73dee2adff1642a8e
A	src/platform/accounts/native-v10-account-candidate.ts	-	6cfda237c920df6c1f32c031eeb8ffed703284de
A	src/platform/accounts/synthetic-accounts-owner.ts	-	15eb55a52ef0e222e6166f46b85b0ee93b6147df
A	tests/data/account-close-failure-fixture.test.ts	-	5f431c09c7d93f7d13073c899245ff4765f71e7d
A	tests/data/account-detail-layout.test.ts	-	7a6c609b02e6c4bab6f9596bd5557ef2ee86047f
A	tests/data/account-detail.test.ts	-	b943799c52eec1e906485318db7824329ea77bd2
A	tests/data/account-interruption-fixture.test.ts	-	02f13133a5d8bb0138391f26ba3a8132f102b22f
A	tests/data/account-journal-migrations.test.ts	-	759ac2987f0d1b07f81a729517fe98f58a289c48
A	tests/data/account-native-response-loss-fixture.test.ts	-	39e875ba84dc12132e52e58d7e54d4cda90c04e0
A	tests/data/account-overview.test.ts	-	9436009474502e4a9902a7de53d4111747539d0c
A	tests/data/account-postcommit-fixture.test.ts	-	c2155f1d9a5db31cef462d92ecc2d557286bdfe4
A	tests/data/account-safety-fixture.test.ts	-	344b65f8d177ce652c75510da5ebd92baa910ae7
A	tests/data/account-upgrade.test.ts	-	27b4bf3d46096d84e95def84890ff842c1777447
A	tests/data/accounts-journal-root.test.ts	-	a646cdfac06b4483aaf357f346eb4bb5cae026bb
A	tests/data/accounts-root.test.ts	-	e2254912f3d2542b2690ab33a11a74c0367de267
A	tests/data/bank-lifecycle-journal.test.ts	-	c56371ef5c96c80941aa977d23c8552e6c171a63
A	tests/data/bank-lifecycle-migrations.test.ts	-	5c9476a561c18dc2aeec858a3ba1b13b6f989762
A	tests/data/bank-lifecycle-repository.test.ts	-	531faa76a3c9646fc0a50ee2fbece3fd1688a5c8
A	tests/data/cash-account.test.ts	-	4ef7fd0f5e0cd8ff4c9bf174f376786499d1dbbd
A	tests/data/cash-journal.test.ts	-	b44cc70ffe79cbe7e48bc7a07fbea57569e8129d
A	tests/data/cash-lifecycle.test.ts	-	3c07e1d4d69c2d4f39bb5c085b01ab57f09baa2f
A	tests/data/cash-list-controller.test.ts	-	4b8e6baf4ecffb99207e35b1d184953f6765dd4c
A	tests/data/cash-process-recovery.test.ts	-	a90ee518157c38f3d30e3b3f5586505f5c73a8b7
A	tests/data/cash-runtime.test.ts	-	656a139da5d88e03c007d7e2f7165830004024cd
A	tests/data/cash-save-controller.test.ts	-	9d244f2310e443297c52ab5df76dcc12f6150254
A	tests/data/credit-card-journal.test.ts	-	9a8d7dd341ba405c06671e806a05415dba339f71
A	tests/data/credit-card-migrations.test.ts	-	e25687c92caf87b32f97f7d6aedd7f1d057481c2
A	tests/data/credit-card-opening-editor.test.ts	-	1596623c12cc4d8f1730eeafbef54faa97ddc27c
A	tests/data/credit-card-repository.test.ts	-	44cb21f384f68b4188f500312c96b4f71e8dd247
A	tests/data/credit-card-storage-evidence.test.ts	-	5dcea5563b8f4d5bed48457b8a4164729c182f44
A	tests/data/expo-driver.test.ts	-	37bf220c1547e004cb4c4dfb394cebf912230033
A	tests/data/investment-migrations.test.ts	-	da7ea95c230eac3db8e90a0d1bb19ca08ce023a6
A	tests/data/isolated-account-upgrade-orchestrator.test.ts	-	64b30e571b07cca3e84f3e912eb1c41a5c4da94f
A	tests/data/loan-migrations.test.ts	-	ef3ae711bbddb753443595112e442ac19abd6c9b
A	tests/data/native-database.test.ts	-	9df8df22d95e5d717c8c1dda16e5cff726419c63
A	tests/data/native-v10-account-navigation.test.ts	-	7be9e7940a3aa7232da2e6d414d5eec66dbf883a
A	tests/data/outstanding-card-migrations.test.ts	-	c3e7f8cd3588cf7f635d5e7f8765cff7216a92f8
A	tests/data/retained-v3-card-form-fixture.ts	-	49337a689e7bd33fecf9384a18289a1423d4dd46
A	tests/data/retained-v3-card-opening-editor-fixture.ts	-	018f8b28ac036f856914438596f2b0075a60dd0c
A	tests/data/secure-store-fixture.test.ts	-	d84d3e84c52cea9641560f8059c8298c6b08a94c
A	tests/data/shared-account-journal.test.ts	-	9258b569f49b6eefa607d5744bfdacdc4350a15c
A	tests/data/shared-account-runtime.test.ts	-	0dbdd1059279daf928e69629000848a2bbd23787
A	tests/data/shared-cash-journal.test.ts	-	55a52f9dee996bdc1c9ef47a3e5acff471f10a93
A	tests/data/shared-v10-account-runtime.test.ts	-	bf3fc654e875fa7fca710640f715347a4a97044a
A	tests/data/shared-v10-investment-journal.test.ts	-	793aa43c94a331bab872128f49903b0131f8b417
A	tests/data/shared-v4-account-journal.test.ts	-	67f1e0b309c6b00fb62e35aed6ebd81d2e96d7ff
A	tests/data/shared-v6-account-journal.test.ts	-	b4796ec99ed9ce4b97257d52b189788c968dd09b
A	tests/data/shared-v6-account-runtime.test.ts	-	c8e4b291bd2d9560a8cbe66dec5fae2d9df37f79
A	tests/data/shared-v7-account-journal.test.ts	-	9ab92332d5a4d0a300471c59bd23bed34178d71e
A	tests/data/shared-v7-account-runtime.test.ts	-	e059c40c8ebcb932e9329d547b8e6bef110ddb17
A	tests/data/shared-v8-account-runtime.test.ts	-	05267ba5971e3af7a0236c0924f7fab7208004a7
A	tests/data/shared-v8-wallet-journal.test.ts	-	691b580238aef5d8f6c16d5e64b80446dfc93e56
A	tests/data/shared-v9-account-runtime.test.ts	-	262e28d5537682abf5ca0d8c6b6e6cb29016519d
A	tests/data/shared-v9-loan-journal.test.ts	-	8a28755f01078ce1d8b8759fedd7fe1f2eae4f14
A	tests/data/sqlcipher-capability.test.ts	-	0115a2450bf2f83764af926d27a5b690cbe25c8c
A	tests/data/sqlcipher-file-fixture.test.ts	-	21340d7a89a9b10d9e27282e10ae0f925c773352
A	tests/data/sqlite-smoke.test.ts	-	abfa84bc3c97aa4016f160c7271cd3a1d9ec699b
A	tests/data/sqlite.test.ts	-	c06786bd8bae9f8281b7ab8c06eeb59c671c8949
A	tests/data/synthetic-accounts-owner.test.ts	-	214b4c142e82d25d6a563dc60c36c3f95e1d9254
A	tests/native/account-close-failure-fixture.ts	-	7c3aa8ad1badd2562f810b69caf6f9b1c8d86353
A	tests/native/account-interruption-fixture.ts	-	231c5a0312940b40a6c05f480c95c35b7c8f3029
A	tests/native/account-native-response-loss-fixture.ts	-	930b6742b2e1f5d2f154d37f51aeded1e62037e2
A	tests/native/account-postcommit-fixture.ts	-	2da70b1d9fce804a92a176539a9074f12cc11504
A	tests/native/account-safety-fixture.ts	-	b8fb9588e82e7aa8344b663ce2a0ca919d4176a5
A	tests/native/secure-store-fixture.ts	-	15548f961523cfabffc1a125db163ec2a24c74e6
A	tests/native/sqlcipher-capability.ts	-	3ea9e420fcaf5ca3838c0384cacd07ac8535a868
A	tests/native/sqlcipher-file-fixture.ts	-	d8b1390b57327c050459b078e2bd8273d56a7ede
A	tests/native/sqlite-smoke.ts	-	71e1ecad7ab59773680439823ef81dbe612f3c8d
M	tests/theme/account-currency-confirmation.test.ts	e22702ef3a97fe9626e5c79e4778785f0150d89c	13f788d33dd5d8a01b131904ea6a05ddf8146f84
M	tests/theme/account-entry-navigation.test.ts	400d8c7f56b90793fd21827f4f88868d7d1d04e7	38a8d40e16261b9bb554f38ef143c083199d37c4
M	tests/theme/account-money-origin.test.ts	ecbcb8503e94d7affefe2b1ab95b6dcaa0e93b60	7cd99cad05631659bb5d65128a6bca7e36139708
M	tests/theme/account-setup-session.test.ts	c65da18be4f1c62ef3dbd6ee9308934bb7cde83f	b1069322b9340fbe7711fa200e1e7a8e7b144779
A	tests/theme/bank-management-intent.test.ts	-	1c06ca37d0d25c8bb2539990e1adcd21343322f0
M	tests/theme/bank-payment-mode-draft.test.ts	e02086695bc4138c86e4089787a8de2ec8a1d715	be08d2ca7cfbce56e02a7293bff91c8316f607cf
A	tests/theme/cash-management-intent.test.ts	-	cf7c27661a050d0fd0cd1a23cd903a84d121e98d
M	tests/theme/credit-card-draft.test.ts	230792623fb728d40b9c97e557f5de91c09fdae6	c82297fda5a1345f36d714f0134e4050ec158414
A	tests/theme/credit-card-outstanding-form.test.ts	-	5e2631dad6594228d3ea422e2bf8fc049a744bec
M	tests/theme/investment-draft.test.ts	c3ee20d2f3b25716a26f72c6262dec4c6545b5f1	96204877ca7b41f583606df784e3f7330f63beee
A	tests/theme/investment-form.test.ts	-	fa832530956670cc8df8084a392ab9b59ccc2676
M	tests/theme/loan-draft.test.ts	400b3c67b7109fe70e0488ec06a1fff2777347ce	b151ae5ad2b465f2d0e2836e0fe5b8aa37ea7228
A	tests/theme/loan-form.test.ts	-	4af84028d5b07631e42282ca8f01878bee9ea6b8
A	tests/theme/saved-bank-mode-intent.test.ts	-	d27fb92dc84b1843c34ef3e613a1ab626eb63d97
A	tests/theme/wallet-create-form.test.ts	-	38f07b5a4ea60c70c498207c160f4aa2cac90db2
```

### 04 — Development-only Account UI and native route integration (101 paths)

```tsv
op	path	base_blob	frozen_blob
A	.ai/ACCOUNT-AGENT.md	-	4512fe72312a7b7d4e68f00d72b8844c0d344959
M	.ai/README.md	5ede4ae8835d3bd7afd2f74be640814cd2608118	41269bc6c9bcef071fd871bf3e65f65f9fb3bcbf
M	.ai/current.md	a5e22c393a697464b8b94e7c98b445f63e486f54	ae7067cbdf652973433e76e2a9c8748ab7027021
A	.ai/tasks/2026-12-09-account-detail-balance-card.md	-	7f95e7640f5f6f47b0b06da8b33e51c98a83c046
A	.ai/tasks/2026-12-09-account-detail-compact-sticky-summary.md	-	7a1e50370ec5ea0934f81c3f0a1e00ae9d767a85
A	.ai/tasks/2026-12-09-account-detail-floating-sticky-summary.md	-	1a9f4923cfb688035effd09e191481bf13c05d83
A	.ai/tasks/2026-12-09-account-detail-liquid-backdrop.md	-	953c9b383ed1f02ea1b28b2fad76bfaec8408380
A	.ai/tasks/2026-12-09-account-detail-sticky-summary.md	-	9d554280440e3316e8c6afcd1afbede5b479982a
A	.ai/tasks/2026-12-09-account-detail-sticky-visibility.md	-	2541907117445365aad29ebeb56a13d9cdb49854
A	.ai/tasks/2026-12-09-account-detail-unified-summary.md	-	df0d3d39dd6b1325c05e6f9754299ff0d9027f22
A	.ai/tasks/2026-12-10-account-native-integration.md	-	c581f3c554f930bff2f33cd3c77d80e0fc2f74ff
A	.ai/tasks/2026-12-11-v10-development-activation.md	-	f817ce1813f61e683af3eb433f21f6373ca7dfd6
A	docs/architecture/ACCOUNT-GROUP-READINESS.md	-	0fc6932c343174a54199cab233213bdc3f4e4944
A	docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md	-	349f1f128a8102a9a0661883165e2956c90b3847
A	docs/architecture/ACCOUNT-NATIVE-INTEGRATION.md	-	baed56bf9651355b3e1c6da6b7cc54b302f5c77d
M	src/app/(tabs)/account.tsx	aab305be117e1966617006db09970f6fe5b2f73b	5624d730a181af34ad70208e7ed73fd657211174
M	src/app/(tabs)/more/manage-accounts.tsx	6ccd8b632a9603e8afe831e69e86515920f2d285	210c08e5e70db73fb7963fda22fe0babc9dd77a9
M	src/app/_layout.tsx	678c5310146f87b5659be9ec91eaf0c15fc6f841	4f7be2c878055f1cbae243eae12f98aecbb67502
A	src/app/account-detail.tsx	-	170844859a37ffe43bbb47aac13065d40697d11b
M	src/app/add-account.tsx	c32ddfc74ad01e7aeaa092b90068ca1bc2bb4b7d	176cadd571b9cd366840405cfa34443ada744297
A	src/features/accounts/account-detail-screen.tsx	-	607843594121d5a0a306c205101144a906c931be
A	src/features/accounts/account-entry-unavailable.tsx	-	b1a7067695c2c9a4370ff0d523eee3abb9001b2e
M	src/features/accounts/account-form-fields.tsx	9034bfffe2ef5aa70dabbf58d380285db3dd2ad8	2c8e020a26e870d6d85e23636482c4c0cb2947dc
A	src/features/accounts/account-form-presentation.ts	-	a54071f35ec07c08cd731842eb408f75806cb8fa
A	src/features/accounts/account-group-icon.tsx	-	fee9f300d4726b1de42dcd84a1873a794ac9116e
M	src/features/accounts/account-group-picker.tsx	ad3cce3b4ca0be63888885306f1ea9a3b598b39f	e6a3931bd2a4d4927b4c038a5a93f8f76f69b890
M	src/features/accounts/account-groups-screen.tsx	c57f28dd7d59ca45c59b97faa311dfa71f67ed4d	00c20962c1b2ca36ea942ac16de854f783913118
A	src/features/accounts/account-monthly-history.ts	-	7c6bbf30243a9ea36efa7b35e6b1824e717899cc
A	src/features/accounts/account-overview-preview.ts	-	aa6772e267efa2a20303fce3d67dc6c7493856fe
M	src/features/accounts/account-screen.tsx	96d7018336d187b29d762ca5aa376eb622db945a	ba85d8c8d687ba3eb1a25ebc9500375b1f71d18a
M	src/features/accounts/add-account-screen.tsx	4e4b53cc36a888524ea6db745652b5b5b7c78b64	7c76934759775d87353a7bba2e02f2a5b0e75fa3
M	src/features/accounts/bank-payment-modes.tsx	ff5a0d55cad992e7ecc680073dc51ad65dfd2c59	8c1deae278a9c15f83786d0b643334c0f83e12bc
M	src/features/accounts/calendar-date-choices.tsx	78b616d9dd978cc7be15744d15bf014289ec7259	22afe78d6f5178b6e3d7287bf28559def58030fd
A	src/features/accounts/credit-card-billing-selector.tsx	-	9aa0aacb61537ffd35643304b8ffa239159efef1
A	src/features/accounts/credit-card-detail-section.tsx	-	ea1a053e90fa3c0a475dea59432dc88daa534060
M	src/features/accounts/credit-card-fields.tsx	88e4205927763c7af6840fbdd0538443d8a0e9cb	6c9ff2139cb10b952a244982890aeabb3fb48915
M	src/features/accounts/custom-group-sheet.tsx	fdf05c2492efa9387dd8b87f74006e1d5f8d7953	5678f3180fc55d3a29ddca495fbcc7537243dd56
A	src/features/accounts/investment-confirmation-content.tsx	-	973acac441366288b2649c933dd76ded2972ce03
A	src/features/accounts/investment-detail-section.tsx	-	2811ae492d7380b07d4622f2f0a3f15d45a1e477
M	src/features/accounts/investment-fields.tsx	0b2ecab2be63e2777f7138246cd8bd4c2c392484	0128da5d2917969cff3b48056f9c58b242ee5e66
A	src/features/accounts/isolated-v10-account-composition-screen.tsx	-	e18669daeba1cd23e264ad83404b239a408121fc
A	src/features/accounts/isolated-v10-account-overview-screen.tsx	-	a3bc4c70767cbae7e18716e9c3674290b10354b3
A	src/features/accounts/isolated-v10-account-read-screen.tsx	-	e279e7474702bec9886debeed9aa21115d8d995a
A	src/features/accounts/isolated-v10-add-account-screen.tsx	-	e550669f4bffdc318784ced9fff0484dd664b56e
A	src/features/accounts/isolated-v10-integrated-account-detail-screen.tsx	-	a2263343064a6308add13812f3926809297e9bf0
A	src/features/accounts/isolated-v10-integrated-add-account-screen.tsx	-	460b2409d3d2e7a0710c1717e55e9e7755b34b82
A	src/features/accounts/isolated-v10-integrated-manage-accounts-screen.tsx	-	caa9cdbbadb90b9d9b5742bcb9e6545eaacd31ea
A	src/features/accounts/isolated-v9-account-read-screen.tsx	-	43561f3e2a54db7339cce9b23adf5eec9de0f561
A	src/features/accounts/isolated-v9-add-account-screen.tsx	-	bcacf48e9577e47d9e14e63e6614615146229a07
A	src/features/accounts/loan-confirmation-content.tsx	-	7bc0e68913751d5e0fd1b85d27db7369efd8e8a5
A	src/features/accounts/loan-detail-section.tsx	-	c178e08368319f75780a2a4e3210f31b69c17ce6
M	src/features/accounts/loan-fields.tsx	3038cf7ae944c1d8a5c3f30cdf4bd682d688e1d3	845d4ef174dd37419c48f8cff398c6d1cd6db99f
A	src/features/accounts/loan-monthly-presentation.ts	-	8675780bf445ff6083b4975ed88f028cd3d3fe3c
M	src/features/accounts/manage-accounts-screen.tsx	ab5eaba1ea44765d6266d77782c71907b53fbf89	b33c7fb7fda617bf507125f23637276d262e92b3
A	src/features/accounts/native-v10-account-entry-route.tsx	-	87c02050268e4c449ae255d04f947de3c2356bfe
A	src/features/accounts/use-account-detail-billing.ts	-	383e6ed2684593c43e59817c940a9eba9b0c608a
A	src/features/accounts/use-account-detail-month.ts	-	33e951ac8bf777232bb94db76617d53159020fe3
D	src/features/accounts/use-account-entry-navigation.ts	5fa21ceed7d46c9a8785aeb7f50d7761878fbc80	-
M	src/features/accounts/use-account-groups.ts	6c1edc8dbe2055c3d626489f0f54426ba8d90b06	d484e37ec90d5b277d9a7a201c0fc496a25ee269
D	src/features/accounts/use-account-tab.ts	f1e5d5bb5b625d5d787fbf5fae68efc66ccf8939	-
M	src/features/accounts/use-add-account.ts	0428562a9d0ac01e08f2b17312c40dcdc34c1672	63693fbbf36fa091bdc65226524cd6275aa541b1
A	src/features/accounts/use-integrated-account-composition.ts	-	aa73e9c61231744b375cb716d34bc8f43155992e
A	src/features/accounts/use-integrated-account-detail.ts	-	e65b63ac3cfc4e63d57c7dacb6ebe9afe9c369d2
A	src/features/accounts/use-integrated-account-overview.ts	-	ce4a7aeb913071ad5f377a390c8d2dac0a746e9a
A	src/features/accounts/use-integrated-add-account.ts	-	d890a6a028475e0ec793ac865652c2ed8ea7d3a8
A	src/features/accounts/use-integrated-manage-accounts.ts	-	c247f8c962c3d77069d617a6b6fdd7b0cc57e7b6
A	src/features/accounts/use-isolated-v9-account-read.ts	-	1e96dd486d223f44f3274c5b67224a114be42cc5
D	src/features/accounts/use-manage-accounts.ts	f44c3150cc40de8fe56a0ef6ed2043983124ddbf	-
A	src/features/accounts/use-v9-account-editor.ts	-	b53c939dd0e00b3580bd498a05d0761ad1f9e747
M	src/features/settings/more-screen.tsx	099b7b8cc73564b7ce05dd38fca42ef20906af5f	f48e72115f23f8aecdebbed971f9f10e6da216b8
M	src/features/settings/use-more-screen.ts	bcf22f21e7688ea8488ed3798c6443140eba4034	b591b606003c69c3355248a3b7d3d365e126a631
A	src/platform/accounts/accounts-provider.tsx	-	dfdd5d25b7a5152cdeb6b75d20fd6b2a9ff9f0ac
A	tests/preview/account-detail.test.mjs	-	49e3c89730c8693db2727a103595ad8b17908157
M	tests/preview/account-form-integration.test.mjs	cb7a96d975071b7d764efafa0fec3eb7c8eeb728	55b4146c690bfc7fe93958697d6b34a0d6c1c57f
A	tests/preview/account-group-icons.test.mjs	-	0e724b1fa5615c56785f74258e7dcc4e7adfe356
A	tests/preview/account-haptics.test.mjs	-	e28682ffc3652c6ff37c2d32d362076269bf8872
A	tests/preview/account-overview.test.mjs	-	8cf4d2b096d8b38400d81e1a205aea3ce6d3a7dc
M	tests/preview/account-setup.test.mjs	bec6af28aa65d3a90f0f781e1ae0ac6f588effe1	8276c450a96e82f4009a5a675e069de385d6e139
A	tests/preview/accounts-journal-root.test.mjs	-	f3483d74fd51a0b4edc741b598258e0607d6de42
A	tests/preview/amount-keypad-integration.test.mjs	-	78106e729b1e51c6e287e37c1720241b72d3691b
A	tests/preview/credit-card-opening-editor.test.mjs	-	5c27317169751c4744f23a7ce42fcf7ffae7ecb5
M	tests/preview/currency-exchange-icon.test.mjs	7cb27cd30fa6ebb131f67cb3628d5524c6d0177d	abe784d33814bed5a61e00050148d77e343114bd
M	tests/preview/dumb-screen-boundary.test.mjs	d792e164d919abf6f8627ae4a6b998459d3e085c	7e8cfbff0579795fd79f2f236637c88c999f663b
M	tests/preview/editor-keyboard-integration.test.mjs	d95b3cf0a944539488d0d2ec2956c1a7c19154f8	8a2316e894f0f8e80fd238466fb405aaab5a77c8
A	tests/preview/integrated-account-composition.test.mjs	-	09d6dd41fbf557fb190bc5e026dac4bfefcdf661
A	tests/preview/investment-confirmation-ui.test.mjs	-	899bbcefa40c8a4c2caad646cc09a58d3cb6e046
A	tests/preview/loan-confirmation-ui.test.mjs	-	d4ebc2cd426c1fd0f625ba7adfbe5387a84c9e08
M	tests/preview/navigation-visual-regression.test.mjs	ac4e2d663f63907f388de6ebfe6c4d1906f64384	e10cc27c7cf2317a89d3fe0fc616c4f23e27fb6f
M	tests/preview/settings-navigation.test.mjs	493a6870e842140e23c0be0534257fa195364edc	16a92776f55c83046fc7d21e91ce03b168909c03
M	tests/preview/shared-bottom-sheet.test.mjs	9afca0538dafd124f79ba36e53d93424da87fe6b	04bfbb51c87b4e5f92e5b4e1db5c83ced9864d3c
M	tests/preview/shared-button.test.mjs	a42bf3fdbe4ac391cc6c5d28730fd006c927d54a	033e1e09d2fde6c8580d5974604c802629d525fd
M	tests/preview/shared-card.test.mjs	06f2a0a97d6eb84986664d1ea4a358fcddaeb682	50cd429113e99711b5378718d8750179b05b4b8b
M	tests/preview/shared-input-field.test.mjs	de8349a07ebaff12bcb6ac8a31e7e9d13e942603	dee5ab868accc9f00a6c7fb906f7fdb68a84dc62
M	tests/preview/shared-selection-row.test.mjs	9275b87b93351ff41d64bbb3785b3c3d4c2cbc5c	234daccbae9c9776e2fe80a60148fc3b4bac8f87
M	tests/preview/shared-toggle.test.mjs	1ebe2e647c25eaf3b52515d41640744ea9840d27	ff4a303bf0c43471c3e6cafa2df76b33a8bd57ae
M	tests/preview/top-bar-action.test.mjs	9557dd9ce5a245eb53d37959a49fbc6ec0da491a	eb504ba4ff84a02f9af772f3799b8ca354e2792a
A	tests/preview/v10-development-storage.test.mjs	-	0ccac720488b119bb948e471bde79f016c540699
A	tests/preview/v10-provider-selection.test.mjs	-	de41ad191837e1e11dce65b652c6f7465f5cf65d
A	tests/preview/wallet-create-admission.test.mjs	-	b6cb14a820c6d278dfca22b78b0670e3df6644d2
A	tests/theme/account-monthly-history.test.ts	-	0d0909f4172c5fdfff77e4a46c943bfa74d35fa1
A	tests/theme/loan-monthly-presentation.test.ts	-	07b1c500692e522eef073377145437eb561f36ca
```

### 05 — Protected CI validation change (blocked) (2 paths)

```tsv
op	path	base_blob	frozen_blob
A	.ai/tasks/2026-12-10-main-mobile-qa-integration.md	-	b9d97810b861ca231b0abbb000b2cecf3ca9f578
M	.github/workflows/mobile.yml	260a289f70133614d01bb1300872ba4ce0a9e598	07b94e842f75860b9307bf2aee97a23d443442b4
```

### D1 — Deferred Payment Reminders (19 paths)

```tsv
op	path	base_blob	frozen_blob
A	src/data/reminders/payment-reminder-repository.ts	-	3f8dd7933461516dc1c090aee74325aef6ab3d25
A	src/data/reminders/shared-account-reminder-target.ts	-	3f3e108d1cdc6b6b3af7e2f03bf17bc0986c9076
A	src/data/sqlite/payment-reminder-schema.ts	-	2b31b9a2066e31de95f44405d95447d40300b8aa
A	src/domain/reminders/notification-reconciliation.ts	-	1f7acc95c59a7c0df78c4d1bcbf6b4974134306e
A	src/domain/reminders/payment-reminder-preferences.ts	-	b9623e038561f4d3b7636697a745d96a4e6dfc6a
A	src/domain/reminders/payment-reminder.ts	-	ce73b9653e0e5fea32c0cc31ef81bddc4de0f40f
A	src/features/accounts/application/payment-reminder-service.ts	-	057e374e2acaa4c5cd460b5ff79bd0f9bd0a8ace
A	src/platform/reminders/device-reminder-context.ts	-	88c52f5002c63918c7fbe462ab0eff309678a3e9
A	src/platform/reminders/expo-payment-reminder-port.ts	-	dad17c7d3d7d0b66bee821f995dbcdf5f2db58a2
A	src/platform/reminders/native-payment-reminder-scheduler.ts	-	68c3ebbc07cadbfbf6f8d01f441f5f0a02f86be1
A	src/platform/reminders/payment-reminder-scheduler.ts	-	9d1739aaf6a230f24ebd3a7351e36fc34b396220
A	tests/data/device-reminder-context.test.ts	-	2fe049696df30c499e3c0c9cf79bb2e8668b96cb
A	tests/data/expo-payment-reminder-port.test.ts	-	a54e8df12a5a4b0feffcb40b28bdf09e15507146
A	tests/data/native-payment-reminder-scheduler.test.ts	-	8b9cadc104023f1273c4a819fb69671c2e4f56c7
A	tests/data/payment-reminder-repository.test.ts	-	880f56c083ddf81b3d4ca50f7c598fc9d7abd026
A	tests/data/payment-reminder-scheduler.test.ts	-	c9f4e2d8c6201f5c66780ee879b3183ccce568b0
A	tests/data/payment-reminder-service.test.ts	-	42caa9a3068883bc7bd8aba05f06fd7adbd513fa
A	tests/domain/notification-reconciliation.test.ts	-	f305c862bb4a7be4b903b9c0acad739b10134c2f
A	tests/domain/payment-reminder.test.ts	-	59e3c632bf6431e1e553cda4234fb2b021aa5c5a
```

### D2 — Deferred native diagnostic tooling (20 paths)

```tsv
op	path	base_blob	frozen_blob
A	.ai/tasks/2026-12-10-account-diagnostic-dual-abi.md	-	b2e5338518f7558743d45df9aea62133b405d78c
A	.ai/tasks/2026-12-10-account-diagnostic-reservation.md	-	013ccb361496309df26a59a3e2147518fff55edd
A	.ai/tasks/2026-12-11-account-native-close-failure-review.md	-	4ff7f7a70e4bfb246f2db7ca1966bfaedb984cc0
A	.ai/tasks/2026-12-11-account-native-process-interruption.md	-	eb6ac477e53e0f7761c132a96aa8a5278630b60e
A	.ai/tasks/2026-12-11-account-native-response-loss-build.md	-	96a80d853669bfae08547700b9749d9a7260f3d7
A	.ai/tasks/2026-12-11-account-native-response-loss-design.md	-	4898cb54635c538ae40b1695c751ad505aaace0b
A	.ai/tasks/2026-12-11-account-native-response-loss-implementation.md	-	a671de4d96093ddc42b0e99b10811de84fd8b1fe
A	.ai/tasks/2026-12-11-account-postcommit-interruption.md	-	fca64934b2613883c5b602bab18b4d16bebc020d
A	.github/workflows/native-response-loss-diagnostic-apk.yml	-	3ae69372f5e8f57507cdfe4c93c5e36354946985
A	.github/workflows/storage-diagnostic-apk.yml	-	afc0df18aff57c7448bf576a65190dddc516abab
A	scripts/native/apply-native-response-loss-patch.mjs	-	8989b9b050d4bcda68c128d85c2748fdbf7d33fd
A	scripts/native/native-response-loss-android.kt.txt	-	cf9b6219919d5a4b7ad83a9f3d189f7d11145a14
A	scripts/native/native-response-loss-entry.tsx.txt	-	368d0f8a855c250c9598454907f65ac3821f4f2f
A	scripts/native/prepare-native-response-loss-diagnostic.mjs	-	452366a2eadaa5f50267f7fc951fe8ddeed880dd
A	scripts/native/prepare-storage-diagnostic.mjs	-	4130d2ec73b4f5a54e272216208724ec24a86e41
A	scripts/native/storage-diagnostic-entry.tsx.txt	-	1248d7415a1b731cb09ab74e8ecaf3a200d4c7dc
A	scripts/native/verify-native-response-loss-build.mjs	-	5a128c36eac00ec314c78fb517c2543ec2f1c5b4
A	tests/preview/native-response-loss-build.test.mjs	-	0e8ae1218c8ce6e5ac26283bd9b36e57e061cb62
A	tests/preview/native-response-loss-prep.test.mjs	-	e6da0b3bfb9d1baf53a0a4ad5b4c4ea8f06f3ae1
A	tests/preview/storage-diagnostic-prep.test.mjs	-	c2b6007c732023dc30ddfa274646e17589e75977
```

## 5. Phase 2.3 first delivery preflight receipt (2026-12-11 IST)

See [focused Finance Domain Core preflight](2026-12-11-finance-delivery-preflight.md). All 90 original 01 fingerprints verified against pinned source/main; 47 source modules and 29 test files inspected, no missing literal import dependencies. Proposed unreferenced tree `5950c46a062fc6fbff39c2642034123e46f09b18` contains exactly 90 changed paths, 76 exact frozen source/test blobs, two exact modified policy docs, 12 added historical docs adapted with scope notes and 65 pinned evidence links. Candidate and frozen link paths verified, no missing path targets in the 14 docs. Main package/lockfile, 173 application paths and all protected files unchanged. Expected 263 new domain tests, 211 existing theme and 446 preview = 920 total; actual candidate build NOT RUN (no approved repository checkout, GitHub DNS unavailable in local container, declared toolchain unavailable). No branch created. Inventory and immutable source SHA unchanged; proposed tree can be reconstructed from the manifest and documented overrides. Next owner authorization and approved execution environment or explicit bounded draft-validation path before delivery publication; all merge gates remain.

## 6. Delivery 01 validation-only exception (2026-12-11 IST)

[Draft PR #37](https://github.com/im-tnyx/TK-Money/pull/37) created from verified main `6c855788e280bc59ebf131509cd1788fc3393d8c`; original extraction `dcc810fb52edc9a67a38070793a60636cc89f3a9` matches all 90 assigned paths. To run the actual domain suite in existing Preview CI, added one new validation-only file `tests/preview/finance-domain-regression.test.mjs` at `321b28524db9da75b600cb56a171cdf44f545fe1`. It is not part of the 461 original inventory, has no duplicate owner, and is assigned to delivery 01. Original 90 paths unchanged; 91 candidate paths, two commits, one intended squash. Preserve this test gate through later extractions; reconcile its retirement only when dedicated authorized CI runs the full suite. [Receipt](2026-12-11-finance-delivery-preflight.md#8-delivery-01-full-hosted-validation-2026-12-11-ist): exact-tree locked CI 211 theme + 447 preview (one bridge) + 263 nested domain PASS, both JS bundles and both required guards PASS. Advisory assessment, independent review and merge approval pending. No change to frozen original source, other ownership rows or protected workflows.

## 7. Delivery 01 squash receipt (2026-12-11 IST)

[PR #37](https://github.com/im-tnyx/TK-Money/pull/37) merged to main as one squash commit `ddb9f27523738620edf45d01fa0f0bff96c23301` from old main `6c855788e280bc59ebf131509cd1788fc3393d8c`; reviewed delivery HEAD `321b28524db9da75b600cb56a171cdf44f545fe1`, tree `00d8b97a78d67abc6b9b28a7e9605e06596bf8d9` exact match. Original 90 ownership paths plus one validation-only exception, total 91 paths. No change to the 461-original inventory or pinned source. [Merge and sync receipt](2026-12-11-finance-delivery-preflight.md#12-owner-authorized-squash-merge-and-post-merge-reconciliation-2026-12-11-ist). Both required guards PASS, owner temporary development-only risk acceptance/merge authorization recorded; no dependency or protection changes. Main post-merge checks and physical/local synchronization recorded separately. Next delivery must start at latest verified main and preserve the validation bridge until authorized dedicated CI replaces it. Reconcile shared docs and cross-layer tests to the delivered baseline; no Branch 02 ref yet.

### Delivery 01 final main checks

Exact main `ddb9f27523738620edf45d01fa0f0bff96c23301`: 921/921 executed cases, TypeScript, Expo compatibility, both JS exports, attribution fixtures/audit and SDK 58.0.0 Android/iOS Projects-card publication PASS. [Final evidence](2026-12-11-finance-delivery-preflight.md#13-final-post-merge-main-validation-2026-12-11-ist). Remote delivery verified; local sync, physical launch and Project #3 pending. Owner risk acceptance remains limited to the reviewed development delivery. Branch 02 preflight next; no delivery ref created.

## 8. Delivery 02 preflight receipt (2026-12-11 IST)

See [Shared Design System preflight](2026-12-11-shared-design-system-preflight.md). Latest main `ddb9f27523738620edf45d01fa0f0bff96c23301`, frozen `20428930fd8c8161a150db8ca1838a23587fa453`; all 49 original owner-02 paths verified against both exact trees (18 A/31 M), all inspected direct source relative imports have present targets. Ten known incompatible original preview assertions across three files and Account/Manage icon alignment require bounded reconciliation; final owner-04 mixed files are not copied wholesale. One future AccountGroupIcon documentation link needs adaptation. Expected 235 theme +447 preview +263 domain =945 cases before reconciliation, NOT executed. No ownership row changed, no new ref/candidate/PR; no dependency or protected change. Next explicitly scope compatibility hunks, prepare candidate, run actual CI and reassess SVG exposure/owner risk disposition and physical acceptance. Delivery 01 remains verified.

## 9. Delivery 02.1 candidate reconciliation (2026-12-11 IST)

Owner approved bounded compatibility exceptions. [Exact unpublished candidate receipt](2026-12-11-shared-design-system-preflight.md#delivery-021-compatibility-candidate-2026-12-11-ist), tree `60ca0febe0e8191a46c4bdbf1b2d040612e950d0`, base `ddb9f27523738620edf45d01fa0f0bff96c23301`. 57 paths = 49 original owner-02 + 8 existing owner-04 paths (seven tests + one icon line); 18 A/39 M. Original ownership rows and frozen source unchanged; reconcile later owner-04 against actual delivered main. This does not create a new delivery branch, PR or extra squash commit. Expected 947 executed cases, not executed. No ref publication or merge. SDK 58, package, lockfile and protected paths unchanged. Verify candidate before separately authorized publication.
