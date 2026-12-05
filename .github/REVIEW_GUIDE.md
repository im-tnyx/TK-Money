# TK Money PR review

1. Verify the target branch, exact PR head SHA, changed files, and approved task scope. Read the diff and confirm the validation refers to that revision.
2. Check docs and Issue Forms for working links, accurate implementation status, and consistent instructions. When an app change touches financial behavior, check the [finance rules](../.ai/core/finance.md) and the corresponding regression tests. For mobile changes, inspect Expo SDK compatibility and the reported Android/iOS evidence.
3. Record actionable findings with severity, file or line, impact, and a concrete correction. Mark issues that affect financial correctness, data privacy, or required acceptance criteria as blocking until resolved or explicitly dispositioned under the applicable rules.
4. Record whether the assessment was independent, self-review, or tool feedback. Use GitHub's recorded review state for formal approval and cite any separate owner authorization to merge. Recheck changed code and applicable validation if the PR head moves.

5. Check the [GitHub Project tracking guide](PROJECTS.md): canonical item, exact-head review evidence, actual status, open blockers and pending sync. Review approval alone must not mark the task Done or authorize a merge.

The templates document review evidence. Verify required reviews and checks against the rules GitHub currently enforces on the target branch.
