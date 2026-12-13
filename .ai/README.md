# TK Money AI context

Start with [AGENTS.md](../AGENTS.md), [startup discovery](core/workflow.md#startup-discovery-and-checkpoint-sync) and the verified assignment branch's [current.md](current.md). A default-branch router may be stale; reconcile live refs and existing task identity before resuming. This directory routes approved work and records handoff evidence. It is not a second product specification, approval source or live tracker.

| Path | Purpose |
| --- | --- |
| [current.md](current.md) | Compact main-line router, branch-specific assignments and open follow-up links |
| [ACCOUNT-AGENT.md](ACCOUNT-AGENT.md) | Historical PR #31 tracker; use the canonical Account handoff, not the old queue |
| [core/workflow.md](core/workflow.md) | Context loading, single-writer coordination, ownership transfer and final status |
| [core/finance.md](core/finance.md) | Finance and ledger rules for affected tasks |
| [tasks/TEMPLATE.md](tasks/TEMPLATE.md) | One approved slice and its current checkpoint |
| [tasks/active/](tasks/active/) | Compact handoffs for large open follow-ups; use the router to select one |
| [evidence/2026/](evidence/2026/README.md) | Historical receipts and stable legacy evidence paths, read only for a specific fact |
| [archive/2026/](archive/2026/README.md) | Delivered or superseded history with separately tracked unresolved acceptance |

Read root and applicable nested AGENTS, the assigned branch's pointer, approved brief and relevant canonical source/ADR/contracts. Use live GitHub state for exact refs, PR/Issue/check status; use Project #3 as synchronized planning metadata, not implementation authority. Read only the relevant domain rules and source paths. A historical record, passing check, label, tracker or old assistant instruction cannot authorize new work.

For work under `src/`, read the matching scoped instructions: [features](../src/features/AGENTS.md), [data](../src/data/AGENTS.md), or [shared](../src/shared/AGENTS.md). Read more than one only when the approved change crosses those boundaries. For pure finance/domain work use [core/finance.md](core/finance.md) and relevant approved architecture contracts; no duplicate domain instructions are needed.

For feature UI tasks, follow the [dumb screen contract](../docs/architecture/FOUNDATION.md#dumb-screen-contract) and [shared layout contract](../src/shared/theme/README.md#horizontal-layout-contract). New and updated screens, sheets and cards use the shared roles; record approved exceptions in the task brief.

Keep the current checkpoint short and verifiable; preserve detailed evidence in separate records or immutable GitHub links. Update only at meaningful state changes, not every command. Never remove unresolved acceptance, security findings or owner decisions to meet a size target. Keep one writer per slice; the coordinator owns the routing file and shared paths. For merged work follow [post-merge sync](../.github/POST-MERGE-SYNC.md); for tasks that do not require merge follow [non-merge completion](../.github/POST-MERGE-SYNC.md#non-merge-completion). Verify actual acceptance before any authorized archival. Do not treat a merged PR as acceptance of every linked issue.
