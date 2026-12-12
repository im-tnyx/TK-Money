# Codespaces source-policy and pre-import recovery hardening

## Verified delivery archive checkpoint (2026-12-10 IST)

**Delivery: MERGED / CI PASS. Production acceptance: BLOCKED / OPEN.** This is the completed implementation slice, not closure of the canonical runtime task. The repository owner requested this delivery archive in Draft [PR #36](https://github.com/im-tnyx/TK-Money/pull/36).

| Receipt | Verified value |
| --- | --- |
| Delivery PR | [#27](https://github.com/im-tnyx/TK-Money/pull/27) |
| Source head | `e298869d5aaa7765ebf8b1d760bfaebed8f6b6bf` |
| Main squash SHA | [`9a34d336fbf59c0288818b547cdae9ff22de3bc7`](https://github.com/im-tnyx/TK-Money/commit/9a34d336fbf59c0288818b547cdae9ff22de3bc7) |
| Merge time (UTC) | 2026-12-06T11:16:03Z |
| Changed paths | [7](https://github.com/im-tnyx/TK-Money/pull/27/files) |
| Post-merge mobile CI | [47642885748](https://github.com/im-tnyx/TK-Money/actions/runs/47642885748) PASS |
| Post-merge fixtures | [47642885698](https://github.com/im-tnyx/TK-Money/actions/runs/47642885698) PASS |
| Post-merge attribution audit | [47642885714](https://github.com/im-tnyx/TK-Money/actions/runs/47642885714) PASS |
| Canonical ongoing runtime tracker | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), open; [PR #26](https://github.com/im-tnyx/TK-Money/pull/26), separate blocked implementation |
| Project #3 sync | PENDING_SYNC for fresh direct board read; preserve last recorded Blocked and all other fields; no card mutation or duplicate |
| Local sync | PENDING_SYNC; connector-only, no local checkout or private Codespace terminal |

The shared nested-config source predicate and verified pre-import size-denial checkpoint cleanup were delivered. Exact-head executable CI 754/754 and both genuine App checks passed as recorded in PR #27; owner supplied scoped technical review and ordinary squash authorization. This is not a formal independent GitHub approval or actual exploitation test. Preserve residual P1-03: filename/source grammar is not same-UID process/credential isolation. Actual startup provenance P1-01, observer/Expo authenticated state, supported no-wake transport and full production/device acceptance remain unresolved. The 128 MiB inventory cap is post-fetch and does not bound network/temp-disk usage. No broader finding closure or production approval is inferred.

Retain open production and device acceptance in the [Expo/Codespaces validation follow-up](../../tasks/2026-11-29-expo-validation-follow-up.md), with the active PR #26 brief at [inspected HEAD 3c275f1](https://github.com/im-tnyx/TK-Money/blob/3c275f10e82850e1ffd33cca7ba6e2dfaf45f614/.ai/tasks/2026-12-06-codespaces-ssh-login-context.md). No new implementation, provider operation, Environment/credential change, protection change, merge, issue closure or Project write is authorized by this relocation. Review the actual latest PR #26 and Issue #7 before resuming that work. Historical original task at [pre-archive main](https://github.com/im-tnyx/TK-Money/blob/6c855788e280bc59ebf131509cd1788fc3393d8c/.ai/tasks/2026-12-06-codespaces-preview-source-hardening.md).

## Historical task brief and implementation checkpoints

**Preserved history.** The original status table, pending CI/review statements, old branch refs, approval limits, commands and handoffs below describe their then-current checkpoints, not instructions to reopen or repeat the merged delivery. The verified archive checkpoint and active follow-up above supersede stale delivery status; all unverified acceptance and residual risks remain open unless separately evidenced. Relative documentation links have been rebased for the new directory.

| Field | Value |
| --- | --- |
| Status | In progress; production Live Preview remains blocked |
| Objective | Deny nested executable/configuration paths in both Live source gates and clear only a verified pre-import size-denial checkpoint |
| Implementation owner | ChatGPT, GitHub-connected session, sole writer for this slice |
| Coordinating owner | Repository owner |
| Approval evidence | Owner instruction "go next" on 2026-12-06 after consolidated PR #26 and Defense Factory review roadmap; code hardening only, not deployment or identity redesign |
| Branch / base SHA | `fix/codespaces-preview-source-hardening` / `acdfa77d974f0cf9126f1eb931db1072cb840eaf` |
| Last implementation commit | Task checkpoint first; exact candidate HEAD recorded on PR |
| PR | Separate scoped PR to main |
| Tracking Issue / Project item | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), existing canonical item; no duplicate |
| Project status / metadata | Last owner-side verification Blocked, P0, Foundation, Task, v0.1.0 |
| Project sync | PENDING_SYNC, 2026-12-06; direct board access unavailable. Preserve Blocked and all other fields, no board write. |

## Required context

- [AGENTS.md](../../../AGENTS.md), [task template](../../tasks/TEMPLATE.md), [Project guide](../../../.github/PROJECTS.md), [review guide](../../../.github/REVIEW_GUIDE.md), [preview runbook](../../../docs/EXPO-PREVIEW.md).
- Main `acdfa77d974f0cf9126f1eb931db1072cb840eaf` is the PR #25 squash; 744/744 prior main tests/fixtures, both platform exports and main Projects card PASS. PR #26 is a distinct login slice; P2-01 remediation candidate `ced4295bbe3c781449cae85ba8aa002706df4dfb`, P1-01 startup provenance and P1-02 workflow integrity gate open. Preserve PR #22 Draft `c6e23bcdeed677726f89651e37f433050d63cbe4`; no integration until actual merge decisions.
- Owner-provided Defense Factory scan 683b98ac on acdfa77: nested Babel configuration finding acf_6095424186246bf26d06fa8e05ab89bc / csf_ff3aeed8669dff96869f83d1 (High, medium confidence); oversize checkpoint csf_eeb455ea9429020e25f73bc4 (Medium, high confidence). Exact-head source review confirmed both path predicates accept nested config and size denial occurs before local import but after marker creation. No production exploitation, token permission or collaborator authorization verified. Locked Babel 7.29.16 and Expo Metro config 58.0.25.

## Scope and decisions

- Allowed writes: this brief; .github/scripts/codespaces/verify-preview-source-tree.mjs, authorize-codespaces-preview.mjs, build-active-preview-program.mjs, active-preview-session.mjs in the same directory; tests/preview/codespaces-source-hardening.test.mjs and tests/preview/refresh-preimport-policy.test.mjs. All other paths read-only. Shared EXPO-PREVIEW.md and active-preview-session.test.mjs owned by PR #26; document runbook follow-up during integration, no conflicting writes.
- Source policy: centralize the canonical source-only predicate in existing immutable tree module; consume it from API selection and the existing packed observer import graph. Deny nested hidden components (except top-level .ai root), nested tool configuration names, dependency manifests/lockfiles, dependency trees, conventional loader/register/preload hooks and native addons; apply at every depth and reject backslash ambiguity. Check old/new changed paths, all immutable merge-base/current-main/previous-head comparisons, and entire base/head source subtree so inherited nested forbidden entries do not bypass the gate. Root trusted tooling remains unchanged and outside source-only changes. Conservative filename policy is not an exhaustive semantic verifier or OS sandbox. Existing 53-path Currency delta must remain eligible under the stricter static predicate.
- Size policy: a private typed pre-import size rejection created only after isolated inventory validation, before any managed Git import. Existing durable marker remains before prepare; clear only on that typed denial or previously accepted cleanup cases, after full original local-state revalidation under the lifecycle lock. Revoke the invalid generation without retrying oversized data. No same-boot bypass for uncertain mutation; generic same-message failures, failed local verification, unknown import or entered sync must retain marker. Retain 128 MiB cap. Post-fetch quota remains a limitation: network/temp disk may be consumed before rejection.
- Preserve owner/manual activation, automatic compatible refresh, no wake, existing dedicated identity/API checks, Metro lifecycle, Stop/EAS, credentials/IPC, existing workflows, devcontainer, dependency/product code and shared current pointer. No new secret/PAT, branch protection change, production dispatch, merge or finding closure.
- **Residual P1-03:** filename/config gate remediation is not isolation from arbitrary same-UID Node execution. Actual startup trust (P1-01), lower-trust branch writers, Expo home/session, persistent tooling and observer token isolation remain unresolved; require a reviewed disposable separate UID/container/credential architecture or a documented owner-authorized trust decision before enabling production automatic refresh. No additional identity architecture implementation authorized by this narrow slice.

## Validation and review

- [ ] Shared predicate tests and API immutable snapshot tests for ordinary source, nested config, renamed/copied paths and deeper directories. Real temporary Git object tests with harmless nested config plus changed module, inherited forbidden tree entries, and unchanged checkout verification; no actual credentialed transformer execution.
- [ ] Packed graph and existing runtime tests; existing PR #22 delta policy compatibility. Source-only changes still support ordinary automatic refresh. No workflows or protected guard files changed by this slice.
- [ ] Real checkpoint fixture using injected Git transport and actual prepareSource/runSessionCycle: >128 MiB and malformed inventory rejected before import; local-state verification clears only proven size rejection; no retry; failed local revalidation, generic lookalike error, local import/sync failure retain marker. No oversized real network fetch.
- [ ] Exact-head tree comparison, executable mobile/fixture CI and genuine App 5032971 checks. GitHub-only work; local Git working tree/diff --check, provider execution and direct Project verification unavailable. No formal approval inferred from CI.
- [ ] Independent review, separate owner merge authorization, post-merge CI, then integrate approved main into other PRs. Keep Issue #7 open/Blocked until full startup, isolation and actual production acceptance.

## Handoff

Record exact candidate and review evidence on PR and Issue #7. Preserve all branches and shared pointer. After both code slices are accepted, reconcile the runbook and require explicit disposition of residual isolation/startup risk before any Live execution. No tracker closure or production operation.

## Candidate implementation

- Shared canonical predicate now consumed by API selector and immutable tree verifier; packed graph imports the exact same tree module. Full selected/base source subtree also rejects reserved nested components. Ten new deterministic tests (six source and four checkpoint tests), including real temporary Git trees and real durable marker fixtures using injected isolated Git transport. No actual malicious configuration execution or oversized network fetch.
- Private typed pre-import size rejection is not retryable. Revalidate original local state before clearing marker; unknown local mutation and lookalike errors retain marker. Preserve existing 128 MiB inventory threshold and original worker revocation policy.
- Expected 754 tests/fixtures on this branch (58 theme, 177 preview, 501 attribution, 18 integrity); verify actual CI. The source policy is deliberately conservative and may deny future legitimate tooling paths; they require reviewed main tooling changes. No actual same-UID isolation or startup provenance claim. Runbook reconciliation deferred until integration to avoid overlapping PR #26's write scope.
