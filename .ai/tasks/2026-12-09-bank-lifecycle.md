# Bank lifecycle foundation (2026-12-09 IST)

Status: implementation candidate, pending exact-head CI and owner device acceptance.
Owner scope: continue roadmap stage 3 before dependency security remediation, on existing Draft PR #31. Baseline `ef0e1282dbe13a707932d4470e1cf10d19a976f7` has 910/910 automated tests and both bundles PASS; required integrity FAIL on two existing workflows, 3 moderate npm audit entries unresolved. Issue #9 remains open. Project #3 PENDING_SYNC (direct Project capability unavailable). Local worktree and native device unavailable; no independent review yet.

## C3f1: isolated new-write lifecycle candidate

Allowed paths: new pure Bank lifecycle command/planner and focused domain tests, this brief and current pointer. Proposed conservative policy: exact-zero archive only (including blocking negative balance), no account deletion/restore, no ledger/currency/opening mutation. Existing creation evidence stays immutable. Metadata-only mode add appends, edit preserves identity and order (kind change subject to catalog caps), delete removes selected metadata; duplicate nicknames permitted, no credentials. All commands require supplied operation key and expected nonnegative metadata revision. Unchanged operations do not increment revision; stale account/revision, archived state, wrong mode or exhausted cap never update. The candidate validates retained canonical metadata without applying new name limits to unchanged legacy values. Pure plan neither allocates IDs nor proves durable replay, global key uniqueness, current balance authority or DB admission.

Nine deterministic test cases cover new command shape, rename, zero archive, stale state, add/edit/delete, retained corruption, immutability and revision overflow. Full locked CI pending. No existing production/native/provider/repository/schema or UI paths touched. No new branch/PR, dependencies, workflow/protection changes, merge or bypass.

## Next gates (not implemented)

1. Confirm C3e synthetic device baseline on previous exact tested commit before enabling new Bank writes. Preserve reserved DB; no reset.
2. Review and approve additive versioned metadata evidence/storage contract. V3 verifies exact original creation metadata; do not alter receipts or weaken the verifier. Preserve V2/V3 history and pending recovery; introduce independently verifiable lifecycle evidence, exact canonical command version and durable operation receipts, global mode identity non-reuse, atomic serialized writes/rollback, replay and stale revision admission. Define migration preflight and interruption recovery before implementation. Do not rewrite V3 migration or directly mutate original metadata.
3. Implement isolated migration, repository/evidence and SQLite failure/restart/collision tests; then integrate one existing shared runtime owner, lease and recovery gate.
4. Only then bind Manage Accounts and saved Payment Mode sheets, preserving UI tokens and explicit haptics, with no fake success. Repeat Android/iOS synthetic acceptance. Production remains blocked, C2 native security and dependency audit/integrity review remain mandatory before merge.

Decisions in this candidate are provisional until the durable contract review; do not label saved Bank lifecycle implemented or expose new writes.
