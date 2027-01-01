import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Alert, AppState, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { TextInputInstance } from 'react-native';
import Constants from 'expo-constants';
import type { V2Credential } from '../../src/data/backup/v2-container';

type ExternalCredential = Extract<V2Credential, { kind: 'password' | 'recovery-code' }>;
type Phase = 'notice' | 'choose' | 'confirm' | 'recovery-code' | 'password';
type Result = { kind: 'confirmation'; value: string } | ExternalCredential;
type Pending = { phase: Phase; resolve(value: Result): void; reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>; guard: ReturnType<typeof setInterval> };

const codePattern = /^TKR1(?:-[0-9A-F]{8}){9}$/;
const listeners = new Set<() => void>();
let pending: Pending | null = null;
let mounted = false;
let notice: { owner: Pending; code: string; input: TextInputInstance | null } | null = null;
let lease: { check: () => boolean; valid: boolean } | null = null;
let revokeCurrent: (() => void) | null = null;
let claimed = false;
const unavailable = () => Error('DBR07C_CREDENTIAL_UNAVAILABLE');
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => pending?.phase ?? 'idle';
function emit() { for (const listener of listeners) listener(); }
function clearNotice(owner: Pending) {
  if (notice?.owner !== owner) return;
  const input = notice.input;
  notice = null;
  // Clear native text before the state update dismisses the Modal. No secret enters React state/props.
  try { input?.setNativeProps({ text: '' }); } catch { /* The view may already be gone. */ }
}
function cancel(expected?: Pending) {
  if (expected && pending !== expected) return;
  const current = pending;
  if (!current) return;
  clearNotice(current);
  pending = null;
  clearTimeout(current.timer);
  clearInterval(current.guard);
  emit();
  current.reject(unavailable());
}
/** A module-private, one-shot owner lease. The global DevTools marker is not owner admission. */
export function claimPrivateCredentialOwner(check: () => boolean,
    subscribeOwner: (listener: () => void) => () => void, onRevoke?: () => void) {
  if (claimed) throw unavailable();
  claimed = true;
  const current = { check, valid: true };
  lease = current;
  let unsubscribe: (() => void) | undefined;
  function active() {
    if (lease !== current || !current.valid) return false;
    let authorized = false;
    try { authorized = current.check() === true; } catch { /* Fail closed. */ }
    if (!authorized) revoke();
    return authorized;
  }
  function revoke() {
    if (lease !== current) return;
    current.valid = false;
    lease = null;
    revokeCurrent = null;
    try { unsubscribe?.(); } catch { /* The notice must still close. */ }
    unsubscribe = undefined;
    try { cancel(); } finally { onRevoke?.(); }
  }
  revokeCurrent = revoke;
  try {
    const stop = subscribeOwner(() => { if (!active()) revoke(); });
    if (lease !== current) { stop(); throw unavailable(); }
    unsubscribe = stop;
  }
  catch { revoke(); throw unavailable(); }
  return Object.freeze({ active, revoke });
}
function invalidateLease() { revokeCurrent?.(); cancel(); }
function admitted() {
  const runtime = __DEV__ && process.env.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE === '1' && Platform.OS === 'android' &&
    Constants.executionEnvironment !== 'storeClient' &&
    (globalThis as typeof globalThis & { __TK_DBR07C_PRIVATE__?: { marker?: string } })
      .__TK_DBR07C_PRIVATE__?.marker === 'TK_DBR07C_PRIVATE_RUNNER_V1' && mounted && AppState.currentState === 'active';
  const current = lease;
  if (!runtime || !current?.valid) return false;
  try { if (current.check() === true) return true; } catch { /* Fail closed. */ }
  invalidateLease();
  return false;
}
function begin(phase: 'notice' | 'choose', code?: string): Promise<Result> {
  if (!admitted() || pending) throw unavailable();
  return new Promise((resolve, reject) => {
    const current: Pending = { phase, resolve, reject,
      timer: setTimeout(() => cancel(current), 4 * 60_000),
      guard: setInterval(() => { if (!admitted()) cancel(current); }, 250) };
    pending = current;
    if (phase === 'notice' && code) notice = { owner: current, code, input: null };
    emit();
  });
}
function bindNotice(current: Pending | null, input: TextInputInstance | null) {
  if (!current || notice?.owner !== current) return;
  if (!input) { if (pending === current && current.phase === 'notice') cancel(current); return; }
  if (pending !== current || current.phase !== 'notice' || !admitted()) { cancel(current); return; }
  notice.input = input;
  try { input.setNativeProps({ text: notice.code }); } catch { cancel(current); }
}
function advance(current: Pending, expected: Phase, next: Phase) {
  if (pending !== current) return;
  if (pending.phase !== expected || !admitted()) { cancel(current); return; }
  if (expected === 'notice') clearNotice(current);
  pending.phase = next;
  emit();
}
function submit(current: Pending | null, value: string) {
  if (!current || pending !== current) return;
  if (!admitted() || !['confirm', 'recovery-code', 'password'].includes(current.phase)) { cancel(current); return; }
  clearNotice(current);
  pending = null;
  clearTimeout(current.timer);
  clearInterval(current.guard);
  emit();
  if (current.phase === 'password' && value.length > 0 && value.length <= 256)
    current.resolve({ kind: 'password', password: value });
  else if (current.phase === 'recovery-code' && codePattern.test(value))
    current.resolve({ kind: 'recovery-code', code: value });
  else if (current.phase === 'confirm' && codePattern.test(value))
    current.resolve({ kind: 'confirmation', value });
  else current.reject(unavailable());
}

export function confirmRecoveryCode(code: string): Promise<string> {
  if (!codePattern.test(code)) throw unavailable();
  const answer = begin('notice', code);
  return answer.then(result => {
    if (result.kind !== 'confirmation') throw unavailable();
    return result.value;
  });
}

export function readExternalCredential(): Promise<ExternalCredential> {
  const answer = begin('choose');
  const current = pending!;
  try {
    Alert.alert('Choose an external recovery credential', undefined, [
      { text: 'Cancel', onPress: () => cancel(current) },
      { text: 'Recovery code', onPress: () => advance(current, 'choose', 'recovery-code') },
      { text: 'Password', onPress: () => advance(current, 'choose', 'password') },
    ], { cancelable: false });
  } catch { cancel(current); }
  return answer.then(result => {
    if (result.kind === 'confirmation') throw unavailable();
    return result;
  });
}

/** Mounted only through the private Android development entry; no secret is kept in React state. */
export function PrivateCredentialHost() {
  const phase = useSyncExternalStore(subscribe, snapshot, snapshot);
  const current = pending;
  const noticeRef = useCallback((input: TextInputInstance | null) => bindNotice(current, input), [current]);
  useEffect(() => {
    if (mounted) throw unavailable();
    mounted = true;
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') {
      invalidateLease();
    } });
    return () => { mounted = false; listener.remove(); invalidateLease(); };
  }, []);
  if (phase === 'notice') return <Modal visible animationType="none" onRequestClose={() => { if (current) cancel(current); }}>
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#101820' }}>
      <Text style={{ color: 'white', marginBottom: 16 }}>Record the recovery code privately</Text>
      <TextInput ref={noticeRef} editable={false} contextMenuHidden
        accessibilityLabel="Recovery code" style={{ color: 'white', borderColor: 'white', borderWidth: 1, padding: 12 }} />
      <Pressable onPress={() => { if (current) advance(current, 'notice', 'confirm'); }} accessibilityRole="button" style={{ padding: 16 }}>
        <Text style={{ color: 'white' }}>I recorded it</Text>
      </Pressable>
      <Pressable onPress={() => { if (current) cancel(current); }} accessibilityRole="button" style={{ padding: 16 }}>
        <Text style={{ color: 'white' }}>Cancel</Text>
      </Pressable>
    </View>
  </Modal>;
  if (phase !== 'confirm' && phase !== 'recovery-code' && phase !== 'password') return null;
  return <Modal visible animationType="none" onRequestClose={() => { if (current) cancel(current); }}>
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#101820' }}>
      <Text style={{ color: 'white', marginBottom: 16 }}>
        {phase === 'confirm' ? 'Re-enter the privately recorded recovery code' :
          phase === 'password' ? 'Enter the external backup password' : 'Enter the external recovery code'}
      </Text>
      <TextInput key={phase} secureTextEntry autoComplete="off" importantForAutofill="no"
        textContentType="none" autoCorrect={false} spellCheck={false} contextMenuHidden
        autoCapitalize={phase === 'password' ? 'none' : 'characters'} maxLength={phase === 'password' ? 256 : 96}
        returnKeyType="done" onSubmitEditing={event => submit(current, event.nativeEvent.text)}
        accessibilityLabel="Private credential" style={{ color: 'white', borderColor: 'white', borderWidth: 1, padding: 12 }} />
      <Pressable onPress={() => { if (current) cancel(current); }} accessibilityRole="button" style={{ padding: 16 }}>
        <Text style={{ color: 'white' }}>Cancel</Text>
      </Pressable>
    </View>
  </Modal>;
}
