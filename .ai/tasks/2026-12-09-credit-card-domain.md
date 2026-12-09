# C5a Credit Card domain design

| Field | Value |
| --- | --- |
| Status | Design candidate ready for owner review; implementation blocked on policy decisions |
| Objective | Record a bounded Credit Card liability/opening/statement contract without changing application behavior |
| Implementation owner | ChatGPT, design preparation only |
| Coordinating owner | Repository owner (im-tnyx) |
| Approval evidence | Owner asked to start Credit Card after Bank implementation and said Go Next to C5a design in chat; not approval of specific finance rules or activation |
| Branch / base SHA | `feat/finance-domain-foundation` / `2dd6ba96acc81041bb76e3f24db9cb5fcd6aa531` |
| Last implementation commit | Baseline above; design candidate commit to be verified in PR |
| PR | [Draft #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking Issue / Project item | [#9](https://github.com/im-tnyx/TK-Money/issues/9) canonical, [#10](https://github.com/im-tnyx/TK-Money/issues/10) related, [Project #3](https://github.com/users/im-tnyx/projects/3) |
| Project status / metadata | Live item unavailable; no inferred status or metadata mutation. #9 and #10 confirmed open. |
| Project sync | PENDING_SYNC (2026-12-09 UTC; live Project capability unavailable); preserve canonical card, required merge blockers and all prior fields |

## Required context

Read repository instructions, [finance domain](../../docs/architecture/FINANCE-DOMAIN.md), [account persistence](../../docs/architecture/ACCOUNT-PERSISTENCE.md), [amount policy](../../docs/architecture/ACCOUNT-AMOUNT-POLICY.md), [Bank lifecycle handoff](2026-12-09-bank-lifecycle.md), existing card draft and tests, basic history, overview and native provider at exact baseline.

## Scope and decisions

- [Credit Card contract](../../docs/architecture/CREDIT-CARD-DOMAIN.md) is a proposal only. Allowed writes: this brief and that contract. Preserve the existing Bank current-task pointer because physical acceptance and native binding remain unresolved; this is a bounded design workstream, not replacement of the Bank acceptance task.
- Existing card draft intentionally has no outstanding field. Do not derive debt from limit difference or silently infer zero. Propose explicit zero confirmation or separately approved actual opening-debt capture; owner decision required before code. Proposed total outstanding includes billed payable, and unavailable statement facts are not zero. Limit optionality, normal range and debt cap remain proposed.
- Keep Wallet on roadmap; owner selected Credit Card design first. No change to existing UI, source, storage/schema, native owner, production, dependency/lockfile, workflow, other branch/PR or protection. No merge/issue closure.
- C3f6 physical V3 baseline remains required on the exact validated revision; V5 activation requires its separate review. Do not infer either from design work.

## Validation and review

Baseline [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48257074717) and [attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48257074762) completed successfully, 998/998 mobile tests and both bundles recorded on exact baseline. Existing required Integrity Guard/Trusted Runner failures, three moderate dependency warnings, physical-device acceptance, independent review and production security remain open per [latest PR checkpoint](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7544652820). Guard details not independently available through connector. Remote ref verified; local worktree and local git diff --check unavailable. Review design links, whitespace and changed paths before publishing; candidate CI separate. No new executable test or native test claimed. Independent review: Deferred, owner design review first; separate code review remains required. No merge authorization.

## Handoff

Owner review CC-01/02/03 before any C5b pure domain implementation. CC-04 billing, movement and storage activation remain independently gated. Preserve Bank baseline and existing synthetic data; no reset or activation. Project PENDING_SYNC, no board write. Keep Draft on same branch.
