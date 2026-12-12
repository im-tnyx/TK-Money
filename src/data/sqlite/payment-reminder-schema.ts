/** Additive preference table owned by PAYMENT_REMINDER_MIGRATIONS V11. */
export const PAYMENT_REMINDER_SCHEMA_SQL = `CREATE TABLE payment_reminder_preferences (
  account_id TEXT NOT NULL PRIMARY KEY REFERENCES accounts(id) CHECK(length(account_id)>0),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  command_json TEXT NOT NULL CHECK(length(command_json)>0)
) STRICT;`;
