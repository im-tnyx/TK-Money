# D04.6c.3 — Account Groups PR #40 main synchronization

> **HISTORICAL EVIDENCE — 2026-12-13 IST classification.** D04.6c.3 branch synchronization evidence. PR #41 delivered the reviewed infrastructure baseline and PR #40 delivered synthetic development V10. The old local merge/hosted-check status below is historical; preserve its exact revisions and outstanding native and security evidence. Start with the [compact Account handoff](active/account-persistence.md) and [canonical delivery acceptance](2026-12-12-finance-account-delivery-acceptance.md). All original status rows, assignments, instructions, headings and test results below are retained as evidence at their recorded revisions, not current authority or acceptance. [Immutable original](https://github.com/im-tnyx/TK-Money/blob/ef9cc789bc49069760f47baac423a28107658209/.ai/tasks/2026-12-12-account-groups-main-sync.md).

| Field | Value |
| --- | --- |
| Status | Local merge validated; exact-head hosted checks pending publication |
| Objective | Merge reviewed infrastructure main into existing Draft Account PR without rewriting history |
| Implementation owner | Codex; local self-review and automated checks |
| Approval evidence | Owner requested D04.6c.3 publication conditional on validation; no PR merge or APK dispatch |
| PR / original HEAD | [Draft PR #40](https://github.com/im-tnyx/TK-Money/pull/40), `bc648bb6f1f5cd2c95ebe4b8b13b123b22dc50f3` |
| Main | [PR #41](https://github.com/im-tnyx/TK-Money/pull/41) merged as `1aa38a3973aeec83cc4290544ed85317ea568288` |
| Tracking | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), Project #3 status Blocked; read 2026-12-12 UTC, no Project field change |

Main was fast-forwarded from the existing local main after remote SHA verification. The same repository's PR branch was merged with two parents and no force push. The prior `work` branch was preserved. At the merged tree, `package.json`, `package-lock.json`, and `.github/workflows/mobile.yml` match reviewed main byte-for-byte; no additional protected workflow path changed relative to main.

Five conflicts were resolved. `.ai/current.md` now records the PR #41 delivery, PR #40's ongoing Account work and open acceptance gates. Native preparation and workspace scripts use main's central exact two-tuple policy, which subsumes PR #40's Expo 58.1.3-only checks and retains exact source, template, integrity, signing and provenance controls. The native test retains main's installed-policy check. The workspace regression fixture exercises both reviewed Expo 58.1.2 and 58.1.3 tuples, and rejects an unreviewed version and integrity/source drift. Account feature, SQLite startup, font, keypad and direct Save source remains as reviewed on PR #40.

Local validation on Node 24.22.3 and npm 11.19.1: locked `npm ci --ignore-scripts`, Expo dependency check, TypeScript, Domain 267/267, Data 891/891, Theme 316/316, Preview 566/566, attribution fixtures 501/501, integrity fixtures 18/18, Android and iOS JS exports, and `git diff --check` all pass. Preview used credential-free process environment and a checksum-verified temporary OpenJDK 17 for the signing fixture. The first preview attempt was invalidated by an ambient `GH_TOKEN`; final complete run has zero failures or skips. Installed 58.1.3 native package/template bytes and both baseline fixture tuples pass the central policy. These are host checks, not a compiled or device-accepted APK.

`npm audit --omit=dev` reports six moderate affected packages, zero high/critical; no dependency upgrade or waiver. Native iOS/Android font rendering, mounted Save/keyboard event order, SQLite cold-start/recovery, device interaction and independent financial/storage/security review remain open. Project #3 Issue #9 remains Blocked for those gates; no status transition is justified. APK candidate selection, build, signing, dispatch and production use remain separate owner decisions. After publication, recheck the branch's exact-head Mobile CI and App attribution/integrity checks and confirm PR #40 remains Draft.
