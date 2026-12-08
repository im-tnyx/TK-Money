import type { AccountType } from '../../domain/accounts/account-type';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens } from '../../shared/theme/tokens';
import { MaterialSymbol, type Regular20MaterialSymbolName } from '../../shared/ui/material-symbol';

const groupSymbols = {
  cash: 'money',
  bank: 'account_balance',
  wallet: 'account_balance_wallet',
  'credit-card': 'credit_card',
  loan: 'money_bag',
  investment: 'savings',
} as const satisfies Record<AccountType, Regular20MaterialSymbolName>;

/** One decorative themed 20dp group identity across account presentation surfaces. */
export function AccountGroupIcon({ group, tone = 'primary' }: { group: AccountType; tone?: 'primary' | 'secondary' }) {
  const { colors } = useAppTheme();
  return <MaterialSymbol name={groupSymbols[group]} weight={400} size={accountFormTokens.leading.iconSize}
    color={tone === 'secondary' ? colors.textSecondary : colors.textPrimary} />;
}

export function AccountGroupPickerIcon() {
  const { colors } = useAppTheme();
  return <MaterialSymbol name="database" weight={400} size={accountFormTokens.leading.iconSize} color={colors.textPrimary} />;
}
