# Codespaces SSH context diagnosis

## Verified delivery archive checkpoint (2026-12-10 IST)

**Delivery: MERGED / CI PASS. Production acceptance: BLOCKED / OPEN.** This is the completed implementation slice, not closure of the canonical runtime task. The repository owner requested this delivery archive in Draft [PR #36](https://github.com/im-tnyx/TK-Money/pull/36).

| Receipt | Verified value |
| --- | --- |
| Delivery PR | [#25](https://github.com/im-tnyx/TK-Money/pull/25) |
| Source head | `1fe69b8b20aa168e3883b5d0a2ce2412e5748bf2` |
| Main squash SHA | [`acdfa77d974f0cf9126f1eb931db1072cb840eaf`](https://github.com/im-tnyx/TK-Money/commit/acdfa77d974f0cf9126f1eb931db1072cb840eaf) |
| Merge time (UTC) | 2026-12-06T09:19:52Z |
| Changed paths | [6](https://github.com/im-tnyx/TK-Money/pull/25/files) |
| Post-merge mobile CI | [47632528177](https://github.com/im-tnyx/TK-Money/actions/runs/47632528177) PASS |
| Post-merge fixtures | [47632528078](https://github.com/im-tnyx/TK-Money/actions/runs/47632528078) PASS |
| Post-merge attribution audit | [47632528297](https://github.com/im-tnyx/TK-Money/actions/runs/47632528297) PASS |
| Canonical ongoing runtime tracker | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), open; [PR #26](https://github.com/im-tnyx/TK-Money/pull/26), separate blocked implementation |
| Project #3 sync | PENDING_SYNC for fresh direct board read; preserve last recorded Blocked and all other fields; no card mutation or duplicate |
| Local sync | PENDING_SYNC; connector-only, no local checkout or private Codespace terminal |

Bounded manual main-only diagnostic, canonical report validation, local process-group cleanup and queue authorization were delivered. PR #25 records explicit owner authorization for the exact reviewed head and existing integrity-only exception; the genuine pre-merge attribution PASS/integrity FAIL remains recorded, with no independently retrieved per-rule exception audit. Diagnostic receipt/boolean metadata is not trusted identity provenance, effective token scope or a complete production repair. The later login-context candidate in PR #26 is separate and not delivered. Actual provider startup provenance, credential isolation, supported no-wake transport and complete Live acceptance remain open.

Retain open production and device acceptance in the [Expo/Codespaces validation follow-up](../../tasks/2026-11-29-expo-validation-follow-up.md), with the active PR #26 brief at [inspected HEAD 3c275f1](https://github.com/im-tnyx/TK-Money/blob/3c275f10e82850e1ffd33cca7ba6e2dfaf45f614/.ai/tasks/2026-12-06-codespaces-ssh-login-context.md). No new implementation, provider operation, Environment/credential change, protection change, merge, issue closure or Project write is authorized by this relocation. Review the actual latest PR #26 and Issue #7 before resuming that work. Historical original task at [pre-archive main](https://github.com/im-tnyx/TK-Money/blob/6c855788e280bc59ebf131509cd1788fc3393d8c/.ai/tasks/2026-12-06-codespaces-ssh-context.md).

## Historical task brief and implementation checkpoints

**Preserved history.** The original status table, pending CI/review statements, old branch refs, approval limits, commands and handoffs below describe their then-current checkpoints, not instructions to reopen or repeat the merged delivery. The verified archive checkpoint and active follow-up above supersede stale delivery status; all unverified acceptance and residual risks remain open unless separately evidenced. Relative documentation links have been rebased for the new directory.

| Field | Value |
| --- | --- |
| Status | In progress — diagnostic implementation authorized; production Live Preview blocked |
| Objective | Obtain a bounded, redacted report from the actual non-interactive GitHub Actions SSH process before choosing an identity-initialization correction |
| Implementation owner | ChatGPT, GitHub-connected Cloud session; sole writer for this slice |
| Coordinating owner | Repository owner |
| Approval evidence | Owner approved the separate diagnostic branch/PR plan and instructed "next go with task and agent.md follow" on 2026-12-06 |
| Branch / base SHA | `fix/codespaces-ssh-context` / `c6dd6acdab791fae2cab802017e395bf4a55fd74` |
| Last implementation commit | Previous verified candidate `03e57b1045dfa8669ab6e7b95bc98d88063ae74c`; review remediation in this revision; exact new HEAD recorded in PR after publication |
| PR | [Draft #25](https://github.com/im-tnyx/TK-Money/pull/25) |
| Tracking Issue / Project item | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), canonical; no new issue or duplicate card |
| Project status / metadata | Issue #7 records owner-side live verification: Blocked, P0, Foundation, Task, milestone v0.1.0. Issue #21 remains In Progress. |
| Project sync | Prior VERIFIED recorded in Issue #7 on 2026-12-06 after PR #24 merge and PR #22 integration; current live board read unavailable here (PENDING_SYNC). Intended unchanged Blocked; no Project write. |

## Required context

- [AGENTS.md](../../../AGENTS.md), [.ai/current.md](../../current.md), [.ai/README.md](../../README.md), [task template](../../tasks/TEMPLATE.md), [Project guide](../../../.github/PROJECTS.md), [review guide](../../../.github/REVIEW_GUIDE.md), [preview runbook](../../../docs/EXPO-PREVIEW.md).
- [Merged PR #24 recovery brief](2026-12-06-production-preview-runtime.md) and [preview reliability brief](2026-12-05-codespaces-preview-reliability.md). The main current pointer has historical PR #19 text; live refs supersede it. Preserve the shared pointer and Currency branch, which has its own active brief.
- Trusted main [preview workflow](../../../.github/workflows/expo-pr-preview.yml), [dedicated identity verifier](../../../.github/scripts/codespaces/verify-pr-preview-codespace.mjs), [active controller](../../../.github/scripts/codespaces/active-preview-session.mjs), [devcontainer](../../../.devcontainer/devcontainer.json), [guard integrity rules](../../../scripts/attribution-guard/check_guard_integrity.sh). Only root AGENTS.md exists in the complete verified tree.

## Verified evidence

- Main is the owner-squashed PR #24, `c6dd6acdab791fae2cab802017e395bf4a55fd74`; 730 tests/fixtures, both platform exports, post-merge attribution and SDK Projects-card publication passed. PR #22 is open Draft, integrated head `d2ed1cc619421daaad8bd0031d2020e901ec1856`; 767 tests/fixtures, both required App 5032971 guards and both platform exports passed.
- [Draft OTA 47627700875](https://github.com/im-tnyx/TK-Money/actions/runs/47627700875) passed real publication and isolation checks, owner reported receipt on mobile. Do not modify EAS or claim both-platform device acceptance.
- [Live 47628092848](https://github.com/im-tnyx/TK-Money/actions/runs/47628092848), job 146014115375: approved source, API name/ID/repository/owner/display label, start/availability passed. Controller disarm failed at 08:29:34 UTC with `ACTIVE_CODESPACE_NAME_MISSING`. Earlier context predicates passed; workspace and observer-local authentication not reached. No source sync, Metro startup or observer activation.
- Owner-reported dedicated interactive terminal: metadata path /workspaces/.codespaces/shared/environment-variables.json regular, name present/matches, terminal name matches, uid 1000, mode 0646 (other-write). /etc/environment regular root-owned, not group/other-writable, no name entry. /etc/bash.bashrc and /etc/profile.d/codespaces.sh root-owned/not group/other-writable, no direct name or metadata-path reference. These observations do not establish a trusted identity source. A nested self-SSH attempt timed out waiting for Live Share, without a remote report.
- No authenticated remote shell or Actions dispatch capability in this connector. Local Git working tree unavailable. Do not repeatedly ask for interactive probes or infer the actual SSH token context.

## Scope and decisions

- Separate manual-only diagnostic workflow, not a new operation in the functioning preview workflow. Use existing `tk-money-codespaces-trusted` Environment, owner/repo/main/first-attempt checks, read-only contents permission, same top-level live/stop session-control concurrency group, trusted SHA checkout without persisted credential. Use existing named secret and two identity variables only in diagnostic step.
- Reuse existing API identity verifier, validate exact expected name/ID and exclude editing Codespace before query; only attempt SSH when API state is Available. Revalidate API identity and availability after successful probe. Never explicitly start or stop a Codespace. GitHub CLI SSH can establish infrastructure and can race a state change; this is no deliberate wake guarantee, not an atomic no-wake primitive. Owner must ensure dedicated preview is already Available. No PR checkout, dependency installation, candidate execution, worktree/Metro/observer/session mutation, artifact upload or secret-file reading.
- Stream trusted probe through the same non-interactive Node stdin transport as failed disarm. Compare expected name argument without injecting it into the remote environment. Report only fixed boolean keys for Linux, CODESPACES, name presence/match, provider-local GITHUB_TOKEN presence/ghu format (not validity), canonical workspace, metadata path regular/root ownership/write flags, and root system/profile file metadata. Never source profiles, read credential files, dump env, forward credentials, or print arbitrary SSH output. Treat untrusted metadata as evidence only. Runner validates a single fixed-schema report; cap time/output and sanitize all errors. Diagnostic completion is not identity or Live acceptance.
- Allowed paths: this brief; .github/workflows/codespaces-ssh-diagnostic.yml; .github/scripts/codespaces/diagnose-ssh-context.mjs; .github/scripts/codespaces/ssh-context-probe.mjs; tests/preview/ssh-context-diagnostic.test.mjs; docs/EXPO-PREVIEW.md. All other paths read-only. Existing preview/EAS workflow, controller, verifier, guards, devcontainer, dependency files, product code, shared task pointer, credentials and PR #22 unchanged.
- Do not touch editing Codespace, create token/Environment/Issue/card, change protections, merge, dispatch, rewrite branches, or weaken identity checks. Any identity fallback, privilege or provider initialization change requires separate evidence and owner disposition. The new workflow is protected by existing integrity rules; no bypass authorized.

## Validation and review

- [ ] Deterministic tests: complete/missing/mismatched context, auth-format-only evidence, unavailable/unsafe file stats, strict redaction/schema and noisy output, owner/repo/ref/event/attempt gate, identity and Available checks before SSH, post-probe revalidation, exact fixed command/timeout/env boundary, no wake/stop/PR mutation, parsed workflow structure.
- [ ] Complete exact-head tree/ancestry/scope readback; full GitHub mobile/fixture CI and genuine App attribution/integrity checks. Integrity denial for the new protected workflow is expected and must not be bypassed. Local diff --check and remote service execution unavailable; record limitations.
- [ ] Independent review: Deferred until candidate exists. Separate owner authorization and protected merge, verify trusted main and CI. Only then separately owner-authorized production diagnostic; inspect booleans and plan minimal identity repair. No successful Live claim from diagnostic.
- [ ] Preserve Draft OTA evidence; actual Live, refresh, running stop, Ready OTA and complete Android/iOS device acceptance remain tracked in Issue #7.

## Handoff

Write this task checkpoint first. Implement and open one scoped Draft PR on the existing approved new branch. Record exact implementation SHA and CI/review evidence without needless head movement. Next action after draft: exact-head CI and security/architecture review; no merge or production dispatch. Keep Issue #7 open/Blocked and PR #22 unchanged.

## Implementation checkpoint (2026-12-06)

- Task-only commit `cf7e845674525aa98b6d8de1595102d4a0f3ffdd` verified before source implementation. Separate workflow, trusted runner, streamed probe and eight focused deterministic tests added. The runner validates the existing dedicated API identity before and after SSH; no explicit wake, source selection, Metro or observer mutation. Probe uses only environment booleans, canonical root comparison and fixed lstat observations; does not open metadata or system/profile contents. Existing live/EAS/stop workflows and active controller unchanged. Strict output schema and fixed errors suppress raw transport output in Actions logs.
- New protected workflow is expected to fail the integrity gate until separately authorized owner disposition. No integrity exception, merge, production dispatch or identity fallback authorized. Fresh GitHub CI and independent review pending. Exact implementation SHA will be recorded in the Draft PR after verified publication. No local Git working tree or authenticated remote shell available. Project read remains PENDING_SYNC; preserve canonical Issue #7 Blocked.

## Review hardening checkpoint (2026-12-06)

- Owner instructed the next focused step after verifying Live failure 47628092848/job 146014115375. Prior exact candidate `236f8bbb21b5d9bd8ba71e25f09dae4f62c6d2e2` had 58 theme, 161 preview, 501 attribution and 18 integrity fixtures (738 total), Android/iOS exports and genuine attribution PASS. Genuine integrity FAIL was solely the new protected workflow; both active rulesets retained. Source review identified a P2 local SSH subprocess cleanup gap and P2 pending-run replacement risk; no observed production concurrency failure.
- Same approved branch and six-path overall scope. Harden only the diagnostic runner, its tests, this brief and runbook: Linux detached process group, combined bounded output, deadline/error cleanup and pipe destruction. No change to SSH target/arguments, credential allowlist, identity checks, report schema, existing workflow or product code. Ordinary local descendants are covered; remote/escaped descendants are not guaranteed. Add three Linux real-process fixture tests (success, process-group timeout, combined output overflow); existing mocked tests remain. Expected preview count 164 / total 741 if fresh CI passes, not a verified result.
- Keep existing session-control concurrency unchanged. Owner must inspect running/pending Live/Stop/diagnostic runs before dispatch and avoid concurrent dispatch; default queue replacement is a residual operational risk. No broader scheduling redesign authorized. No production dispatch or merge. Latest Issue #7 record reports owner-side Project #3 reconciliation VERIFIED, unchanged Blocked; direct fresh board read is unavailable in this connector (PENDING_SYNC for this session). Preserve previous evidence and Issue #21/PR #22. Exact-head validation, independent review, protected-path disposition and actual diagnostic still pending. No local working tree or authenticated shell; GitHub CI is the executable validation path.

## Focused review remediation (2026-12-06)

- Owner supplied a separate technical review of exact candidate `03e57b1045dfa8669ab6e7b95bc98d88063ae74c` with REQUEST CHANGES. Prior [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47630855400) and [fixture CI](https://github.com/im-tnyx/TK-Money/actions/runs/47630855497) passed 741 tests/fixtures (58 theme, 164 preview, 501 attribution, 18 integrity). Latest [guard runner](https://github.com/im-tnyx/TK-Money/actions/runs/47631087697) reported attribution PASS (146023825678) and integrity FAIL (146023832180). The metadata-only skipped mobile run does not replace prior successful executable evidence. P1-01 remains the protected workflow gate; no merge or exception authorization.
- P2-01: apply the same six job authorization predicates to workflow concurrency selection, with per-run/per-attempt denied group. Preserve the existing Live/Stop workflow, queue mode, cancel-in-progress false, job guard, runner exact validation and protected Environment. GitHub string comparisons are case-insensitive; the exact runner check remains. Authorized queue replacement and external state race remain documented operational risks; source/fixture validation is not live scheduling evidence.
- P3-01: compare the original report payload to the fixed canonical REPORT_KEYS serialization after existing schema validation; reject duplicate keys (including identical values), alternate encodings, order/whitespace changes and contradictory absent-path flags. Preserve valid present nonregular path observations. No probe change, dependency, identity fallback, token change or broader transport refactor.
- Three additional focused tests cover canonical encoding, stat consistency and parsed workflow queue authorization/denied-run isolation. Expected preview 167 / total 744 if fresh CI passes. Only five already-approved paths changed in this remediation; six paths overall. Fresh exact-head CI, re-review, protected disposition, actual diagnostic and permanent recovery remain pending. No local Git working tree or actual provider shell; direct fresh Project read PENDING_SYNC, preserve Issue #7 open/Blocked, PR #22 Draft and prior owner board evidence. Review supplied via same account is technical assessment, not formal independent GitHub approval.
