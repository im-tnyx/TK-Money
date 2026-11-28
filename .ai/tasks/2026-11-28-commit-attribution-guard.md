# Commit attribution guard

| Field | Value |
| --- | --- |
| Status | Ready for review |
| Objective | Enforce the TK Money commit attribution policy on pull requests to `main` with the existing Tio Attribution Guard App |
| Implementation owner | Codex, guard implementation |
| Coordinating owner | Repository owner |
| Approval evidence | Owner requested the TK Money guard and confirmed reuse of the existing GitHub App on 2026-11-28 |
| Branch / base SHA | `ci/commit-attribution-guard` / `efced0c33215f11a6f67915740dd7f12f3fcde41` |
| Last implementation commit | Tracked by the head of the implementation PR |
| PR | [TK-Money #2](https://github.com/im-tnyx/TK-Money/pull/2) |

## Required context

The [repository policy](../../AGENTS.md#git-and-publication) keeps agent records in task notes and prohibits automated AI self-credit in Git and PRs. The source pattern is the [Tio-Workspace attribution guard](https://github.com/im-tnyx/Tio-Workspace/blob/f2e8b72d27faa10a4d6ca8af2e8c61d24ffcc950/docs/26-COMMIT-ATTRIBUTION-GUARD.md).

## Scope and decisions

- Add the scanner, freshness and integrity scripts, regression fixtures, and the trusted, advisory and post-merge GitHub Actions workflows.
- Document App installation, trusted environment, rollout, evidence and maintenance in the [activation guide](../../docs/commit-attribution-guard.md). Keep the App and ruleset as owner-controlled settings.
- Reuse App ID `5032971`. Publish separate attribution and integrity checks. Use an owner-only GitHub bypass on the reviewed PR merge for guarded path changes. The attribution check remains required under its separate ruleset.
- Acceptance requires passing fixtures, App-owned success and failure on disposable PRs, and two App-pinned required checks in active `main` rulesets. Verify the PR-only bypass when two PRs share a head. Final merge messages need an owner review and a post-merge audit.

## Validation and review

- [Review of `08bea91`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240164992) found that a successful integrity check could be shared by another PR on the same head and that punctuation after a structured credit escaped the scanner. The follow-up separates the App checks, moves exceptions to GitHub's PR merge control and extends structured credit parsing.
- On `2b65dfe`, local Linux Bash and Git passed 142 attribution and freshness fixtures and 13 integrity fixtures. The two new punctuation cases failed with the previous scanner and passed after the fix. Mocked check publication verified separate conclusions, a shared guarded head staying red, and failure on a stale base. The PR records the published head and GitHub workflow evidence.
- [Review of `2b65dfe`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240419679) confirmed the earlier fixes in code and flagged stale result publication, missed push audits and a Cursor mailbox matching gap. The follow-up gates App publication on a verified head and fresh base, adds scheduled and manual catch-up audits on `main`, and recognizes the exact Cursor mailbox independently of display name.
- On `5ac590d`, local tests passed 146 attribution and freshness fixtures and 13 integrity fixtures locally. The prior scanner missed both new Cursor mailbox cases. Disposable Git tests verified stale head rejection and scheduled or manual recovery of an earlier missed push range. The PR records the exact published head and GitHub fixture results.
- [Review of `5ac590d`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240533654) confirmed the three follow-up fixes and identified the Copilot App bot alias. The scanner now recognizes the exact alias and its [GitHub noreply address](https://github.com/Z3Prover/z3/commit/51301415688145ddba91c51807e779af559fbeef.patch) independently.
- On `d857dd8`, local Linux Bash and Git passed 150 attribution and freshness fixtures and 13 integrity fixtures. The previous scanner missed all three new bot identity cases. The PR records the exact published head and GitHub fixture results.
- [Review of `d857dd8`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240607414) confirmed the Copilot fix and found a trusted checkout attributes gap and missed email-free AI co-author roles. The follow-up protects both applicable attribute paths and uses one role classifier for parsed trailers and credit lines in the message body.
- On `8fc41ec`, local Linux Bash and Git passed 154 attribution and freshness fixtures and 15 integrity fixtures. The prior guard missed both checkout attributes and all three email-free AI co-author cases, including a folded trailer. The PR records the published head and GitHub fixture results.
- [Review of `8fc41ec`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240684105) confirmed the earlier fixes and requested matching explicit co-author roles with email, unfolding credit fields in the message body and preserving an empty committer email. The scanner now handles those cases while keeping Git's inspection failures distinct.
- On `9f68832`, local Linux Bash and Git passed 160 attribution and freshness fixtures and 15 integrity fixtures. Four new cases failed on the prior revision. A simulated Git identity read failure still returned inspection error status. The PR records the published head and GitHub fixture results.
- [Review of `9f68832`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240757138) confirmed the preceding fixes and identified inconsistent explicit-role handling and complete credits followed by indented text. The scanner now uses the same name and mailbox classification for recognized credit fields and free-form credits with email. The body scan checks the initial and unfolded values.
- On `a67c462`, local Linux Bash and Git passed 168 attribution and freshness fixtures and 15 integrity fixtures. Eight new cases failed on the preceding revision. Existing folded human credit fixtures still pass. The PR records the published head and GitHub fixture results.
- [Review of `a67c462`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240824117) verified the earlier fixes and identified a folded human-name false positive and missing explicit role coverage in Git metadata. The scanner now resolves a complete name and mailbox before using the first-line fallback and applies one exact name classifier to credits and Git author and committer fields.
- On `f8a9bb3`, local Linux Bash and Git passed 176 attribution and freshness fixtures and 15 integrity fixtures. Five of the added regressions reproduced on the preceding scanner. The PR records the published head and GitHub fixture results.
- [Review of `f8a9bb3`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240884494) confirmed the metadata and mailbox fixes and found two email-free folding cases. The scanner now checks wrapped names as a unit and ends the credit before an indented note label, explanatory sentence, or separate credit.
- On `7ae400e`, local Linux Bash and Git passed 183 attribution and freshness fixtures and 15 integrity fixtures. Six of the added cases failed on the previous revision. The PR records the published head and GitHub fixture results.
- [Review of `7ae400e`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240955250) confirmed that wrapped email-free human names pass and identified completed roles followed by ordinary prose and terminal notes containing additional addresses. The scanner preserves an exact completed role and checks the mailbox adjacent to the credited name.
- On `db612a6`, local Linux Bash and Git passed 187 attribution and freshness fixtures and 15 integrity fixtures. Three of the added cases failed on the prior revision, and the earlier wrapped human-name fixtures still pass. The PR records the published head and GitHub fixture results.
- [Review of `db612a6`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7241085959) confirmed the prior fixes and found three remaining cases. Terminal trailers retain their physical line boundaries. Claude matching uses numeric versions and supported qualifiers. Complete versioned model credits survive subsequent indented notes.
- On `f5807d5`, local Linux Bash and Git passed 196 attribution and freshness fixtures and 15 integrity fixtures. Six new cases failed on the previous revision. The PR records the published head and GitHub fixture results.
- [Review of `f5807d5`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7241204323) confirmed the prior fixes and reported three cases. The scanner separates contact instructions from folded mailboxes, accepts explicit negative declarations, and recognizes versioned model names before a supported role suffix.
- On `af86cde`, local Linux Bash and Git passed 209 attribution and freshness fixtures and 15 integrity fixtures. Eight new cases failed on the previous revision. Controls preserve intentionally folded mailboxes and reject positive or unknown declarations and independent prohibited credits. The PR records the published head and GitHub fixture results.
- [Review of `af86cde`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7241740455) confirmed the prior fixes and found three cases. Completed negative values now end their field. Parenthetical contact notes are excluded before mailbox extraction, and role suffix matching excludes separator whitespace from the captured model name.
- On `69cfd96`, local Linux Bash and Git passed 219 attribution and freshness fixtures and 15 integrity fixtures. Eight of the new cases failed on the prior scanner. Controls preserve a credited automation mailbox and detect an independent indented credit after a completed negative declaration. The PR records the published head and GitHub fixture results.
- [Review of `69cfd96`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7242122734) identified Markdown list parsing, role classification and live PR state verification before publication. The scanner now recognizes common list markers and shares the supported role list. The workflow validates the open PR, target repository and branch, head and current base immediately before each App write. The guide covers interrupted publication.
- On `3e0802c`, local Linux Bash and Git passed 229 attribution and freshness fixtures and 15 integrity fixtures. Nine new cases failed on the prior scanner. Fourteen mocked publication scenarios covered live metadata changes, interruption after the first write and a stale main ref. The PR records the published head and GitHub fixture results.
- [Review of `3e0802c`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7242375483) confirmed the prior fixes and found that an indented sibling list item could hide a credit. Folding now stops at the same Markdown list markers that the field parser recognizes.
- On `a020339`, local Linux Bash and Git passed 232 attribution and freshness fixtures and 15 integrity fixtures. The previous scanner missed the two new sibling-list AI credits. The wrapped human-name control passed.
- [Inline review of `a020339`](https://github.com/im-tnyx/TK-Money/pull/2#discussion_r4728085024) found that free-form credits missed wrapped identities. Free-form and structured credits now use the same continuation rules, including the folded mailbox, note and Markdown list boundaries.
- Local Linux Bash and Git passed 240 attribution and freshness fixtures and 15 integrity fixtures. Six new cases failed on the preceding scanner. They cover wrapped model and human names, a prefix on its own line, list siblings and a folded mailbox.
- Follow-up by Codex on `a78a6cd` addressed one P2 finding. Free-form credits now classify the captured name and mailbox separately from trailing parenthetical notes. Three of the six added fixtures reproduced the failure on that head. Codex self-reviewed the patch and verified 246 attribution and freshness fixtures, 15 integrity fixtures, Bash syntax and `git diff --check` on Linux with Bash 5.2.37 and Git 2.56.1.
- Follow-up review and live activation are pending. Merge requires separate owner authorization.

## Handoff

Record the tested head and check evidence. Follow the activation guide after the reviewed workflow reaches `main`.
