# TK Money agent instructions

Repository: `im-tnyx/TK-Money`

TK Money is an offline-first personal finance app planned for Android and iOS. The planned stack is React Native, TypeScript, and Expo, with Expo Go for initial device testing. The repository is at the documentation stage. The app scaffold is the first implementation milestone.

## Start or resume work

1. Verify the repository, branch, HEAD, and working tree. Preserve unrelated work.
2. Read [`.ai/current.md`](.ai/current.md). If it names an active task, read that brief and the files it lists under Required context.
3. Check the scope and authority for the requested action. Inspect the relevant source, configuration, and linked GitHub records before relying on status or validation notes.
4. Keep one implementation owner per task. Record a change of owner and the relevant commit SHA in the task brief before resuming implementation.

Source and configuration establish actual behavior. Approved product and architecture decisions establish intent. Task notes carry scope, evidence, and the next action across sessions.

## Scope and permissions

- Read-only inspection and planning can proceed when requested. Owner approval defines the scope for implementation. An issue, design proposal, passing check, or review comment supplies context and evidence.
- Routine implementation and validation within the approved scope can proceed. Bring scope expansions, changes to approved finance contracts, persistent data migrations, and new identity or cloud features back to the owner for a decision.
- Follow the requested branch and publication scope. Obtain separate, action-specific owner approval for merging a PR, rewriting published history, deleting branches, or changing GitHub protection settings.
- Keep Expo Go compatibility within the approved mobile scope. Verify the installed Expo SDK and dependency support before adding a package. Record platform-specific limitations and device checks.

## Finance and data

- Follow the [finance rules](.ai/core/finance.md) for ledger records, balances, currencies, and EMI calculations. Keep financial calculations out of screen and navigation code.
- Keep financial records on the device for the planned offline workflows. Authentication, cloud storage, backup, sync, and third-party transfer of financial data require separate scope and a documented data and recovery policy.
- Keep secrets and real financial records out of commits, task notes, logs, issues, PRs, and screenshots. Use synthetic records for examples and tests.

## Validation and review

- For documentation, check changed paths, relative links, form YAML where applicable, and `git diff --check`. Once the app scaffold exists, use its documented scripts to validate changed behavior.
- Report the exact commit and checks performed. Identify unrun checks and pending device validation. Keep review findings, formal GitHub approvals, and owner merge authorization in their respective records.
- Preserve legitimate Git author and committer identities. Omit automated AI self-credit and AI co-author trailers from commit and PR messages.
- Follow the [PR template](.github/PULL_REQUEST_TEMPLATE.md), [review guide](.github/REVIEW_GUIDE.md), and [post-merge sync guide](.github/POST-MERGE-SYNC.md) for those actions.
