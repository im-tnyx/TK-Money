import { LOAN_MIGRATIONS } from './loan-migrations';
import type { Migration } from './schema';

/** Isolated additive Investment V10 candidate. Never registered in the
 * native opener. Rebuild only the verified empty shared create slot and
 * reproduce all twenty-three referring V9 triggers verbatim. Original
 * position and terms live in immutable canonical creation evidence. */
export const INVESTMENT_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...LOAN_MIGRATIONS,
  Object.freeze({ version: 10, sql: `
CREATE TABLE account_v10_empty_slots_guard (n INTEGER NOT NULL CHECK(n=0)) STRICT;
INSERT INTO account_v10_empty_slots_guard SELECT COUNT(*) FROM pending_account_create;
INSERT INTO account_v10_empty_slots_guard SELECT COUNT(*) FROM pending_bank_lifecycle;
DROP TABLE account_v10_empty_slots_guard;
DROP TRIGGER bank_lifecycle_insert_guard;
DROP TRIGGER bank_pending_insert_guard;
DROP TRIGGER pending_lifecycle_key_insert;
DROP TRIGGER pending_lifecycle_key_update;
DROP TRIGGER pending_create_v5_insert_guard;
DROP TRIGGER pending_create_v5_update_guard;
DROP TRIGGER card_outstanding_metadata_insert_guard;
DROP TRIGGER card_receipt_insert_guard;
DROP TRIGGER card_evidence_insert_guard;
DROP TRIGGER card_outstanding_evidence_insert_guard;
DROP TRIGGER card_outstanding_pending_insert_guard;
DROP TRIGGER card_outstanding_pending_update_guard;
DROP TRIGGER card_outstanding_pending_delete_guard;
DROP TRIGGER wallet_receipt_insert_guard;
DROP TRIGGER wallet_evidence_insert_guard;
DROP TRIGGER wallet_pending_insert_guard;
DROP TRIGGER wallet_pending_update_guard;
DROP TRIGGER wallet_pending_delete_guard;
DROP TRIGGER loan_receipt_insert_guard;
DROP TRIGGER loan_evidence_insert_guard;
DROP TRIGGER loan_pending_insert_guard;
DROP TRIGGER loan_pending_update_guard;
DROP TRIGGER loan_pending_delete_guard;
DROP TABLE pending_account_create;
CREATE TABLE pending_account_create (
  slot_id INTEGER NOT NULL PRIMARY KEY CHECK(slot_id=1),
  journal_version INTEGER NOT NULL,
  account_kind TEXT NOT NULL CHECK(account_kind IN ('cash','bank','credit-card','wallet','loan','investment')),
  operation_key TEXT NOT NULL UNIQUE CHECK(length(operation_key)>0),
  command_json TEXT NOT NULL CHECK(length(command_json)>0),
  payload_version INTEGER NOT NULL,
  canonical_payload TEXT NOT NULL CHECK(length(canonical_payload)>0),
  phase TEXT NOT NULL CHECK(phase IN ('prepared','committed')),
  result_account_id TEXT,
  FOREIGN KEY(result_account_id,account_kind) REFERENCES accounts(id,type),
  CHECK((journal_version=2 AND account_kind='cash' AND payload_version=1)
    OR (journal_version=2 AND account_kind='bank' AND payload_version=2)
    OR (journal_version=3 AND account_kind='credit-card' AND payload_version=3)
    OR (journal_version=4 AND account_kind='credit-card' AND payload_version=4)
    OR (journal_version=5 AND account_kind='wallet' AND payload_version=5)
    OR (journal_version=6 AND account_kind='loan' AND payload_version=6)
    OR (journal_version=7 AND account_kind='investment' AND payload_version=7)),
  CHECK((phase='prepared' AND result_account_id IS NULL) OR (phase='committed' AND result_account_id IS NOT NULL))
) STRICT;
CREATE TRIGGER bank_lifecycle_insert_guard BEFORE INSERT ON bank_lifecycle_operations
WHEN EXISTS (SELECT 1 FROM pending_account_create)
  OR NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN bank_create_evidence e ON e.operation_key=r.operation_key
    WHERE r.result_account_id=NEW.account_id AND r.payload_version=2)
  OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
  OR NEW.sequence<>COALESCE((SELECT sequence FROM bank_lifecycle_operations WHERE account_id=NEW.account_id ORDER BY sequence DESC LIMIT 1),0)+1
  OR NEW.expected_revision<>COALESCE((SELECT result_revision FROM bank_lifecycle_operations WHERE account_id=NEW.account_id ORDER BY sequence DESC LIMIT 1),0)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle admission'); END;
CREATE TRIGGER bank_pending_insert_guard BEFORE INSERT ON pending_bank_lifecycle
WHEN NEW.phase<>'prepared'
  OR EXISTS (SELECT 1 FROM pending_bank_lifecycle)
  OR EXISTS (SELECT 1 FROM pending_account_create)
  OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM accounts WHERE id=NEW.account_id AND type='bank' AND status='active')
BEGIN SELECT RAISE(ABORT,'Bank lifecycle intent admission'); END;
CREATE TRIGGER pending_lifecycle_key_insert BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER pending_lifecycle_key_update BEFORE UPDATE OF operation_key ON pending_account_create
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER pending_create_v5_insert_guard BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_bank_lifecycle)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle recovery required'); END;
CREATE TRIGGER pending_create_v5_update_guard BEFORE UPDATE ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_bank_lifecycle)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle recovery required'); END;
CREATE TRIGGER card_outstanding_metadata_insert_guard BEFORE INSERT ON credit_card_outstanding_metadata
WHEN EXISTS (SELECT 1 FROM credit_card_outstanding_metadata WHERE account_id=NEW.account_id)
  OR EXISTS (SELECT 1 FROM credit_card_metadata WHERE account_id=NEW.account_id)
  OR NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.account_id AND a.type='credit-card' AND a.status='active')
  OR NOT EXISTS (SELECT 1 FROM pending_account_create WHERE account_kind='credit-card'
    AND journal_version=4 AND payload_version=4 AND phase='prepared')
BEGIN SELECT RAISE(ABORT,'Outstanding Card metadata admission'); END;
CREATE TRIGGER card_receipt_insert_guard BEFORE INSERT ON account_create_operations
WHEN EXISTS (SELECT 1 FROM account_create_operations r WHERE r.payload_version IN (3,4)
  AND (r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id))
  OR (NEW.payload_version IN (3,4) AND (EXISTS (SELECT 1 FROM account_create_operations r
    WHERE r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id)
    OR NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='credit-card' AND a.status='active'
      AND ((NEW.payload_version=3 AND EXISTS (SELECT 1 FROM credit_card_metadata m WHERE m.account_id=a.id)
        AND NOT EXISTS (SELECT 1 FROM credit_card_outstanding_metadata m WHERE m.account_id=a.id))
      OR (NEW.payload_version=4 AND EXISTS (SELECT 1 FROM credit_card_outstanding_metadata m WHERE m.account_id=a.id)
        AND NOT EXISTS (SELECT 1 FROM credit_card_metadata m WHERE m.account_id=a.id))))
    OR NOT EXISTS (SELECT 1 FROM pending_account_create p WHERE p.account_kind='credit-card'
      AND p.phase='prepared' AND p.operation_key=NEW.operation_key AND p.payload_version=NEW.payload_version
      AND p.journal_version=NEW.payload_version AND p.canonical_payload=NEW.canonical_payload)))
  OR (NEW.payload_version NOT IN (3,4) AND EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='credit-card'))
BEGIN SELECT RAISE(ABORT,'Card receipt admission'); END;
CREATE TRIGGER card_evidence_insert_guard BEFORE INSERT ON credit_card_create_evidence
WHEN EXISTS (SELECT 1 FROM credit_card_create_evidence WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN accounts a ON a.id=r.result_account_id
    JOIN pending_account_create p ON p.operation_key=r.operation_key
    WHERE r.operation_key=NEW.operation_key AND r.payload_version=3 AND a.type='credit-card'
      AND p.account_kind='credit-card' AND p.phase='prepared' AND p.command_json=NEW.command_json
      AND p.canonical_payload=r.canonical_payload)
BEGIN SELECT RAISE(ABORT,'Card receipt evidence'); END;
CREATE TRIGGER card_outstanding_evidence_insert_guard BEFORE INSERT ON credit_card_outstanding_create_evidence
WHEN EXISTS (SELECT 1 FROM credit_card_outstanding_create_evidence WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN accounts a ON a.id=r.result_account_id
    JOIN credit_card_outstanding_metadata m ON m.account_id=a.id JOIN pending_account_create p ON p.operation_key=r.operation_key
    WHERE r.operation_key=NEW.operation_key AND r.payload_version=4 AND a.type='credit-card'
      AND p.account_kind='credit-card' AND p.journal_version=4 AND p.payload_version=4
      AND p.phase='prepared' AND p.command_json=NEW.command_json AND p.canonical_payload=r.canonical_payload)
BEGIN SELECT RAISE(ABORT,'Outstanding Card receipt evidence'); END;
CREATE TRIGGER card_outstanding_pending_insert_guard BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_account_create WHERE payload_version=4)
  OR (NEW.payload_version=4 AND (NEW.phase<>'prepared'
    OR EXISTS (SELECT 1 FROM pending_account_create)
    OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
    OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)))
BEGIN SELECT RAISE(ABORT,'Outstanding Card intent admission'); END;
CREATE TRIGGER card_outstanding_pending_update_guard BEFORE UPDATE ON pending_account_create
WHEN (OLD.payload_version=4 OR NEW.payload_version=4) AND NOT (
  OLD.payload_version=4 AND NEW.payload_version=4 AND OLD.journal_version=4 AND NEW.journal_version=4
  AND OLD.account_kind='credit-card' AND NEW.account_kind='credit-card'
  AND OLD.slot_id=NEW.slot_id AND OLD.phase='prepared' AND NEW.phase='committed'
  AND OLD.operation_key=NEW.operation_key AND OLD.command_json=NEW.command_json
  AND OLD.canonical_payload=NEW.canonical_payload AND OLD.result_account_id IS NULL AND NEW.result_account_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM account_create_operations r JOIN credit_card_outstanding_create_evidence e
    ON e.operation_key=r.operation_key WHERE r.operation_key=OLD.operation_key AND r.payload_version=4
    AND r.result_account_id=NEW.result_account_id AND r.canonical_payload=OLD.canonical_payload AND e.command_json=OLD.command_json))
BEGIN SELECT RAISE(ABORT,'Outstanding Card intent transition'); END;
CREATE TRIGGER card_outstanding_pending_delete_guard BEFORE DELETE ON pending_account_create
WHEN OLD.payload_version=4 AND OLD.phase='prepared'
  AND EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=OLD.operation_key)
BEGIN SELECT RAISE(ABORT,'Outstanding Card prepared receipt conflict'); END;
CREATE TRIGGER wallet_receipt_insert_guard BEFORE INSERT ON account_create_operations
WHEN EXISTS (SELECT 1 FROM account_create_operations r WHERE r.payload_version=5
  AND (r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id))
  OR (NEW.payload_version=5 AND (EXISTS (SELECT 1 FROM account_create_operations r
    WHERE r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id)
    OR NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='wallet' AND a.status='active')
    OR NOT EXISTS (SELECT 1 FROM pending_account_create p WHERE p.account_kind='wallet'
      AND p.journal_version=5 AND p.payload_version=5 AND p.phase='prepared'
      AND p.operation_key=NEW.operation_key AND p.canonical_payload=NEW.canonical_payload)))
  OR (NEW.payload_version<>5 AND EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='wallet'))
BEGIN SELECT RAISE(ABORT,'Wallet receipt admission'); END;
CREATE TRIGGER wallet_evidence_insert_guard BEFORE INSERT ON wallet_create_evidence
WHEN EXISTS (SELECT 1 FROM wallet_create_evidence WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN accounts a ON a.id=r.result_account_id
    JOIN pending_account_create p ON p.operation_key=r.operation_key
    WHERE r.operation_key=NEW.operation_key AND r.payload_version=5 AND a.type='wallet'
      AND p.account_kind='wallet' AND p.journal_version=5 AND p.payload_version=5 AND p.phase='prepared'
      AND p.command_json=NEW.command_json AND p.canonical_payload=r.canonical_payload)
BEGIN SELECT RAISE(ABORT,'Wallet receipt evidence'); END;
CREATE TRIGGER wallet_pending_insert_guard BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_account_create WHERE payload_version=5)
  OR (NEW.payload_version=5 AND (NEW.phase<>'prepared'
    OR EXISTS (SELECT 1 FROM pending_account_create)
    OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
    OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)))
BEGIN SELECT RAISE(ABORT,'Wallet intent admission'); END;
CREATE TRIGGER wallet_pending_update_guard BEFORE UPDATE ON pending_account_create
WHEN (OLD.payload_version=5 OR NEW.payload_version=5) AND NOT (
  OLD.payload_version=5 AND NEW.payload_version=5 AND OLD.journal_version=5 AND NEW.journal_version=5
  AND OLD.account_kind='wallet' AND NEW.account_kind='wallet'
  AND OLD.slot_id=NEW.slot_id AND OLD.phase='prepared' AND NEW.phase='committed'
  AND OLD.operation_key=NEW.operation_key AND OLD.command_json=NEW.command_json
  AND OLD.canonical_payload=NEW.canonical_payload AND OLD.result_account_id IS NULL AND NEW.result_account_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM account_create_operations r JOIN wallet_create_evidence e
    ON e.operation_key=r.operation_key WHERE r.operation_key=OLD.operation_key AND r.payload_version=5
    AND r.result_account_id=NEW.result_account_id AND r.canonical_payload=OLD.canonical_payload AND e.command_json=OLD.command_json))
BEGIN SELECT RAISE(ABORT,'Wallet intent transition'); END;
CREATE TRIGGER wallet_pending_delete_guard BEFORE DELETE ON pending_account_create
WHEN OLD.payload_version=5 AND OLD.phase='prepared'
  AND EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=OLD.operation_key)
BEGIN SELECT RAISE(ABORT,'Wallet prepared receipt conflict'); END;
CREATE TRIGGER loan_receipt_insert_guard BEFORE INSERT ON account_create_operations
WHEN EXISTS (SELECT 1 FROM account_create_operations r WHERE r.payload_version=6
  AND (r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id))
  OR (NEW.payload_version=6 AND (EXISTS (SELECT 1 FROM account_create_operations r
    WHERE r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id)
    OR NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='loan' AND a.status='active')
    OR NOT EXISTS (SELECT 1 FROM pending_account_create p WHERE p.account_kind='loan'
      AND p.journal_version=6 AND p.payload_version=6 AND p.phase='prepared'
      AND p.operation_key=NEW.operation_key AND p.canonical_payload=NEW.canonical_payload)))
  OR (NEW.payload_version<>6 AND EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='loan'))
BEGIN SELECT RAISE(ABORT,'Loan receipt admission'); END;
CREATE TRIGGER loan_evidence_insert_guard BEFORE INSERT ON loan_create_evidence
WHEN EXISTS (SELECT 1 FROM loan_create_evidence WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN accounts a ON a.id=r.result_account_id
    JOIN pending_account_create p ON p.operation_key=r.operation_key
    WHERE r.operation_key=NEW.operation_key AND r.payload_version=6 AND a.type='loan'
      AND p.account_kind='loan' AND p.journal_version=6 AND p.payload_version=6 AND p.phase='prepared'
      AND p.command_json=NEW.command_json AND p.canonical_payload=r.canonical_payload)
BEGIN SELECT RAISE(ABORT,'Loan receipt evidence'); END;
CREATE TRIGGER loan_pending_insert_guard BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_account_create WHERE payload_version=6)
  OR (NEW.payload_version=6 AND (NEW.phase<>'prepared'
    OR EXISTS (SELECT 1 FROM pending_account_create)
    OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
    OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)))
BEGIN SELECT RAISE(ABORT,'Loan intent admission'); END;
CREATE TRIGGER loan_pending_update_guard BEFORE UPDATE ON pending_account_create
WHEN (OLD.payload_version=6 OR NEW.payload_version=6) AND NOT (
  OLD.payload_version=6 AND NEW.payload_version=6 AND OLD.journal_version=6 AND NEW.journal_version=6
  AND OLD.account_kind='loan' AND NEW.account_kind='loan'
  AND OLD.slot_id=NEW.slot_id AND OLD.phase='prepared' AND NEW.phase='committed'
  AND OLD.operation_key=NEW.operation_key AND OLD.command_json=NEW.command_json
  AND OLD.canonical_payload=NEW.canonical_payload AND OLD.result_account_id IS NULL AND NEW.result_account_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM account_create_operations r JOIN loan_create_evidence e
    ON e.operation_key=r.operation_key WHERE r.operation_key=OLD.operation_key AND r.payload_version=6
    AND r.result_account_id=NEW.result_account_id AND r.canonical_payload=OLD.canonical_payload AND e.command_json=OLD.command_json))
BEGIN SELECT RAISE(ABORT,'Loan intent transition'); END;
CREATE TRIGGER loan_pending_delete_guard BEFORE DELETE ON pending_account_create
WHEN OLD.payload_version=6 AND OLD.phase='prepared'
  AND EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=OLD.operation_key)
BEGIN SELECT RAISE(ABORT,'Loan prepared receipt conflict'); END;
CREATE TABLE investment_create_evidence (
  operation_key TEXT NOT NULL PRIMARY KEY REFERENCES account_create_operations(operation_key),
  command_json TEXT NOT NULL CHECK(length(command_json)>0)
) STRICT;
CREATE TRIGGER investment_receipt_insert_guard BEFORE INSERT ON account_create_operations
WHEN EXISTS (SELECT 1 FROM account_create_operations r WHERE r.payload_version=7
  AND (r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id))
  OR (NEW.payload_version=7 AND (EXISTS (SELECT 1 FROM account_create_operations r
    WHERE r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id)
    OR NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='investment' AND a.status='active')
    OR NOT EXISTS (SELECT 1 FROM pending_account_create p WHERE p.account_kind='investment'
      AND p.journal_version=7 AND p.payload_version=7 AND p.phase='prepared'
      AND p.operation_key=NEW.operation_key AND p.canonical_payload=NEW.canonical_payload)))
  OR (NEW.payload_version<>7 AND EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='investment'))
BEGIN SELECT RAISE(ABORT,'Investment receipt admission'); END;
CREATE TRIGGER investment_receipt_update BEFORE UPDATE ON account_create_operations
WHEN OLD.payload_version=7 OR NEW.payload_version=7
  OR EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='investment')
BEGIN SELECT RAISE(ABORT,'Immutable Investment receipt'); END;
CREATE TRIGGER investment_receipt_delete BEFORE DELETE ON account_create_operations
WHEN OLD.payload_version=7
BEGIN SELECT RAISE(ABORT,'Immutable Investment receipt'); END;
CREATE TRIGGER investment_evidence_insert_guard BEFORE INSERT ON investment_create_evidence
WHEN EXISTS (SELECT 1 FROM investment_create_evidence WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN accounts a ON a.id=r.result_account_id
    JOIN pending_account_create p ON p.operation_key=r.operation_key
    WHERE r.operation_key=NEW.operation_key AND r.payload_version=7 AND a.type='investment'
      AND p.account_kind='investment' AND p.journal_version=7 AND p.payload_version=7 AND p.phase='prepared'
      AND p.command_json=NEW.command_json AND p.canonical_payload=r.canonical_payload)
BEGIN SELECT RAISE(ABORT,'Investment receipt evidence'); END;
CREATE TRIGGER investment_evidence_update BEFORE UPDATE ON investment_create_evidence
BEGIN SELECT RAISE(ABORT,'Immutable Investment evidence'); END;
CREATE TRIGGER investment_evidence_delete BEFORE DELETE ON investment_create_evidence
BEGIN SELECT RAISE(ABORT,'Immutable Investment evidence'); END;
CREATE TRIGGER investment_pending_insert_guard BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_account_create WHERE payload_version=7)
  OR (NEW.payload_version=7 AND (NEW.phase<>'prepared'
    OR EXISTS (SELECT 1 FROM pending_account_create)
    OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
    OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)))
BEGIN SELECT RAISE(ABORT,'Investment intent admission'); END;
CREATE TRIGGER investment_pending_update_guard BEFORE UPDATE ON pending_account_create
WHEN (OLD.payload_version=7 OR NEW.payload_version=7) AND NOT (
  OLD.payload_version=7 AND NEW.payload_version=7 AND OLD.journal_version=7 AND NEW.journal_version=7
  AND OLD.account_kind='investment' AND NEW.account_kind='investment'
  AND OLD.slot_id=NEW.slot_id AND OLD.phase='prepared' AND NEW.phase='committed'
  AND OLD.operation_key=NEW.operation_key AND OLD.command_json=NEW.command_json
  AND OLD.canonical_payload=NEW.canonical_payload AND OLD.result_account_id IS NULL AND NEW.result_account_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM account_create_operations r JOIN investment_create_evidence e
    ON e.operation_key=r.operation_key WHERE r.operation_key=OLD.operation_key AND r.payload_version=7
    AND r.result_account_id=NEW.result_account_id AND r.canonical_payload=OLD.canonical_payload AND e.command_json=OLD.command_json))
BEGIN SELECT RAISE(ABORT,'Investment intent transition'); END;
CREATE TRIGGER investment_pending_delete_guard BEFORE DELETE ON pending_account_create
WHEN OLD.payload_version=7 AND OLD.phase='prepared'
  AND EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=OLD.operation_key)
BEGIN SELECT RAISE(ABORT,'Investment prepared receipt conflict'); END;
` }),
]);
