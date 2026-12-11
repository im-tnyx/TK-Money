# Phase 2.3: First finance delivery dependency and build-closure preflight

Date: 2026-12-11 IST.

| Field | Value |
| --- | --- |
| Status | Static preflight PASS; proposed tree prepared; actual locked build and delivery ref creation pending |
| Objective | Isolate the 90 original Finance Domain Core paths from the frozen integrated source without activating UI, storage or reminders |
| Implementation owner | ChatGPT (planning/preflight only) |
| Coordinating owner | Repository owner |
| Approval evidence | Owner requests Phase 2.3 following Step 08g and Phase 2.2; no branch creation or merge instruction yet |
| Proposed branch / base | `feat/finance-domain-core` / `6c855788e280bc59ebf131509cd1788fc3393d8c` |
| Frozen implementation | `20428930fd8c8161a150db8ca1838a23587fa453` |
| Integration planning parent | `a64b5deb52c41a987c5ae69c562a1892b77c927d` |
| Proposed candidate Git tree | `5950c46a062fc6fbff39c2642034123e46f09b18` (unreferenced tree; not a tested commit or published branch) |
| Tracking | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31), [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) open |
| Project #3 | PENDING_SYNC; canonical item unavailable through connector, no metadata write; delivery validation pending, overall integrity/production/merge blockers preserved |

## 1. Required context and exact ref verification

Follow [AGENTS.md](../../AGENTS.md), [Phase 2.2 file ownership manifest](2026-12-11-account-delivery-manifest.md), [finance policy](../core/finance.md) and [protected-file policy](../../docs/commit-attribution-guard.md). Verified live PR #31 remains open draft, integration HEAD `a64b5deb52c41a987c5ae69c562a1892b77c927d`, 294 commits before this planning update, main `6c855788e280bc59ebf131509cd1788fc3393d8c`. Compare original frozen implementation with main: merge base exactly main, ahead 293 and behind 0. Complete base/frozen trees and all 90 original owner-01 blob fingerprints verified; no mismatch. No nested AGENTS. Proposed delivery branch did not exist when checked. Existing main current-task pointer retains previously delivered work and awaiting-approval scope; do not copy the integration tracker over it.

[Main baseline Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48589015032/job/149303396470) passed 211 theme + 446 preview = 657 tests and both JS bundles. [Integration documentation checkpoint Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48779881128/job/149965226119) passed 287 theme + 287 finance + 902 data + 570 preview = 2046 tests, both JS bundles; no fail/cancel/skip test bodies. Frozen source already has its exact 2046 PASS evidence in the manifest. These are historical exact-head results, not a run against the extracted tree. Existing separate main Android QA APK failure and EAS selector failure are not attributed to the proposed tree; no native build claim. Six moderate npm vulnerabilities reported on both main and integration; advisory identities and applicability not independently established. Required attribution PASS and required integrity FAIL on integration; active rulesets 28285552 and 28328823 require checks from App 5032971. No independent approval available; prior PR review COMMENTED only.

## 2. Static extraction verification

- Scope: 47 `src/domain/` modules (all non-reminder), 29 `tests/domain/` files, 14 policy/history documents. 88 additions, two modifications, no deletion. All source/test files (76) and two modified documents use exact frozen blobs; 12 added documents adapted only for delivery status context and links.
- Inspected all 47 source and 29 test files using exact source refs and blob verification. Literal relative imports resolve within owner 01; test external imports are Node built-ins (`node:test`, `node:assert/strict`). No observed dependency on React/React Native, Expo, SQLite, platform, application/controller, reminder or later owner modules. No detected computed import/require or dynamic evaluation in the inspected source files. Static source scan, not a TypeScript compiler or runtime module graph proof.
- Main has no existing `src/domain/` or `tests/domain/` files. Both modified documents match their recorded original base. Main strict tsconfig extends Expo config; declared Node ^24.3.0, TypeScript ~6.0.3, tsx ^4.23.15. No package, lockfile or toolchain change needed for this slice. Existing preview design-system and dumb-screen guards scan UI/feature roots, not the new pure domain path. Existing test files and callers remain unchanged.
- Prepared proposed tree `5950c46a062fc6fbff39c2642034123e46f09b18` by applying only owner-01 entries to original main tree `9f55ae53da19f1d4bd734418cc7f49f27a874ce9`. Compared complete trees by path, mode and blob SHA: exactly 90 changed paths and 465 resulting leaf paths; all 173 pre-existing application paths unchanged; package.json, package-lock.json, tsconfig.json unchanged; no protected path, deferred reminder module or native activation present. No branch ref/PR/merge or source baseline change. This is an unreferenced Git tree, subject to object retention; reconstruct from the pinned manifest if necessary.

## 3. Documentation adaptations and link verification

The original 14 docs contain 60 distinct per-document missing relative targets at this partial delivery stage (65 link occurrences across 9 documents). All target files exist at the frozen source. Adapt 12 newly added historical docs with one delivery scope note after H1; preserve original policy, decisions and history, and replace only missing relative link occurrences with the corresponding pinned GitHub blob URL at `20428930fd8c8161a150db8ca1838a23587fa453`, retaining fragments. Do not promote historical statuses or later-stage storage/UI outcomes to branch acceptance. Keep the two modified docs unchanged from frozen source. Re-read all 14 candidate blobs: 103 remaining relative link occurrences resolve to a candidate path; 65 rewritten pinned link occurrences resolve to a frozen source path; zero missing path targets. Fragment anchors and arbitrary external URL availability are not independently verified. Existing main docs are not rewritten.

| Adapted original path | Candidate blob SHA | Rewritten links |
| --- | --- | ---: |
| `.ai/tasks/2026-12-07-finance-domain-foundation.md` | `eb4896303588592a31a4164fc7bee3aafcb3e624` | 4 |
| `.ai/tasks/2026-12-09-credit-card-domain.md` | `b55c68ec3af63f0c5e080c69ed13c3399f46eb68` | 2 |
| `.ai/tasks/2026-12-09-investment-domain.md` | `eef8730ae80dd2a9bc681f86acc3185126d07b03` | 1 |
| `.ai/tasks/2026-12-09-loan-domain.md` | `d9c32e7a403923bd657722903368128771074338` | 0 |
| `.ai/tasks/2026-12-09-wallet-domain.md` | `1f3472d95b45b4d8c9e99567198bb0827d5a094c` | 0 |
| `docs/architecture/ACCOUNT-AMOUNT-POLICY.md` | `257d529b7c64d62c1ec6dbb99fc535f6b07b245d` | 3 |
| `docs/architecture/CREDIT-CARD-DOMAIN.md` | `19107376b1bac2690f207500328631870672fa12` | 31 |
| `docs/architecture/FINANCE-DOMAIN.md` | `927c4e9c2b71c92bbf9cbfdfa8224ce7f3f235b1` | 2 |
| `docs/architecture/INVESTMENT-DOMAIN.md` | `cea676e271d898b44eaee56bc25360f0927eefd5` | 11 |
| `docs/architecture/LOAN-ADVANCED-ROADMAP.md` | `48a6d47f2ec33f18a0023c97735bb20c927417f1` | 0 |
| `docs/architecture/LOAN-DOMAIN.md` | `74739179c24e0b87c5a0c78072b97d5dec7ffca3` | 4 |
| `docs/architecture/WALLET-DOMAIN.md` | `11c0e12b9d03be7b8dad2a1db0137b9776fc2563` | 7 |

Reconstruction: take the 90 owner-01 rows and apply the 12 candidate blob overrides above; if Git objects are no longer available, reapply the following scope note after H1 in those 12 added documents and replace absent relative file links using the frozen source path (preserve existing relative paths in candidate and fragments). Revalidate live main and resulting tree; do not overwrite subsequent main changes.

> **Delivery scope note (proposed Branch 01):** This document preserves the approved domain policy and historical PR #31 design/implementation evidence. Branch 01 delivers only pure finance domain code and its tests. References to storage, application/UI integration, native activation and later-stage results are historical or future-scope evidence, not capabilities delivered or acceptance verified by this branch. References to files not yet delivered point to the frozen source for traceability. Production and further financial behavior remain separately gated.

## 4. Exact expected test scope

Static counts of test declarations in the 29 exact domain test files:

| Test file under tests/domain | Expected tests |
| --- | ---: |
| `account.test.ts` | 12 |
| `amount-calculator.test.ts` | 5 |
| `balance.test.ts` | 10 |
| `bank-create-codec.test.ts` | 6 |
| `bank-create.test.ts` | 8 |
| `bank-lifecycle-codec.test.ts` | 3 |
| `bank-lifecycle.test.ts` | 9 |
| `basic-investment-create-codec.test.ts` | 12 |
| `basic-investment-opening.test.ts` | 11 |
| `basic-loan-amortization.test.ts` | 13 |
| `basic-loan-create-codec.test.ts` | 13 |
| `basic-loan-opening.test.ts` | 12 |
| `basic-loan-statement.test.ts` | 12 |
| `card-opening-history.test.ts` | 8 |
| `credit-card-billing-cycle.test.ts` | 3 |
| `credit-card-create-codec.test.ts` | 9 |
| `credit-card-create.test.ts` | 11 |
| `credit-card-limit-usage.test.ts` | 3 |
| `credit-card-outstanding-codec.test.ts` | 9 |
| `integration.test.ts` | 6 |
| `investment-entered-terms.test.ts` | 6 |
| `investment-opening-history.test.ts` | 5 |
| `ledger.test.ts` | 13 |
| `loan-entered-terms.test.ts` | 7 |
| `money.test.ts` | 12 |
| `opening.test.ts` | 9 |
| `reversal.test.ts` | 15 |
| `transfer.test.ts` | 13 |
| `wallet-create-codec.test.ts` | 8 |
| Total | 263 |

Two deferred reminder test files contain 12 declarations each (24 total); 263 + 24 reconciles to the frozen 287 executed domain tests. Expected stage total 920 (211 existing theme + 446 existing preview + 263 domain), subject to actual runner discovery. No data suite introduced by this scope. Do not delete or skip existing tests. Main Mobile CI does not invoke domain tests; it currently lacks the test:domain npm script. Run the installed tsx directly, not a package download or protected CI edit. Full frozen CI is supporting evidence, not extracted-candidate acceptance.

## 5. Required execution gates before delivery

Actual checkout/build is NOT RUN: current container has no repository working tree, GitHub DNS resolution failed for read-only git ls-remote, Node v22.16.0 and TypeScript 5.8.3 do not satisfy declared project versions; no approved remote shell/runner available through current connector. Do not substitute a simulated runner or claim 920/920 PASS. Independent review unavailable. Literal git diff --check, exact candidate locked npm install, Expo compatibility, typecheck, 263-domain test suite, existing theme/preview suites and Android/iOS JS bundles all pending on an approved exact candidate checkout.

After re-verifying live base and owner approval, use an isolated worktree with the exact candidate tree and declared toolchain. Required commands:

```sh
git diff --check
npm ci
npx --no-install expo install --check
npm run typecheck
npx --no-install tsx --test tests/domain/*.test.ts
npm run test:theme
npm run preview:test
npx --no-install expo export --platform android --platform ios
```

Assess existing moderate advisories and record disposition; no force audit fix. Verify protected-file integrity and attribution results for the exact delivery head (both required App-owned checks must PASS for this non-protected scope). A clean protected-path inventory is not an actual guard result. Use an approved Codespace or owner-local checkout for the missing validation; no credentials or protection workaround. If only hosted draft-PR validation is available, obtain explicit owner authorization for that bounded publication/validation path without changing protected workflows or claiming a pre-publication build. No merge until applicable checks, independent review and action-specific owner approval. No physical repeat of Account Saves required for pure domain extraction; actual app behavior remains unchanged by source scope, and any later relevant device verification remains in the owning branch.

## 6. Handoff

Owner-01 original scope remains 90 paths, no reassignment. Freeze source `20428930fd8c8161a150db8ca1838a23587fa453` unchanged. Planning changes allowed only in this new brief, manifest receipt and integration checkpoint trackers. No changes to application, domain, storage, UI, dependencies, protected workflows, retained data, production or native APK. Issue #9 stays open; Project #3 PENDING_SYNC (connector has no canonical item capability). Next: owner authorization and approved exact-candidate validation environment for the first Finance Domain Core delivery branch; create no branch until the applicable pre-publication gate is met or an explicit bounded draft-validation path is authorized. Do not merge the full integration PR.

## 7. Delivery 01 publication and validation handoff (2026-12-11 IST)

Owner's continuation instruction after Phase 2.3 authorizes the stated first delivery branch and bounded Draft PR validation, not merge. Re-verified integration HEAD `1dbe0e531544dae8a818cbee087642b9ca302553`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, frozen source `20428930fd8c8161a150db8ca1838a23587fa453`, all 90 owner-01 entries and prepared tree `5950c46a062fc6fbff39c2642034123e46f09b18`. Created one commit `dcc810fb52edc9a67a38070793a60636cc89f3a9` with sole parent the live main SHA; created only `feat/finance-domain-core` and [Draft PR #37](https://github.com/im-tnyx/TK-Money/pull/37) targeting main. Verified branch and PR refs and exact filename inventory: one commit, 90 paths, 88 added/2 modified/0 deleted, all 76 source/test blobs exact frozen match. No package, existing app, protected workflow or deferred scope changes. Existing Draft PR #31 retained; main unchanged. No QA branch, APK, EAS dispatch, production activation or merge.

Hosted validation [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48783547159) and [trusted guard runner](https://github.com/im-tnyx/TK-Money/actions/runs/48783547158) in progress at first exact-head observation; attribution fixtures run 48783547088; Android candidate checkpoint/build skipped (branch not opted in). Main Mobile CI runs only existing 211 theme + 446 preview tests, TypeScript, Expo compatibility and both JS bundles; 263 domain tests still require separate declared-toolchain execution on the exact candidate. Local environment rechecked: no repository checkout, GitHub DNS unavailable, Node v22.16.0 versus required ^24.3.0. No actual pre-publication locked build; bounded Draft validation explicitly selected. Required App-owned attribution/integrity checks (5032971), actual domain suite, advisory disposition and independent review remain pending until verified. Issue #9 open; Project #3 PENDING_SYNC, no metadata write. Next: verify PR #37 exact-head CI and both required guards, obtain actual domain test execution evidence, review and separately authorize squash merge. Do not create Branch 02 before Branch 01 merge and main verification.

## 8. Delivery 01 full hosted validation (2026-12-11 IST)

Owner requested the next validation step. Initial PR #37 HEAD `dcc810fb52edc9a67a38070793a60636cc89f3a9` passed 211 theme + 446 preview = 657/657, TypeScript, Expo dependency compatibility, Android/iOS JS exports and both required App 5032971 guards. Domain tests were not invoked by existing mobile.yml. Local checkout unavailable, GitHub DNS unavailable, Node v22.16.0 instead of declared Node 24. No locked local execution or independent approval claimed. Dependabot alert API is unavailable through the connector; six moderate npm advisories appear on both main and delivery, exact identities/applicability not established. No package or lockfile change.

To complete actual hosted domain execution without protected workflow or dependency changes, added exactly one transparent validation-only path `tests/preview/finance-domain-regression.test.mjs` on existing Draft PR #37. It discovers the domain .test.ts files, invokes the installed tsx loader under the existing Node test runner with bounded timeout/output, fails on nonzero exit, missing/incomplete totals, skipped/cancelled/TODO, and reports actual TAP totals. Local synthetic runner-contract fixture verified pass/fail/skip scenarios using Node 22 native TypeScript stripping and a fixture loader, not the repository suite. Exact runner blob `5a9886252bdee8df3f58dfde703a68e2114b0e2f`. Commit `321b28524db9da75b600cb56a171cdf44f545fe1`, parent `dcc810fb52edc9a67a38070793a60636cc89f3a9`, candidate tree `00d8b97a78d67abc6b9b28a7e9605e06596bf8d9`. All original 90 assigned paths, including 76 domain/test blobs, unchanged; one additional validation-only path (39 lines), two commits, 91 PR paths. This is a documented new path outside the 461-original ownership inventory. Retain the bridge until dedicated authorized CI owns the domain gate, then reconcile to avoid redundant execution. No test skipped or existing suite weakened. No protected path changes, package/lockfile/tsconfig/.nvmrc change, APK or activation. Squash still targets one main commit.

[Hosted exact-tree CI](https://github.com/im-tnyx/TK-Money/actions/runs/48784431727/job/149980991781) run 48784431727 completed successfully on declared Node v24.22.3. The workflow checked out synthetic merge `4d19f0b3f97912003af6663dec0aeef50ddf5449` with parents main `6c855788e280bc59ebf131509cd1788fc3393d8c` and HEAD `321b28524db9da75b600cb56a171cdf44f545fe1`; its tree SHA exactly matches the delivery candidate. Locked install, Expo SDK compatibility, TypeScript and both JS exports PASS. Theme 211/211; preview 447/447 (includes one bridge test); actual nested Finance Domain suite 29 files, 263/263 pass, 0 failed/cancelled/skipped/TODO, observed 2026-12-11T12:40:16Z. Original 920 tests plus one bridge = 921 executed test cases across the outer and nested runners; do not add 263 twice. [Required attribution](https://github.com/im-tnyx/TK-Money/runs/149981384502) and [required integrity](https://github.com/im-tnyx/TK-Money/runs/149981396743) PASS from App 5032971; fixture job 149980992468 PASS. Main publication and Android candidate APK skipped. PR body edit triggered a separate skipped mobile job and guard recheck; the successful source-validation run above is the applicable executed evidence. Six moderate dependency advisories remain; lockfile matches main exactly, advisory identity endpoint unavailable. Independent review unavailable, no formal approval. Self-review checked scope, runner fail-closed behavior, unchanged domain/test fingerprints and selected money/ledger/card/loan code. Project #3 PENDING_SYNC, Issue #9 open. No merge authorization, no production or retained-data work. Next: advisory disposition and independent review, then separate owner-authorized squash merge of PR #37. Verify live base/head/guards again before any merge. Branch 02 only after verified main delivery.

## 9. Independent review receipt and merge readiness (2026-12-11 IST)

Owner supplied `PR-37-security-review.md` dated 2026-12-11 IST (uploaded report SHA-256 `c519c5b4c9d2e175a6378dea5b73300c410285bb3dd152deae42d1f7dde96b97`). Reviewed exact HEAD `321b28524db9da75b600cb56a171cdf44f545fe1` and base `6c855788e280bc59ebf131509cd1788fc3393d8c`. Report states independent code review in a separate session, not a formal GitHub approval. All 47 domain modules and the bridge reviewed; 77 executable source/test file blobs matched an extracted snapshot. No confirmed blocking security or correctness defect within reviewed pure-domain scope. Reported local Windows Node 24.24.0 execution of 263/263 domain cases PASS, zero failure/skip/cancel/TODO, using native TypeScript stripping with extension-resolution hook. No complete local Git checkout, locked install, typecheck/export rerun or git diff --check claimed by reviewer. Report explicitly excludes production clearance, authoritative storage/history completeness, concurrent writes/durable replay, physical device acceptance, encryption and authentication. Receipt is based on supplied evidence; coordinating session has not independently reproduced the local run or submitted reviewer approval.

Live reconciliation (2026-12-11T12:50:35Z): [Draft PR #37](https://github.com/im-tnyx/TK-Money/pull/37) open, reviewed HEAD and main unchanged, two commits, 91 paths (47 domain modules, 29 domain test files, one bridge, 14 docs). Complete trees confirm package.json and package-lock.json identical to main, no protected workflow changes, no merge conflict (GitHub reports mergeable=true/clean), squash enabled. [Hosted CI](https://github.com/im-tnyx/TK-Money/actions/runs/48784431727/job/149980991781) success on candidate-equivalent tree, 263 domain + 211 theme + 447 preview including bridge = 921 executed cases; TypeScript, Expo compatibility, both JS exports PASS. Both active required App 5032971 checks verified green: [attribution](https://github.com/im-tnyx/TK-Money/runs/149983256307) and [integrity](https://github.com/im-tnyx/TK-Money/runs/149983266736). Current main ruleset requires zero numerical approving reviews, code-owner review when applicable and resolved review threads; no CODEOWNERS file in base tree, no recorded review submissions or unresolved threads observed. This is not a formal approval or guarantee that later GitHub merge prerequisites will remain unchanged. PR remains Draft.

Remaining merge assessment gate: six existing moderate npm vulnerabilities, confirmed present in main and candidate logs; no new dependency delta. Exact package/advisory IDs, vulnerable paths, runtime reachability and fix applicability not supplied. Connector rejects Dependabot alert endpoint; this session has no repository checkout, Node v22.16.0/npm 10.9.2, and both GitHub/registry.npmjs.org DNS lookups failed. No actual advisory-level audit performed; do not call advisories harmless/resolved. Obtain `npm audit --json` output from clean exact PR #37 checkout with declared Node 24 toolchain, optionally `npm audit --omit=dev --json` for runtime subset, then record affected packages, advisory IDs, ranges, direct/transitive paths, reachability and remediation/disposition. Do not run automatic/forced audit fix or change shared dependencies under this review scope. Any required dependency change or explicit acceptance of inherited risk needs separate owner decision. Issue #9 remains open; canonical Project #3 item/status inaccessible, PENDING_SYNC with overall remaining gates blocked; no metadata write. Next: advisory triage and documented disposition, then separate explicit owner authorization for Ready-for-review/squash merge as applicable, reverify live refs/checks and final squash message. No merge, new branch, APK, workflow or production activation. Frozen source remains `20428930fd8c8161a150db8ca1838a23587fa453`.

## 10. Dependency advisory triage (2026-12-11 IST)

Owner supplied read-only Windows audit reports after cloning `feat/finance-domain-core` into a temporary directory and verifying HEAD `321b28524db9da75b600cb56a171cdf44f545fe1`. Commands: `npm audit --package-lock-only --json` and the same with `--omit=dev`. Both reports (`PR-37-audit-full.json`, `PR-37-audit-production.json`) parsed as audit report version 2, byte-identical SHA-256 `7bc829e7683dc74d664bb3e57a23cf4b654184cbbed04ac1ab9aa133e7a514d5`. No actual audit rerun in the coordinating session; evidence is owner-supplied. Exact report package counts: 6 moderate, 0 critical/high/low/info, 608 metadata dependency entries (not directly comparable to platform-specific installed/audited count 563 from CI). Six affected package entries consist of two vulnerable transitive packages and four propagation entries, with five distinct underlying advisories. Same production-filtered findings do not prove mobile-runtime reachability. Main and PR share identical package and lockfile blobs; lockfile `c0756ea9bb0b34722e01f1af733374d2bcc7c517`. No introduced dependency delta; earlier main CI and current PR CI both report six moderate package findings. Current head/base unchanged.

Exact locked dependency paths:
- expo 58.1.2 -> @expo/fingerprint 0.22.0 -> minimatch 10.2.6 (parent constraint ^10.2.6). Expo and fingerprint are propagated entries.
- react-native-svg 15.16.0 -> css-select 5.2.2 -> css-what 6.2.2 (constraints ^5.1.0 and ^6.1.0). react-native-svg and css-select are propagated entries.

| Advisory | Underlying issue / assessment | Fixed version boundary for this advisory |
| --- | --- | --- |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | minimatch glob amplification DoS. Earlier repository foundation triage records Node tooling use, default optimization level 1 and bounded negative/positive reachability check for optimization >=2; same fingerprint/minimatch versions now locked. Historical evidence, not a fresh installed-library instrumentation result. Public advisory metadata confirms CVE-2026-118764 and moderate severity; npm report has no numerical CVSS vector for this entry. | 11.0.1 |
| [GHSA-c859-jr93-m5j4](https://osv.dev/vulnerability/GHSA-c859-jr93-m5j4) | minimatch.escape literal-matching mismatch, CVE-2026-140006, CVSS 5.4. No direct app-source use identified in bounded review; effect depends on consumer call path and untrusted inputs. Transitive escape call reachability not fully verified. | 11.0.8 |
| [GHSA-4x64-245j-54h4](https://osv.dev/vulnerability/GHSA-4x64-245j-54h4) | css-what CSS selector scope/injection, CVE-2026-141401, CVSS 5.3. Requires affected consumer processing/serialization of untrusted selectors. Current inspected icon renderer uses pinned path data and native Svg/Path, not arbitrary imported stylesheet content. | 8.1.0 |
| [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942) | css-what deeply nested selector parse stack exhaustion, CVSS 5.3. No relevant untrusted selector input identified in inspected renderer. | 8.1.0 |
| [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff) | css-what deeply nested AST serialization stack exhaustion, CVSS 5.3. No relevant untrusted selector/AST input identified in inspected renderer. | 8.1.0 |

Ranges and IDs from supplied npm reports, cross-checked public indexed advisory/OSV results where accessible; direct GitHub advisory pages unavailable in this session. The fixed boundaries are for these specific advisories, not a claim that any version is globally vulnerability-free or compatible with this SDK. Historical [foundation triage](../archive/2026/2026-11-29-expo-foundation.md#ready-for-review-and-dependency-triage--2026-11-29) and exact-head [MaterialGlyph](../../src/shared/ui/material-glyph.tsx) / [MaterialTabIcon](../../src/shared/ui/material-tab-icon.tsx) plus [app config](../../app.config.js) and shared asset documentation support a bounded low-exposure assessment in the current pure-domain delivery. Default-branch search found no direct SvgXml/SvgUri/SvgCss or application fingerprint/minimatch import; it is not an exhaustive exact-head bundle/call-graph analysis. The PR introduces no live account posting, external SVG/CSS parsing, or glob processing. Full installed transitive reachability and native runtime coverage not established. No exploit testing, new source scan or production clearance claimed.

Remediation decision proposal (awaiting explicit owner acceptance): do not run npm audit fix --force; its suggested fixes downgrade Expo to 52.0.49 and react-native-svg to 10.0.0, outside this SDK 58 supported setup. Both root-package patched boundaries (minimatch >=11.0.8 and css-what >=8.1.0 for these reported advisories) exceed current parent declared major ranges. No blind transitive overrides or dependency changes in pure-domain PR #37. Keep SDK-compatible graph for this development-only delivery only if owner explicitly accepts the inherited residual risk. Track dedicated dependency remediation, seek supported upstream releases/backports or validate a narrowly scoped compatible change, with a fresh full/non-dev audit, lockfile review, Expo compatibility, full tests, both bundles and applicable physical/native regression checks. Reassess before Shared Design System or build/fingerprint changes that increase exposure, and require a documented resolution or separately approved security disposition before production. Do not enable untrusted SVG/CSS ingestion or user-supplied glob rules without a fresh threat assessment. This is a completed advisory classification and preliminary reachability/remediation assessment, not patched findings or accepted risk. No newly confirmed PR-specific blocking defect; final merge readiness conditional on owner residual-risk disposition and separate explicit squash merge authorization.

Verified both required App 5032971 checks remain PASS and existing exact-tree 921 test evidence remains valid, PR #37 Draft. Project #3 PENDING_SYNC (canonical item unavailable), Issue #9 open. No dependency, source, protected workflow, branch or merge action authorized by upload. Next: owner disposition of the identified inherited advisories and separate merge authorization, then live ref/check verification and squash; preserve original delivery sequence. If owner declines temporary risk, stop and plan compatible remediation first.

## 11. Owner SDK retention and Ready for Review (2026-12-11 IST)

Owner explicitly directs retention of Expo SDK 58 with no downgrade because the mobile Expo Go client is SDK 58, and authorizes PR #37 Ready for Review. This approves keeping the existing compatible graph for the review stage (expo 58.1.2, react-native 0.88.2, react-native-svg 15.16.0), not blanket dependency safety, final inherited-risk acceptance for merge, production clearance, or merge authorization. No npm audit fix --force or unvalidated overrides. Five underlying advisories / six moderate inherited package entries remain open; compatible remediation and fresh exposure assessment are separate work. Before merge obtain explicit residual-risk disposition for the bounded development delivery and separate action-specific squash merge authorization.

Pre-transition live check: exact delivery HEAD `321b28524db9da75b600cb56a171cdf44f545fe1`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, open Draft, two commits and 91 paths, no merge conflict, no GitHub review submissions or review threads. Existing exact-tree Mobile CI run 48784431727 passed 921 executed tests, TypeScript, Expo compatibility and both JS exports; latest required App 5032971 attribution check 149997546956 and integrity check 149997557510 PASS. Metadata-only edited-event skipped mobile jobs do not supersede executed source-validation evidence. Verified trusted base workflow triggers: ready_for_review rechecks required guard, not Android candidate or manually dispatched EAS/Codespaces publication. Marked [PR #37](https://github.com/im-tnyx/TK-Money/pull/37) Ready for Review at GitHub updated_at 2026-12-11T13:13:05Z; readback draft=false, open, merged=false, exact same HEAD/base and scope. This is a PR metadata transition only; no source, dependency, workflow, ref or native changes. No formal approval submitted by this session. Owner review report remains valid for unchanged head. Reverify required guards after metadata-triggered recheck before any merge. Project #3 PENDING_SYNC, canonical item unavailable, Issue #9 open. Proposed delivery review state In Review with merge prerequisites explicitly pending; overall Account task remains Blocked for outstanding applicable gates. No Project write, merge, branch 02 creation, APK or production activation. Next final guard recheck, owner residual-risk disposition and separate explicit squash merge approval; actual main push can publish Expo Go Projects card per existing workflow and requires the authorized merge.
