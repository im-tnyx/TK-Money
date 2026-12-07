import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCOUNT_GROUPS } from '../../src/features/accounts/account-setup-session';

test('the name-only catalogue retains all six stable enabled group IDs and names', () => {
  assert.deepEqual(ACCOUNT_GROUPS, [
    { id: 'cash', label: 'Cash', enabled: true },
    { id: 'bank', label: 'Bank Account', enabled: true },
    { id: 'credit-card', label: 'Credit Card', enabled: true },
    { id: 'wallet', label: 'Wallet', enabled: true },
    { id: 'loan', label: 'Loan', enabled: true },
    { id: 'investment', label: 'Investment', enabled: true },
  ]);
});
