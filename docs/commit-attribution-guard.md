# Commit attribution guard

TK Money keeps agent ownership and handoff history in task briefs under `.ai/tasks/`. Keep AI self-credit out of commits, pull requests, final merge messages and release notes. Preserve legitimate human author and committer identities, co-authors and sign-offs. See [agent instructions](../AGENTS.md#git-and-publication).

## What the checks cover

- The scanner checks the author, committer and full message of every commit in the selected range. It recognizes known AI display names, supported model patterns and automation mailboxes, including Claude Code, Cursor and OpenAI Codex. It examines co-author trailers, signed-off, assisted and generated credits, including structured fields in Markdown lists and explicit credits in the middle of a message. Wrapped names are read as one credit. A complete recognized AI role or versioned model ends the folded credit. Terminal trailers retain line breaks so note boundaries apply throughout the message. A bracketed mailbox is evaluated with the credited name. An indented contact instruction or a same-line parenthetical contact note is kept separate from the mailbox. The scanner accepts completed explicit negative values `false`, `no` and `0` on `AI-assisted`, `AI-generated` and `Model-assisted` declarations. It checks other credits independently. Review ambiguous or unfamiliar identities manually.
- The trusted workflow runs on `pull_request_target` for `main`. It uses the base commit's code and fetches the PR head as Git objects. The existing `tio-attribution-guard` App publishes separate attribution and integrity results. Immediately before each write, the workflow verifies the live PR is open, targets this repository's `main`, and still has the scanned head and current base. A protected path change always fails the integrity check. The fixture workflow tests proposed changes with read-only repository permissions.
- The guard covers commit metadata and messages. Review PR titles and descriptions, release notes and proposed file content separately. Inspect the complete final squash or merge message before confirming the merge. The `Post-merge attribution audit` scans each push to `main` and runs a catch-up scan daily at 03:23 UTC. Scheduled and manual runs rescan from the bootstrap base `efced0c` through the selected `main` commit, including commits whose push audit was skipped. Run the workflow manually on `main` if the schedule is delayed or disabled.

## Verify locally

Run from the repository root with Bash and Git. The guard scripts and fixtures live in `scripts/attribution-guard/`. Scripts for other tooling can use sibling directories under `scripts/`.

```bash
bash scripts/attribution-guard/check_commit_attribution_test.sh
bash scripts/attribution-guard/check_guard_integrity_test.sh
bash scripts/attribution-guard/check_commit_attribution.sh origin/main HEAD
```

The scanner exits with `0` for a clean range, `1` for prohibited attribution or `2` for an invalid invocation or an inspection failure.

## Owner activation

1. Use the existing [Tio Attribution Guard installation](https://github.com/settings/installations), App ID `5032971`, which the owner has chosen to retain on **All repositories**. This is an owner-accepted deviation from a selected-repository installation. Verify the App's declared Checks read/write, Contents read, Metadata read and Pull requests read permissions. The owner manages and rotates its credentials. An installation token requested by this workflow is scoped to `im-tnyx/TK-Money`; that token scope does not reduce the authority of the shared private key. Disclosure of the key could affect other repositories covered by the installation.
2. In [TK-Money environments](https://github.com/im-tnyx/TK-Money/settings/environments), use `attribution-guard-trusted` with deployments allowed from the selected branch `main` only. Set environment variable `ATTRIBUTION_GUARD_APP_CLIENT_ID` and environment secret `ATTRIBUTION_GUARD_APP_PRIVATE_KEY` from the owner's credential store for the existing App. Keep the private key in the environment secret and restrict its use to the trusted workflow. The workflow requests a TK-Money-scoped installation token with Checks write. Review changes to the trusted workflow and environment access with the shared-key risk in mind.
3. Review the bootstrap PR and confirm the fixture results for its current head. After separate owner merge authorization, land the reviewed workflow on `main` under the existing branch rules. Wait for both App checks on a subsequent PR before making them required.
4. Use disposable PRs targeting the current `main` to verify the expected results. A clean human-credit PR passes both checks. A PR with prohibited AI credit and ordinary file changes fails attribution. A clean PR changing a guarded path fails integrity. Verify both App check names, exact head SHA, App ID `5032971` and conclusions.
5. In [TK-Money rulesets](https://github.com/im-tnyx/TK-Money/rules), configure two active branch rulesets targeting `main`.
   - In the main protection ruleset, require pull requests and the `Commit attribution guard` check from App ID `5032971` with strict up-to-date checks. Keep the bypass list empty. Preserve existing review and force-push protections.
   - In a separate ruleset, require only `Attribution guard integrity` from App ID `5032971`. Grant the repository owner a **For pull requests only** bypass. If GitHub offers a repository admin role as the bypass actor, verify that its members match the intended authority. Keep the App and other automation out of the bypass list. See [GitHub's ruleset bypass documentation](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository#granting-bypass-permissions-for-your-branch-or-tag-ruleset). Per-rule audit and complete role membership require separate verification.
6. Verify that an obsolete or cancelled run leaves its old head's existing checks alone, and that stale heads and same-name checks from a different source cannot satisfy the rules. Open two disposable PRs from distinct branches at the same guarded-change SHA. Confirm that both see a failing integrity check and that the default merge path blocks both. If the owner separately authorizes merging a reviewed guard change, record the bypass on that PR and verify that the App did not publish integrity success on the shared SHA. Keep the other PR unmerged. Confirm that a failed attribution check still blocks merge even for the authorized integrity bypass actor. Record rule IDs, tested head SHAs, checks and outcomes in the task brief before marking the guard enforced.

Before every merge decision, independently verify both check runs against the **exact reviewed PR head SHA** and App ID `5032971`; do not rely solely on green `Required` labels in the merge UI. Confirm attribution success and integrity success, or record a separately authorized PR-only integrity bypass for a reviewed protected change. A same-name GitHub Actions check is not evidence of an App-owned result. Recheck after any head change. Replace `PR_HEAD_SHA` with the full SHA from the pull request.

```bash
gh api "repos/im-tnyx/TK-Money/commits/PR_HEAD_SHA/check-runs" \
  --jq '.check_runs[] | select(.name == "Commit attribution guard" or .name == "Attribution guard integrity") | {name, head_sha, app_id: .app.id, conclusion, html_url}'
```

## Interrupted check publication

GitHub records the two App results through separate API calls. Cancellation, a state change or an API failure between requests can leave only one result from that run. A result already recorded remains attached to its verified head SHA. The observed missing integrity result blocked a test PR; enforcement when only one App result exists remains partly unverified. Verify both required check names, App ID `5032971`, conclusions and exact current PR head before merging.

If the PR is still open on `main` at the same base and head, rerun the trusted workflow. When refs or target change, use a fresh PR event such as updating the head or retargeting to `main` so the run scans the current state.

## Changes to protected files

The guard protects all GitHub workflows, the entire `scripts/attribution-guard/` directory, the PR template, this guide, `AGENTS.md` and the checkout attributes in `.gitattributes` and `scripts/.gitattributes`. Git can apply those attributes to trusted scripts at checkout even when their recorded contents are unchanged. Its integrity result remains a failure for guarded changes through retries and across PRs sharing the head SHA. For a legitimate change, independently review the exact PR head and record the owner's merge authorization on that PR. Verify App `5032971` attribution success on that exact head and confirm in the runner log that the integrity failure is solely the reviewed protected path change. The owner then explicitly uses GitHub's PR-only bypass for the **integrity ruleset** in that PR's merge UI. Re-review any new head before merging. Record the merge and ruleset bypass evidence in the task brief.
