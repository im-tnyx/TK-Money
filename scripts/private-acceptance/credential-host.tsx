import { useEffect, useSyncExternalStore } from 'react';
import { Alert, AppState, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import type { V2Credential } from '../../src/data/backup/v2-container';

type ExternalCredential = Extract<V2Credential, { kind: 'password' | 'recovery-code' }>;
type Phase = 'notice' | 'choose' | 'confirm' | 'recovery-code' | 'password';
type Result = { kind: 'confirmation'; value: string } | ExternalCredential;
type Pending = { phase: Phase; resolve(value: Result): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> };

const codePattern = /^TKR1(?:-[0-9A-F]{8}){9}$/;
const listeners = new Set<() => void>();
let pending: Pending | null = null;
let mounted = false;
const unavailable = () => Error('DBR07C_CREDENTIAL_UNAVAILABLE');
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => pending?.phase ?? 'idle';
function emit() { for (const listener of listeners) listener(); }
function cancel(expected?: Pending) {
  if (expected && pending !== expected) return;
  const current = pending;
  if (!current) return;
  pending = null;
  clearTimeout(current.timer);
  emit();
  current.reject(unavailable());
}
function admitted() {
  return __DEV__ && process.env.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE === '1' && Platform.OS === 'android' &&
    Constants.executionEnvironment !== 'storeClient' &&
    (globalThis as typeof globalThis & { __TK_DBR07C_PRIVATE__?: { marker?: string } })
      .__TK_DBR07C_PRIVATE__?.marker === 'TK_DBR07C_PRIVATE_RUNNER_V1' && mounted && AppState.currentState === 'active';
}
function begin(phase: 'notice' | 'choose'): Promise<Result> {
  if (!admitted() || pending) throw unavailable();
  return new Promise((resolve, reject) => {
    const current: Pending = { phase, resolve, reject, timer: setTimeout(() => cancel(current), 4 * 60_000) };
    pending = current;
    emit();
  });
}
function advance(current: Pending, expected: Phase, next: Phase) {
  if (pending !== current) return;
  if (pending.phase !== expected || !admitted()) { cancel(current); return; }
  pending.phase = next;
  emit();
}
function submit(current: Pending | null, value: string) {
  if (!current || pending !== current) return;
  if (!admitted() || !['confirm', 'recovery-code', 'password'].includes(current.phase)) { cancel(current); return; }
  pending = null;
  clearTimeout(current.timer);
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
  const answer = begin('notice');
  const current = pending!;
  try {
    // The recovery code never enters React props/state or the DevTools command history.
    Alert.alert('Record the recovery code privately', code, [
      { text: 'Cancel', onPress: () => cancel(current) },
      { text: 'I recorded it', onPress: () => advance(current, 'notice', 'confirm') },
    ], { cancelable: false });
  } catch { cancel(current); }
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
  useEffect(() => {
    if (mounted) throw unavailable();
    mounted = true;
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') cancel(); });
    return () => { mounted = false; listener.remove(); cancel(); };
  }, []);
  if (phase !== 'confirm' && phase !== 'recovery-code' && phase !== 'password') return null;
  const current = pending;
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
