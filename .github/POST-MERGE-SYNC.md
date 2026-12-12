# Post-merge sync

1. Confirm that GitHub shows the PR as merged into `main` by the authorized Squash Merge. Verify the actual squash SHA, exactly one parent equal to the verified pre-merge main, and the expected reviewed delivery tree. Record those identities and changed paths; verify that the squash is in live main ancestry. If the parent, tree, method or ancestry differs, or the evidence is unavailable, stop and report before sync or completion; do not rewrite main or initiate recovery without separate owner authorization.
2. Inspect the local branch and worktree with `git status --short --branch --untracked-files=all` and `git worktree list`. Preserve local changes and use the worktree where `main` is checked out.
3. Where a clean local checkout is available, fast-forward `main` from the intended `origin`.

   ```bash
   git fetch origin
   git switch main
   git merge --ff-only origin/main
   git status --short --branch
   ```

4. Where local synchronization was possible, compare `git rev-parse HEAD` and `git rev-parse origin/main`. Verify that the GitHub merge SHA is present in local `main` and inspect the expected files. If the branches diverge or the checkout has local changes, preserve the work and resolve the discrepancy before continuing. For connector-only work, record local synchronization as pending; do not claim it occurred.
5. Record applicable post-merge checks and verify task-level acceptance against its criteria. A merged PR establishes delivery, not completion of outstanding device, release or other task acceptance. Keep unmet checks open in the applicable task or a separately authorized follow-up record; do not mark them passed.
6. Reconcile the canonical GitHub Project item using the [Project tracking guide](PROJECTS.md), within authorized write scope. Verify the merge result, remaining acceptance and actual item status before updating it, then read back the result. A merged PR card may show Done while its tracking Issue remains In Progress, In Review or Blocked. If a needed update is unauthorized, unavailable or unverified, record `PENDING_SYNC` with the intended fields and reason; this is not successful synchronization or permission to close an incomplete task. Issue closure requires separate owner authorization.
7. Only after applicable task acceptance is satisfied and the Project reconciliation outcome or `PENDING_SYNC` is recorded, archive completed task records and clear or update [the current task pointer](../.ai/current.md) in an authorized repository change. If acceptance remains pending, retain the open task or its separately authorized follow-up. Obtain separate authorization before deleting a branch.
