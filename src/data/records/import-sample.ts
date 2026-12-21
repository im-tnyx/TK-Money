import { encodeRecords } from './formats';
import { RECORD_FORMAT, type FinancialRecord } from './mapping';

/** Synthetic, zero-balance v2 example only. Never reads the user's records. */
export function createImportSample(): Uint8Array {
  const sample: FinancialRecord = {
    format: RECORD_FORMAT, record_type: 'account', record_id: 'sample-cash-account',
    account_id: 'sample-cash-account', name: 'Sample Cash', account_type: 'cash',
    currency: 'INR', status: 'active', event_id: '', event_kind: '',
    effective_date: '', recorded_at: '', minor_units: '0',
  };
  return encodeRecords([sample], 'csv');
}
