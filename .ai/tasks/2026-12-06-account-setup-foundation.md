# Account setup foundation

| Field | Value |
| --- | --- |
| Status | Draft PR #29 open; first UI slice implemented; validation pending |
| Objective | Account header Add, separate group-first editor, transient Cash and Bank forms |
| Implementation owner | ChatGPT (GitHub connector session) |
| Coordinating owner | Repository owner |
| Approval evidence | Owner chat, 2026-12-06 IST: "New branch task banakar kaam start kare follow agent.md ke sath go"; subsequent "next". Scope recorded in Issue #28. No merge approval. |
| Branch / base SHA | `feat/account-setup-foundation` / `f2c4247441f05cd25581ffbcb60a9053c6930391` |
| Last implementation commit | `d1fe3fcad76d91a63a490e9c759fa96209e9fd47` (GitHub connector session) |
| PR | [Draft PR #29](https://github.com/im-tnyx/TK-Money/pull/29) |
| Tracking Issue / Project item | [#28](https://github.com/im-tnyx/TK-Money/issues/28), related to broader [#10](https://github.com/im-tnyx/TK-Money/issues/10); Project item URL unavailable |
| Project status / metadata | Unknown live status; intended In Progress; preserve all metadata |
| Project sync | PENDING_SYNC, 2026-12-06 UTC: Project #3 read/write capability not available via connector; cannot verify canonical item or transition; no duplicate creation or board completion claim. |

## Required context

- [AGENTS.md](../../AGENTS.md), [current pointer](../current.md), [foundation architecture](../../docs/architecture/FOUNDATION.md#dumb-screen-contract), [theme layout contract](../../src/shared/theme/README.md#horizontal-layout-contract), [finance rules](../core/finance.md), [Project tracking](../../.github/PROJECTS.md), [review guide](../../.github/REVIEW_GUIDE.md).
- Tio-Money reference at [6e4f226](https://github.com/im-tnyx/Tio-Money/commit/6e4f226117e08a72a2e3049ca622b49c0df6257f), [PR #97](https://github.com/im-tnyx/Tio-Money/pull/97). Reference is UI only, financial Save gated by its RFC #98.
- Live main equals the verified branch base; Currency PR #22 merged at that SHA. Post-merge attribution, fixture and mobile runs succeeded (47675025243, 47675025115, 47675025158). The existing current pointer is stale and still mentions #22 review. Preserve that record rather than archive or claim outstanding task/Project acceptance. PR #26 has separate Codespaces scope and is not touched.
- Recursive base tree contains no nested AGENTS.md. Account tab was blank. Root stack, shared TopBar, currency provider, safe-area/layout and settings navigation gate already exist. Local checkout, Git working tree and device runtime unavailable through connector.

## Scope and decisions

- Allowed paths: this brief, primary pointer if reconciled without losing evidence, `src/features/accounts/`, Account tab route/layout, root Add Account route, optional TopBar close/save presentation variants, focused tests under existing test directories and relevant architecture docs. No dependency, lockfile, workflow, guard, data, domain or unrelated settings changes.
- Add opens one root-stack editor outside tabs, using the existing root transition policy. Group picker initially opens; outside tap, accessibility escape and Back dismiss the modal before leaving the editor. Six reference groups are visible; only Cash and Bank are enabled, with Account Name and Opening Amount. The other four forms and Bank payment modes require follow-up slices.
- Separate raw-text drafts per enabled group, scoped to the editor mount. Main currency initially; show saved Subs only when configured. Selecting a different configured unit or losing the selected unit clears the opening amount, never converts it. Keep name and unrelated drafts. Wait for currency preference hydration; a failed read disables editing and offers retry.
- Reuse TopBar circular actions with optional Close and disabled Save icons. Apply shared screen/sheet gutter and theme typography, safe areas, keyboard-aware scroll, Reduce Motion and accessibility. No real account, fake balances, financial validation, database, network, ledger, linked payment mode, Default Cash, Manage Accounts, FX conversion or financial records.
- Acceptance: one Add route outside tabs, picker dismissal/Back and independent drafts, currency reset/fallback, unsupported groups disabled, Save disabled and no storage, source-level dumb-screen boundaries, existing settings/tab behavior unchanged, Android/iOS keyboard/accessibility/appearance and exact-head CI.

## Validation and review

- GitHub-only implementation. Local git diff check, dependency install, TypeScript, mobile bundles and physical devices not executed here; use existing PR CI for automated checks and explicit device evidence for runtime acceptance. Focused pure draft tests and route/source-boundary tests included.
- Initial PR #29 head was verified as `d1fe3fcad76d91a63a490e9c759fa96209e9fd47`, base `f2c4247441f05cd25581ffbcb60a9053c6930391`. At that revision the [Expo mobile checks](https://github.com/im-tnyx/TK-Money/actions/runs/47677719082), [attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47677719090) and [attribution guard workflow](https://github.com/im-tnyx/TK-Money/actions/runs/47677719326) were in progress; no pass claimed. This evidence is historical after the documentation-only handoff commit; recheck the current PR head. Active rulesets 28285552 and 28328823 require strict up-to-date Commit attribution guard and Attribution guard integrity checks from App 5032971, plus PR and applicable CODEOWNERS/thread-resolution requirements. Draft PR remains blocked for merge.
- Independent review: Deferred; no independent reviewer or device evidence yet. No formal approval or owner merge authorization.
- Project #3: PENDING_SYNC. Do not claim Done or close Issue #28/#10.

## Handoff

Review the exact published draft PR head, read required checks and record results. Run the Cash/Bank picker, Back, currency, keyboard and appearance acceptance on Android and iOS. Keep finance implementation and merge gated separately.
