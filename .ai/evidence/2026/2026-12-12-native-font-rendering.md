# D04.6b.1 — native custom-font rendering

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-12-native-font-rendering.md); earlier path-retention statements refer to their original checkpoint. Preserve unresolved gates and all original evidence; only documentation link destinations are rebased. Project/local sync remains PENDING_SYNC where recorded in the active follow-up.

> **HISTORICAL EVIDENCE — 2026-12-13 IST classification.** D04.6b.1 local font-rendering evidence. PR #40 is the recorded synthetic V10 delivery. The exact native font root cause, device metadata, six-weight comparison and Android/iOS acceptance remain open as applicable; do not repeat the old local candidate instructions or mark them PASS. Start with the [compact Account handoff](../../tasks/active/account-persistence.md) and [canonical delivery acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). See also the [Mobile QA handoff](../../tasks/active/mobile-qa-build.md) for outstanding QA/platform gates. All original status rows, assignments, instructions, headings and test results below are retained as evidence at their recorded revisions, not current authority or acceptance. [Immutable original](https://github.com/im-tnyx/TK-Money/blob/ef9cc789bc49069760f47baac423a28107658209/.ai/tasks/2026-12-12-native-font-rendering.md).

| Field | Value |
| --- | --- |
| Status | Local candidate; blocking native rendering acceptance and exact device root cause remain open |
| Objective | Preserve six-weight custom typography while correcting common native resolution and keeping recovery readable |
| Implementation owner | Codex; self-review and automated host evidence only |
| Coordinating owner | Repository owner |
| Approval evidence | Owner D04.6b.1 instruction and screenshots; no publication/build dispatch |
| Branch / base SHA | feat/account-v10-integration / 9ba339493de219c314d0477d0f9e9bc983b3423b |
| Base tree | 82f6a2c9250a6192e1fdc57f5758be31e0a70719 |
| PR / canonical Issue | Existing Draft https://github.com/im-tnyx/TK-Money/pull/40 / open Issue #9 |
| Project sync | PENDING_SYNC, 2026-12-12 UTC; live canonical Project #3 status unavailable; no metadata writes or Done claim |

## Required context and findings

Read root AGENTS.md, current pointer, theme guidance, finance rules, Project/review guides, preceding continuity brief, font loading/selection/static sources and installed Expo Font/RN native resolution. The old current pointer is a historical pre-publication snapshot; live PR head matches the owner baseline.

Owner reports that both custom fonts fail after the latest publication and System works. Screenshots show iOS; answer "Latest 27" does not establish the exact Expo Go build or served Metro revision. No existing Metro session was running here. Exact failing-device URL/build and physical native reproduction remain unavailable. Do not infer them from this checkout.

All twelve baseline Metro HTTP TTF responses match source SHA256. All twelve static files have valid Unicode cmap, unique internal PostScript names and nonzero English/digit/INR/USD/EUR/GBP/punctuation/minus glyphs. Font files and typography registration/resolution source are identical to the earlier delivered implementation (d27836d); the last publication changes SDK/Metro dependencies, not those files. Missing ASCII/INR glyphs and changed font bytes are ruled out in the controlled baseline; native alias/cache/SDK interaction on the failing phone is not conclusively attributed.

## Scope and decisions

- iOS uses installed SDK 58's existing multi-face registration API: one app-scoped family, all six ordered static files and numeric semantic weights. Its native loader publishes the family alias only after processing all files. New aliases avoid reusing the old per-face alias cache. This is a bounded candidate resolution correction, not proof of the failing device's cause.
- Android (including API <29, where multi-face API exposes only the default face) and web retain independent static-face admission and resolution. Static sources, checksums, licenses, saved preference keys/values, existing per-family cache/exclusivity, atomic visible switch and five-second waiter remain unchanged. No unload/cache deletion or storage reset.
- Central FontRecoveryTypography purpose scope keeps the font chooser's names/header/actions and retry notice on System independently of native glyph success. It does not change selected/persisted/resolved preferences or app typography. No per-screen hardcoded font styles, token/geometry/color changes or new dependency. Custom choice labels are recovery controls, not unsafe preview probes.
- Allowed paths: centralized theme resolution/registration/provider and guidance; font chooser/retry composition; focused Theme/Preview tests and pinned font metadata fixture; current pointer/brief. No Account/storage/runtime/schema/migration/financial/navigation/protected-workflow changes.

## Validation and review

Baseline asset/cmap/name/weight/financial-digit analysis, actual Metro bytes, registration/loading contracts, full locked validation, both JS exports and exact final candidate/patch are recorded externally in /workspace/d046b1-review. Focused regressions cover six-weight iOS registration/style agreement, incomplete family rejection, legacy Android/web preservation, immutable asset identity/cmap and delayed/rejected/cached family switching.

Evidence is host/controller/source and HTTP/exported bytes. Font.loadAsync/isLoaded and JS exports do not prove glyph rendering. No independent review or physical iOS/Android acceptance is claimed. Exact native root cause and reproduction-to-correction comparison remain blocking; do not publish or mark accepted on host checks alone.

Executed local checks: locked npm ci, current online Expo compatibility, TypeScript, Domain 263/263, Data 879/879, Theme 305/305, Preview 555/555, attribution fixtures 501/501, integrity fixtures 18/18 and Android/iOS JS exports PASS; zero failed/skipped/cancelled/todo. Focused font run 41/41. Unique app tests 2002; guard-inclusive 2521, without double-counting nested bridges. Full and production audits retain six moderate affected entries/five advisories, zero high/critical; no waiver. No dependency/lockfile, TTF/license, typography token, Account/storage or protected changes. Existing install-script policy warning remains open. Exact tree, patch, all twelve baseline/candidate HTTP checksums, export identities and full logs are external to avoid circular tree hashing.

## Handoff

Return local patch/tree and complete evidence. Obtain the exact served URL/commit, Expo Go build and iOS version, then compare baseline/candidate rendering for every family/weight, English, digits, supported symbols, negative/grouped/decimal amounts, cold startup/runtime/cache/process restart/offline. Preserve native acceptance/security gates and Project PENDING_SYNC. No push, commit, merge, new PR, APK dispatch or production activation.
