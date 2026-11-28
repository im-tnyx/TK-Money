# Commit attribution guard

TK Money keeps agent ownership and handoff history in task briefs under `.ai/tasks/`. Keep AI self-credit out of commits, pull requests, final merge messages and release notes. Preserve legitimate human author and committer identities, co-authors and sign-offs. See [agent instructions](../AGENTS.md#git-and-publication).

## What the checks cover

- The scanner checks the author, committer and full message of every commit in the selected range. It recognizes known AI display names, supported model patterns and automation mailboxes, including Claude Code, Cursor and OpenAI Codex. It examines co-author trailers, signed-off, assisted and generated credits, including explicit credits in the middle of a message. Review ambiguous or unfamiliar identities manually.
- The trusted workflow runs on `pull_request_target` for `main`. It uses the base commit's code and fetches the PR head as Git objects. It checks base freshness, guard integrity and commit attribution before the existing `tio-attribution-guard` App publishes success on the exact PR head. The fixture workflow tests proposed changes with read-only repository permissions.
- The guard covers commit metadata and messages. Review PR titles and descriptions, release notes and proposed file content separately. Inspect the complete final squash or merge message before confirming the merge. The `Post-merge attribution audit` reports findings after new commits reach `main`.

## Verify locally

Run from the repository root with Bash and Git.

```bash
bash scripts/check_commit_attribution_test.sh
bash scripts/check_guard_integrity_test.sh
bash scripts/check_commit_attribution.sh origin/main HEAD
```

The scanner exits with `0` for a clean range, `1` for prohibited attribution or `2` for an invalid invocation or an inspection failure.

## Owner activation

1. Add `im-tnyx/TK-Money` to the existing [Tio Attribution Guard installation](https://github.com/settings/installations). Use App ID `5032971` and verify that the App has Checks read/write and Metadata read. Keep the installation scoped to the selected repositories.
2. In [TK-Money environments](https://github.com/im-tnyx/TK-Money/settings/environments), create `attribution-guard-trusted` and allow deployments from the selected branch `main` only. Set environment variable `ATTRIBUTION_GUARD_APP_CLIENT_ID` and environment secret `ATTRIBUTION_GUARD_APP_PRIVATE_KEY` from the owner's credential store for the existing App. Keep the private key in the environment secret. The key can authenticate to the shared App installation, so limit access to the trusted workflow. The workflow requests a token scoped to TK-Money with Checks write.
3. Review the bootstrap PR and confirm the fixture results for its current head. After separate owner merge authorization, land the reviewed workflow on `main` under the existing branch rules. The App check starts with subsequent PR events. Wait for that first real App check before making it required.
4. Open disposable PRs against the current `main`. Verify that a clean human-credit commit succeeds and a prohibited AI-credit commit fails. On each exact PR head, check the run's `name`, `head_sha`, `app.id` and `conclusion`. Close the disposable PRs unmerged.
5. In [TK-Money rulesets](https://github.com/im-tnyx/TK-Money/rules), require pull requests for `main` and require `Commit attribution guard` from App ID `5032971` with strict up-to-date checks. Verify that no actor can bypass the attribution requirement. Preserve the existing review and force-push protections. Keep the fixture job and post-merge audit as independent signals.
6. Verify that a stale PR and a PR proposing unauthorized guard-file changes stay blocked. Confirm that a check with the same name from any other source cannot satisfy the requirement. Record the applied ruleset, PR head SHAs, App check links and outcomes in the task brief before marking the guard enforced.

To verify the App result, replace `PR_HEAD_SHA` with the full SHA from the pull request.

```bash
gh api "repos/im-tnyx/TK-Money/commits/PR_HEAD_SHA/check-runs" \
  --jq '.check_runs[] | select(.name == "Commit attribution guard") | {head_sha, app_id: .app.id, conclusion, html_url}'
```

## Changes to protected files

The guard protects all GitHub workflows, its own scripts and tests, the PR template, this guide and `AGENTS.md`. For a reviewed change to one of those paths, the owner sets `ATTRIBUTION_GUARD_CHANGE_APPROVED_PR_HEAD` in `attribution-guard-trusted` to `<PR number>:<full head SHA>`. Rerun the trusted check and clear the variable after merge or cancellation. A new commit needs fresh approval. This approval covers file integrity only. The attribution scan still has to pass.
