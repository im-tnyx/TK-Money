# Post-merge sync

1. Confirm that GitHub shows the PR as merged into `main`. Record the merge commit SHA and changed paths. Use the GitHub merge SHA for a squash merge.
2. Inspect the local branch and worktree with `git status --short --branch --untracked-files=all` and `git worktree list`. Preserve local changes and use the worktree where `main` is checked out.
3. From a clean checkout with the intended `origin`, fast-forward local `main`.

   ```bash
   git fetch origin
   git switch main
   git merge --ff-only origin/main
   git status --short --branch
   ```

4. Compare `git rev-parse HEAD` and `git rev-parse origin/main`. Verify that the GitHub merge SHA is present in local `main` and inspect the expected files. If the branches diverge or the checkout has local changes, preserve the work and resolve the discrepancy before continuing.
5. Record applicable post-merge checks. Archive the completed task and clear or update [the current task pointer](../.ai/current.md) in an authorized repository change. Obtain separate authorization before deleting a branch.
