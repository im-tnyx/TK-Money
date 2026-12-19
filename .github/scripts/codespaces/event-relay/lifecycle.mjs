// E4A.3c isolated lifecycle composition. Never load this module from
// selected PR source in production; trusted packing/launcher review is
// still required. This module has no provider API or executable entrypoint.
import { createEventReceiverBinding } from '../active-preview-session.mjs';
import { openEventReceiver } from './receiver.mjs';

async function connectBinding(binding, options, makeSocket) {
  const { signal, handshakeSignal, relayOrigin, admission, publicKey } = options;
  if (!(signal instanceof AbortSignal) ||
      (handshakeSignal !== undefined && !(handshakeSignal instanceof AbortSignal))) {
    throw Error('ACTIVE_EVENT_INPUT_DENIED');
  }
  if (signal.aborted || handshakeSignal?.aborted) throw Error('ACTIVE_REFRESH_ABORTED');
  const gate = handshakeSignal ? AbortSignal.any([signal, handshakeSignal]) : signal;
  // Admission is local and lock-scoped; never hold flock during network
  // connect, socket lifetime, or receiver-triggered callback acquisition.
  await binding.admit(gate);
  try {
    return await openEventReceiver({ relayOrigin, admission, publicKey, expected: binding.expected,
      signal, handshakeSignal, ...binding.callbacks }, makeSocket);
  } catch {
    // The exact provisional generation was admitted but the socket could
    // not be bound. Revoke only that generation; preserve any interrupted
    // checkpoint. A failed fence is not successful cleanup.
    try {
      await binding.callbacks.revoke({ generation: binding.expected.generation, pr: binding.expected.pr });
    } catch { throw Error('ACTIVE_EVENT_CONNECT_CLEANUP_FAILED'); }
    throw Error('ACTIVE_EVENT_CONNECT_FAILED');
  }
}

// Test composition supplies disposable state/operations and may substitute
// only the socket transport (e.g. native loopback workerd).
export function openControllerEventLifecycle({ session, identity, io, ops, lock, ...options }, makeSocket) {
  return connectBinding(createEventReceiverBinding(session, identity, io, ops, lock), options, makeSocket);
}

// Closed streamed controller entrypoint. Accepts only an already-bound
// supervised receiver binding created by active-preview-session under the
// verified runtime boundary; never substitutes session or callback inputs.
export function openTrustedEventLifecycle(binding, options, makeSocket) {
  if (!binding?.expected || !binding?.callbacks || typeof binding?.admit !== 'function') {
    throw Error('ACTIVE_EVENT_INPUT_DENIED');
  }
  return connectBinding(binding, options, makeSocket);
}

// Legacy unverified entrypoint stays fail-closed even if runtime flags are passed.
export async function openActiveEventLifecycle() {
  throw Error('ACTIVE_RUNTIME_TRUST_UNVERIFIED');
}
