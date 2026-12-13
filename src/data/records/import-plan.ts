import { validateEffectiveDate, validateRecordedAt } from '../../domain/ledger/financial-date';
import { backupDigest } from '../backup/container';
import type { DatabaseSnapshot } from '../backup/snapshot';
import type { PreferenceSnapshot } from '../backup/preference-keys';
import { parseCurrencyPreferences } from '../../shared/currency/currency-preference';
import { isPostingCurrency } from '../../domain/money/currency';
import { postingPrecision } from '../../domain/money/currency';
import { parseNewOpeningAmount } from '../../domain/money/amount-policy';
import { normalizeNewAccountName } from '../../domain/accounts/account-validation';
import { prepareCashCreate } from '../../domain/accounts/cash/create-command';
import type { CashCreateCommand } from '../../domain/accounts/cash/create-command';
import { validateRecords, type FinancialRecord } from './mapping';
export type CashImportPlan = Readonly<{ commands: readonly CashCreateCommand[]; duplicates: number; fingerprint: string }>;
export class ImportPlanChangedError extends Error {
  constructor() { super('Import preview changed. Select the file again.'); this.name = 'ImportPlanChangedError'; }
}
/** Supported mapping: active Cash accounts with zero balance or exactly one
 * opening entry. Other financial semantics fail, never silently skipped. */
export function planCashImport(records: FinancialRecord[], current: DatabaseSnapshot, preferences: PreferenceSnapshot, now: string): CashImportPlan {
  validateRecords(records);
  if (records.length > 200) throw Error('Import supports at most 100 accounts');
  const pref = parseCurrencyPreferences(preferences.find(p => p[0] === 'currency-preferences-v1')?.[1] ?? null);
  if (pref.recovered) throw Error('Currency settings unavailable');
  const allowed = new Set([pref.preferences.mainCode, ...pref.preferences.subCodes]);
  const accounts = records.filter(r => r.record_type === 'account'), entries = records.filter(r => r.record_type === 'entry');
  if (!accounts.length || accounts.length > 100 || entries.some(e => !accounts.some(a => a.account_id === e.account_id))) throw Error('Unsupported account relationships');
  const stored = current.tables.find(t => t.name === 'accounts')!;
  const ids = new Set(stored.rows.map(r => r[0].value));
  const legacyPresent = stored.rows.some(r => /^account:import:[a-f0-9]{64}$/.test(r[0].value ?? ''));
  const claimed = new Set<string>(); const duplicateIds: string[] = [];
  const commands: CashCreateCommand[] = [];
  for (const a of accounts) {
    if (a.account_type !== 'cash' || a.status !== 'active' || a.record_id !== a.account_id || !isPostingCurrency(a.currency) || !allowed.has(a.currency)) throw Error('Only active Cash opening records in enabled currencies are supported');
    if ([a.event_id, a.event_kind, a.effective_date, a.recorded_at].some(Boolean) || BigInt(a.minor_units).toString() !== a.minor_units) throw Error('Ambiguous account fields');
    const movements = entries.filter(e => e.account_id === a.account_id);
    if ((a.minor_units === '0' ? movements.length !== 0 : movements.length !== 1 || movements[0].event_kind !== 'opening' || movements[0].minor_units !== a.minor_units || movements[0].currency !== a.currency || movements[0].account_type !== 'cash')) throw Error('Unsupported Cash history');
    for (const entry of movements) { validateEffectiveDate(entry.effective_date); validateRecordedAt(entry.recorded_at); if (!entry.event_id || entry.name || entry.status !== a.status) throw Error('Ambiguous opening entry'); }
    const value = BigInt(a.minor_units), scale = 10n ** BigInt(postingPrecision(a.currency));
    const digits = postingPrecision(a.currency);
    const amount = (value / scale).toString() + (digits ? '.' + (value % scale).toString().padStart(digits, '0') : '');
    parseNewOpeningAmount('cash', a.currency, amount);
    // Source identity is independent of editable content. Legacy IDs can only be
    // resolved for an exact replay; an unknown legacy origin must fail closed.
    const legacyId = 'account:import:' + backupDigest(JSON.stringify({ source: a.account_id, name: a.name, currency: a.currency, amount, date: movements[0]?.effective_date ?? '' }));
    const id = backupDigest(JSON.stringify({ version: 2, source: a.account_id }));
    const accountId = 'account:import:v2:' + id;
    const matches = [...new Set([a.account_id, accountId, legacyId])].filter(candidate => ids.has(candidate));
    if (matches.length > 1) throw Error('Ambiguous imported account identity');
    const targetId = matches[0] ?? accountId;
    if (claimed.has(targetId)) throw Error('Repeated import target');
    claimed.add(targetId);
    if (matches.length) {
      const existing = stored.rows.find(r => r[0].value === targetId);
      if (!existing) throw Error('Overlapping import identities');
      const currentBalance = current.tables.find(t => t.name === 'ledger_entries')!.rows.filter(r => r[2].value === existing[0].value).reduce((n, r) => n + BigInt(r[4].value!), 0n).toString();
      if (existing[1].value !== a.name || existing[2].value !== 'cash' || existing[3].value !== a.currency || existing[4].value !== 'active' || currentBalance !== a.minor_units) throw Error('Existing account conflicts with import');
      const existingEntries = current.tables.find(t => t.name === 'ledger_entries')!.rows.filter(r => r[2].value === existing[0].value);
      const events = current.tables.find(t => t.name === 'ledger_events')!;
      if (existingEntries.length !== movements.length || existingEntries.some(e => { const event = events.rows.find(r => r[0].value === e[1].value); return !event || !movements.some(m => m.minor_units === e[4].value && m.currency === e[3].value && m.event_kind === event[1].value && m.effective_date === event[2].value); })) throw Error('Existing account history conflicts');
      duplicateIds.push(targetId); continue;
    }
    if (legacyPresent) throw Error('Unresolved legacy import identity. Review existing imported accounts before adding new records.');
    const effectiveDate = movements[0]?.effective_date ?? now.slice(0, 10);
    const command: CashCreateCommand = { kind: 'cash', accountId, name: a.name, currency: a.currency, openingAmount: amount, effectiveDate,
      operationKey: 'create:import:' + id, opening: value === 0n ? null : { eventId: 'event:import:' + id, entryId: 'entry:import:' + id,
        operationKey: 'opening:import:' + id, recordedAt: now } };
    if (normalizeNewAccountName(command.name) !== command.name) throw Error('Account name needs explicit correction');
    prepareCashCreate(command);
    commands.push(command); ids.add(accountId);
  }
  // recordedAt is execution metadata, not a change to user-approved financial semantics.
  const fingerprint = backupDigest(JSON.stringify({ commands: commands.map(command => ({
    ...command, opening: command.opening ? { ...command.opening, recordedAt: undefined } : null,
  })), duplicateIds }));
  return { commands, duplicates: duplicateIds.length, fingerprint };
}
