import { PAYMENT_REMINDER_MIGRATIONS } from './payment-reminder-migrations';
import type { Migration } from './schema';

// Isolated operational schema only. Names match MaintenanceReceipt for strict
// decoding. No financial foreign keys: replacement must retain earlier receipts.
export const MAINTENANCE_RECEIPT_SQL = `CREATE TABLE reset_operation_receipts (
  version INTEGER NOT NULL CHECK(version = 1),
  status TEXT NOT NULL CHECK(status = 'committed'),
  operationId TEXT NOT NULL PRIMARY KEY CHECK(length(operationId) = 32 AND instr(operationId,char(0)) = 0 AND operationId NOT GLOB '*[^0-9a-f]*'),
  scope TEXT NOT NULL CHECK(length(scope) BETWEEN 1 AND 1024 AND instr(scope,char(0)) = 0),
  kind TEXT NOT NULL CHECK(kind IN ('reset-financial','reset-app','restore')),
  databaseId TEXT NOT NULL CHECK(length(databaseId) BETWEEN 1 AND 128 AND instr(databaseId,char(0)) = 0 AND databaseId NOT GLOB '*[^A-Za-z0-9_.:-]*'),
  generation INTEGER NOT NULL CHECK(generation BETWEEN 0 AND 9007199254740991),
  createdAt TEXT NOT NULL CHECK(length(createdAt) = 24 AND instr(createdAt,char(0)) = 0 AND
    substr(createdAt,12,2) < '24' AND strftime('%Y-%m-%dT%H:%M:%fZ',createdAt,'+0 seconds') IS createdAt),
  sourceDigest TEXT NOT NULL CHECK(length(sourceDigest) = 64 AND instr(sourceDigest,char(0)) = 0 AND sourceDigest NOT GLOB '*[^0-9a-f]*'),
  targetDigest TEXT NOT NULL CHECK(length(targetDigest) = 64 AND instr(targetDigest,char(0)) = 0 AND targetDigest NOT GLOB '*[^0-9a-f]*'),
  artifactId TEXT CHECK(artifactId IS NULL OR (length(artifactId) = 32 AND instr(artifactId,char(0)) = 0 AND artifactId NOT GLOB '*[^0-9a-f]*')),
  CHECK(kind <> 'restore' OR artifactId IS NOT NULL),
  UNIQUE(databaseId,generation)
) STRICT;`;

export const ISOLATED_RECEIPT_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...PAYMENT_REMINDER_MIGRATIONS,
  Object.freeze({ version: 12, sql: MAINTENANCE_RECEIPT_SQL }),
]);

export const MAINTENANCE_IDENTITY_V13_SQL = `CREATE TABLE maintenance_identity (
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  installationId TEXT NOT NULL CHECK(length(installationId) = 32 AND installationId NOT GLOB '*[^0-9a-f]*'),
  databaseId TEXT NOT NULL CHECK(length(databaseId) = 32 AND databaseId NOT GLOB '*[^0-9a-f]*'),
  generation INTEGER NOT NULL CHECK(generation BETWEEN 0 AND 9007199254740991),
  lastOperationId TEXT CHECK(lastOperationId IS NULL OR (length(lastOperationId) = 32 AND lastOperationId NOT GLOB '*[^0-9a-f]*'))
) STRICT;`;

export const MAINTENANCE_IDENTITY_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...ISOLATED_RECEIPT_MIGRATIONS,
  Object.freeze({ version: 13, sql: MAINTENANCE_IDENTITY_V13_SQL }),
]);
