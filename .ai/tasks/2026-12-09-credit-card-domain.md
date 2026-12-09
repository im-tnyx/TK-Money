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

## C5b: isolated typed normal-card opening candidate (2026-12-09 IST)

Owner said Go Next to the proposed C5b phase; interpreted narrowly as pure design implementation using the conservative assumptions in the [C5b contract](../../docs/architecture/CREDIT-CARD-DOMAIN.md#7-c5b--bounded-pure-normal-card-candidate-2026-12-09-ist), not UI capture or financial admission approval. Baseline `c4e914ce4660fb768374ec173d3929cedbfb3a84`, existing Draft PR #31. Allowed delta: src/domain/accounts/credit-card/create-command.ts, tests/domain/credit-card-create.test.ts and these two existing Markdown records. The Bank current pointer is preserved.

C5a baseline [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48259071773) and [attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48259071747) completed successfully. Candidate adds typed explicit opening debt, independent manually confirmed availability observation, positive limit, bounded normal-card amount and day validation, frozen structural opening candidate and debt-only projection with unknown payable. No implied limit subtraction, automatic statement date or widened basic history. The observed draft intentionally omits debt; capture remains an owner/UI decision. New 11 deterministic test cases cover normal/zero/boundary/malformed inputs, exact currency/debt sign, immutable candidates, metadata, unknown payable and basic-history exclusion.

Local checkout attempt failed GitHub DNS; local Node 22.16.0/TS 5.8.3 are not declared toolchain. New tests require fresh exact-head CI; do not infer from baseline. Verify scoped compare, source links and whitespace. No local full checkout, native run, or independent review. Prior required integrity/security and Bank device/V5 gates remain. Project #3 PENDING_SYNC; preserve existing board and #9/#10. No new branch/PR, migration, dependency, workflow/protection, production, merge or bypass. Next review assumptions, exact CI and separately scoped mixed-account history/migration design before storage implementation.

### C5b focused TypeScript fixture correction

Self-review of candidate `ca961ad6ac3411c7f0ce74de961b2cc616901879` found a readonly literal-spread type retained by the mutation test. A minimal local TS 5.8.3 reproduction confirmed TS2322; widen only the mutable test copy with Record<keyof typeof opening, string>, retaining the actual mutation and deep-freeze checks. No production code change or test weakening. Full exact-head locked CI is still required; no claim of full local test execution. Existing Bank, production, integrity and Project sync gates unchanged.

## C5c1: isolated mixed-opening history and V6 storage architecture (2026-12-09 IST)

Owner Go Next authorizes continuing C5c on the existing Draft branch. Exact baseline `49de3043cd3f4cb7042bfa074a6263ab9fefb3c5`; [CI logs](https://github.com/im-tnyx/TK-Money/actions/runs/48259823891/job/148150596971) 1009/1009 PASS including all 11 Credit Card tests, TypeScript and both bundles, attribution fixtures PASS. Three moderate dependency warnings remain; existing integrity/security/independent review and Bank device/V5 activation gates remain open. No inference of native acceptance.

Allowed delta: src/domain/ledger/card-opening-history.ts, tests/domain/card-opening-history.test.ts and these two existing records. Implement isolated complete-snapshot structural validation, exact supplied card opening evidence including explicit zero, global ledger and supplied card creation-key collision checks, checked mixed per-currency projection preserving unchanged basic flows, no later card movement or lifecycle. Eight deterministic tests added. New locked CI required; no local full checkout or independent review. Source review and path/link/whitespace checks only; no local executable PASS claimed. Card canonical receipt codec and authoritative mixed storage verifier remain pending. The [V6 proposal](../../docs/architecture/CREDIT-CARD-DOMAIN.md#8-c5c1--mixed-opening-history-and-v6-storage-design-2026-12-09-ist) identifies the existing slot CHECK/trigger rebuild and exact V5 empty-both-slots migration requirements. It is not permission to change the database yet. Next C5c2 exact versioned canonical evidence codec, then separately review migration and atomic repository. No UI, DDL, existing domain, native provider, dependencies, other PR/branch, workflows/protection, real data, merge or bypass. Bank current-task pointer preserved; Project #3 PENDING_SYNC.

## C5c2: versioned canonical create evidence (2026-12-09 IST)

Owner Go authorizes the proposed codec step only, same Draft PR #31 and branch, baseline `f851a1e07ad340fa05e57a0dd40b221a57dbd014`. [Exact baseline CI](https://github.com/im-tnyx/TK-Money/actions/runs/48260589811/job/148153173703) 1017/1017 PASS, all eight mixed-history cases, TypeScript and both bundles; attribution fixtures PASS. Scope: card create-command.ts shared structural/new planning path, new card create-codec.ts, nine new codec tests, these two Markdown records. Reserve payload v3, freeze complete command and integer payload, compare exact retained evidence and entire normalized command for replay conflict. New caps remain on new admission only; structural decoder is not write admission. V3 normal-card constraints and currency precision fixed. No actual receipt, journal or database writes. No changes to other account types, native owner, existing migration, UI, dependencies, workflows, PR/branch/protection, merge or bypass. Local full checkout/test execution unavailable; scoped source review, whitespace and compare, new locked CI required. Independent review, earlier integrity/security, Bank C3f6/V5 and Project #3 PENDING_SYNC remain. Next C5c3 guarded migration design/fixtures; do not activate V6 or Save.

## C5c3: isolated guarded V6 migration fixture (2026-12-09 IST)

Owner Next Go, exact baseline `f3eef505e0bca086605638725b62aec302080b21`, same Draft PR #31. Baseline [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48261173517) 1026/1026 PASS on completed exact-head job 148155187207, TypeScript, both bundles and attribution fixtures PASS. Three moderate dependency warnings remain. Scope: new credit-card-migrations.ts, exact-schema parser/guarded fixture manager in account-upgrade.ts, narrow pristine V6 verification in shared-storage-evidence.ts, new data fixture tests, two task/contract records. No earlier migration bytes edited. Preserve exact Cash/Bank/lifecycle evidence and six rebuilt trigger SQL definitions, verify both slots empty before migration, rollback rather than reset on invalid history or occupied slots. Card table/receipt DDL only; no authoritative V6 card read/write yet, guarded reopen deliberately refuses any Card/intent data. New unit/fixture execution pending locked CI, no local full checkout or device validation. No native/production activation, UI, dependency, workflow/protection, other PR/branch, merge or bypass. Project #3 PENDING_SYNC, existing Bank pointer unchanged. Next C5c4a verified mixed storage reader before repository writer.
