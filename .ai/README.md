# TK Money AI context

This directory carries the current objective and the evidence needed to resume it. Start with [AGENTS.md](../AGENTS.md) and then [current.md](current.md).

| Path | Purpose |
| --- | --- |
| [`current.md`](current.md) | Primary resume pointer or idle state; older entries are historical |
| [`ACCOUNT-AGENT.md`](ACCOUNT-AGENT.md) | Compact Account-specific continuation tracker when linked by the active pointer; exact evidence, next authorized slice, blockers and handoff |
| [`core/finance.md`](core/finance.md) | Finance and ledger requirements for relevant tasks |
| [`tasks/TEMPLATE.md`](tasks/TEMPLATE.md) | Format for one approved task and its handoff |
| [`archive/2026/`](archive/2026/README.md) | Completed delivery records, grouped by year, with links to any separately tracked follow-up |

For feature UI tasks, follow the [dumb screen contract](../docs/architecture/FOUNDATION.md#dumb-screen-contract) and the [shared layout contract](../src/shared/theme/README.md#horizontal-layout-contract). New and updated content screens, sheets and cards must use the shared roles; record approved exceptions in the task brief.

When a task is active, read its brief and the files under Required context. Record scope changes, checks, unresolved findings, and ownership changes there. Keep each brief short enough to resume without a transcript.

For parallel work, the coordinating owner keeps the primary pointer and links the assigned slice briefs from the primary brief. Each slice records one implementation owner, its allowed write paths, and its own branch and validation evidence.

For merged work, verify the merge and relevant checks before archiving the task and clearing its pointer. For an approved task completed without a merge, record the verified completion before archiving. Use [the GitHub sync guide](../.github/POST-MERGE-SYNC.md) when merge synchronization applies.
