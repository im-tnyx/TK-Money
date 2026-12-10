# C8d.3a disposable Account diagnostic reservation correction

| Field | Value |
| --- | --- |
| Status | Candidate; physical acceptance blocked |
| Objective | Distinguish and safely address native Account diagnostic reservation failures without touching retained storage |
| Implementation owner | ChatGPT, bounded diagnostic correction, owner-authorized continuation |
| Coordinating owner | Repository owner |
| Approval evidence | Owner requested correction after reporting both blocked results |
| Branch / base SHA | feat/finance-domain-foundation / 660f58ac4796dfe84988b7b3717d60e86afd00f5 |
| PR | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking Issue | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), open |
| Project sync | PENDING_SYNC, 2026-12-10 IST; direct Project #3 item unavailable; retain intended Blocked and existing metadata |

## Evidence and scope

- [Original exact-source diagnostic APK](https://github.com/im-tnyx/TK-Money/actions/runs/48598437758) verified build and artifact. Owner's local checksum matched CI: cf71581854d851539fbe449bb80d7900713f2520f6cf19130ced25b9ad4f64ca. Owner photos show source 660f58ac4796dfe84988b7b3717d60e86afd00f5, native app launch, `Account safety: blocked / reservation` after two or three taps, and `Account restart: blocked / reservation` after reported Force Stop/relaunch and one restart tap. First attempt outcome, device model and OS not available. No physical SQLite test PASS or specific underlying cause established. Preserve old diagnostic app and sandbox; do not clear, delete, reinstall over it, or touch Expo Go / Tanik data.
- Exact pinned Expo FileSystem 58.0.16 source inspected: Directory uses Paths.join, Android native URI getter uses the underlying URI, Android directory creation uses mkdir when intermediates=false and rejects existing directories without overwrite. The previous shared reservation stage obscured directory creation, URI/path validation and file existence; the first result was overwritten by repeated taps. Treat single-slash local file URI handling as a compatibility correction, not a proven root cause.
- Scope: `scripts/native/storage-diagnostic-entry.tsx.txt`, `tests/native/account-safety-fixture.ts`, `tests/data/account-safety-fixture.test.ts` and this brief only. Use the trusted app document root, explicitly constructed fixed direct child and exact normalized identity comparison; accept authority-free file:/ and file:/// spellings, reject malformed/encoded/traversal paths. No arbitrary path, fallback location, permission expansion, reuse, delete, overwrite, idempotent create or restart creation. Classify directory and database checks separately with bounded codes, never raw native exception or absolute path in displayed error. Retain per-action results for this process and disable fresh Account run after its first attempt in that process. Keep scratch directory/name, actual native safety assertions and other fixtures intact. Existing commit-derived diagnostic app ID creates a new sandbox for a new build. No changes to product UI, provider, financial data, migrations, dependencies, protected workflows, signing or production activation.
- Related [C8d.3 record](2026-12-10-account-native-integration.md#c8d3-native-safety-gate-verification-2026-12-10-ist) and [device checklist](../../docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md). Preserve primary current task pointer.

## Validation and review

- Exact prior HEAD mobile CI [48595022945](https://github.com/im-tnyx/TK-Money/actions/runs/48595022945) passed 1939/1939 tests; TypeScript, both bundles and attribution fixture passed; required App integrity failed (existing protected mobile.yml and storage-diagnostic-apk.yml). Existing native C8d, advisory, identity, independent review and C2 gates stay open.
- 47 focused in-memory assertions passed using the exact candidate pure reservation helpers with TypeScript annotations removed, injected structural FileSystem fakes, including both URI forms, one-shot exclusive creation, distinct failures, unsafe path rejection and inspect-only admission. Four added file-backed test cases await locked CI; no native runtime, full repository tests, TypeScript compiler or git diff --check run in connector-only session. Local worktree and Project item unavailable. Independent review pending. Exact candidate tree/blob and parent verification required before normal expected-head publication.

## Handoff

Verify fresh exact-head CI, then owner-authorized existing diagnostic build trigger on the same PR; verify source SHA, artifact hash and separate new app ID. On physical Android tap fresh Account fixture once and record the result; only a PASS permits full force-stop/restart inspection. If blocked, preserve the fresh sandbox and report the specific code. iPhone diagnostic and retained V3 checklist evidence remain separate. V3 stays selected; V10 and production remain blocked. No merge, protection change, secret access or production dispatch.
