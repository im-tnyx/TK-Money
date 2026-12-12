# Data boundary instructions

Scope: `src/data/` and descendants. Inherit [root agent instructions](../../AGENTS.md). This is a routing and implementation boundary, not storage activation or schema approval.

## Layer ownership

- Keep persistence and external adapters behind data interfaces: `preferences/` for approved non-sensitive preference storage, `market/` for approved public display reference quotes, `sqlite/` for database adapters, schema/migration and ownership mechanics, and `accounts/` for account repository/journal mapping. Inspect actual module interfaces before changing them.
- Keep financial arithmetic and business invariants in pure `src/domain/` modules under [finance rules](../../.ai/core/finance.md). Do not duplicate them in SQL or adapters, import screens, or place financial rules in display preference code. Native/device integration belongs to the approved platform/composition boundary, not a second financial storage implementation.
- Currency preferences/reference rates are display-only. Follow [currency preferences](../../docs/architecture/CURRENCY-PREFERENCES.md); no unapproved polling, persistent quote cache, conversion/posting, credentials or data transfer.

## Storage and recovery

- For Account storage changes, read [persistence contract](../../docs/architecture/ACCOUNT-PERSISTENCE.md), [storage security/recovery](../../docs/architecture/ACCOUNT-STORAGE-RECOVERY.md) and relevant approved group/domain rules. Verify scope notes, decision status and actual source; historical proposals are not approval.
- Preserve versioned schema/codec compatibility, immutable committed evidence and operation identity. Where applicable, keep serialized transaction and journal/result atomicity, exact replay, stale/conflict rejection and verified read projection. A failed or ambiguous operation must not become a fresh write or fake success; preserve the original recovery path.
- Keep unknown/corrupt, incompatible, busy or ambiguous storage states fail-closed. Do not reset/delete/recreate data, silently downgrade or switch to an old owner, manufacture a balance or replace a missing encryption key as a workaround. Preserve data and obtain reviewed disposition.
- A staged driver/migration, host fixture or synthetic PASS is not proof of active database selection, encrypted native storage, backup exclusion or production recovery. Consult the [Account handoff](../../.ai/tasks/active/account-persistence.md). No retained-file migration, production activation, new key custody, backup/export or schema/financial policy change without owner-approved scope. Do not promote a proposed SQLCipher/native policy to implemented behavior.

## Focused validation

Run applicable `npm run test:data`, `npm run test:domain`, `npm run typecheck` and integration/preview tests through the declared toolchain. Cover affected compatible versions, constraints, rollback, operation replay/conflict, read/write admission, interrupted/uncertain results and recovery. Keep exact fixture, environment, SHA and platform provenance. Distinguish pure/source/host execution from actual native Android/iOS file, process, key and backup behavior; use synthetic fixtures and redacted evidence. Follow [workflow](../../.ai/core/workflow.md) and preserve every separate security and activation gate.
