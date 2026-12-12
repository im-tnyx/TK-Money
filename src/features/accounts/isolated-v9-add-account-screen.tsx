import { AddAccountScreen } from './add-account-screen';
import { useAddAccount } from './use-add-account';
import type { V9Runtime } from './application/loan-confirmation-interaction';

/** Isolated integration entrypoint only. The caller owns one initialized
 * synthetic V9 runtime. No registered route, provider or native opener. */
export function IsolatedV9AddAccountScreen({ runtime }: { runtime: V9Runtime }) {
  return <AddAccountScreen {...useAddAccount(runtime)} />;
}
