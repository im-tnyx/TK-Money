/** Additive candidate only. No account migration version is reserved here.
 * Integrate via the future exact-schema owner, never by executing this on a
 * live V8 (or later) database outside its approved migration transaction. */
export const PAYMENT_REMINDER_SCHEMA_SQL = `CREATE TABLE payment_reminder_preferences (
  account_id TEXT NOT NULL PRIMARY KEY REFERENCES accounts(id) CHECK(length(account_id)>0),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  command_json TEXT NOT NULL CHECK(length(command_json)>0)
) STRICT;`;
