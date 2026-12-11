import { useState } from 'react';
import { projectAccountDetailBilling, type AccountDetailBillingSelection, type AccountDetailModel } from './account-detail-model';

/** Shared by the live and explicitly injected Detail controllers. */
export function useAccountDetailBilling(model: AccountDetailModel | null) {
  const [selection, setSelection] = useState<AccountDetailBillingSelection | null>(null);
  const presentation = {
    ...projectAccountDetailBilling(model, selection),
    selectCycle: (end: string) => {
      if (model && model.cardBillingCycles?.some(item => item.end === end)) setSelection({ accountId: model.accountId, end });
    },
  };
  return { presentation, resetSelection: () => setSelection(null) };
}
