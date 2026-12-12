import { AddAccountScreen } from './add-account-screen';
import { useAddAccount } from './use-add-account';
import type { V10Runtime } from './application/investment-confirmation-interaction';

/** Isolated injection only. The caller owns one initialized synthetic V10
 * runtime. No registered route, provider, or native opener. */
export function IsolatedV10AddAccountScreen({ runtime }: { runtime: V10Runtime }) {
  return <AddAccountScreen {...useAddAccount(runtime)} />;
}
