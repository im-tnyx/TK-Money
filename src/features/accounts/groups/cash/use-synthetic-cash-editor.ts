import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAccountsRoot } from '../../../../platform/accounts/accounts-provider';
import { sameCashFormOrigin, validateCashForm, type CashFormContext } from './cash-form';
import type { createCashRuntime } from './cash-runtime';
import { createSyntheticCashIdentityFactory } from './synthetic-cash-identity';

type Runtime = ReturnType<typeof createCashRuntime>;
type Binding = Readonly<{ runtime: Runtime; id: string; lease: NonNullable<ReturnType<Runtime['attachEditor']>> }>;
const identities = createSyntheticCashIdentityFactory();
const noSubscribe = () => () => {};
const noSnapshot = () => null;
const listReady = (status: string | undefined) => status === 'ready' || status === 'empty';
function editable(status: string | undefined) {
  return status === 'idle' || status === 'invalid' || status === 'preparation-failed';
}

/** Bind the existing editor only on confirmed Save. The durable journal remains
 * the root owner's responsibility. Never mount or write against production.
 */
export function useSyntheticCashEditor(rendered: CashFormContext, readContext: () => CashFormContext) {
  const { snapshot, synthetic, getRootSnapshot } = useAccountsRoot();
  const enabled = __DEV__ && synthetic;
  const runtime = enabled && snapshot.status === 'ready' ? snapshot.runtime : null;
  const pending = enabled && (snapshot.status === 'ready' || snapshot.status === 'recovering') && !!snapshot.recovery;
  const editor = useSyncExternalStore(runtime?.subscribeEditor ?? noSubscribe, runtime?.getEditor ?? noSnapshot, noSnapshot);
  const list = useSyncExternalStore(runtime?.list.subscribe ?? noSubscribe, runtime?.list.getSnapshot ?? noSnapshot, noSnapshot);
  const live = useRef(readContext);
  useLayoutEffect(() => { live.current = readContext; }, [readContext]);
  const bindingRef = useRef<Binding | null>(null);
  const [binding, setBinding] = useState<Binding | null>(null);
  const [identityFailed, setIdentityFailed] = useState(false);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const b = bindingRef.current;
      if (b && !b.lease.release()) b.lease.detach();
      bindingRef.current = null;
    };
  }, []);

  const owned = binding && binding.runtime === runtime && editor?.id === binding.id && editor.attached ? editor : null;
  const locked = !!owned && (owned.running || !editable(owned.state.status));
  function liveBinding() {
    const b = bindingRef.current;
    return b?.lease.getSnapshot() ? b : null;
  }
  function isRunning() {
    const b = liveBinding();
    return !!b && b.runtime.getEditor()?.running === true;
  }
  function blocksEdits() {
    const b = liveBinding();
    return !!b && (isRunning() || !editable(b.lease.getSnapshot()?.status));
  }
  const savedEditorId = owned?.state.status === 'saved' && !owned.running ? owned.id : null;
  function isSavedEditor(id: string): boolean {
    const b = liveBinding();
    const now = getRootSnapshot();
    if (!mounted.current || !b || b.id !== id || now.status !== 'ready' || now.runtime !== b.runtime) return false;
    const current = b.runtime.getEditor();
    return !!current && current.id === id && current.attached && !current.running && current.state.status === 'saved';
  }
  const valid = validateCashForm(rendered);
  const canSave = !!runtime && !pending && !list?.busy && listReady(list?.read.status) && (!editor || !!owned) && !locked && valid.ok;

  function save() {
    const now = getRootSnapshot();
    if (!mounted.current || !enabled || !runtime || now.status !== 'ready' || now.runtime !== runtime || now.recovery ||
        runtime.list.getSnapshot().busy || !listReady(runtime.list.getSnapshot().read.status) || blocksEdits()) return;
    const expected = validateCashForm(rendered);
    const current = validateCashForm(live.current());
    if (!expected.ok || !current.ok || !sameCashFormOrigin(expected.value.origin, current.value.origin)) return;
    let b = liveBinding();
    if (b && b.runtime !== runtime) return;
    if (!b) {
      if (runtime.getEditor()) return;
      let id: string;
      try { id = identities.editorId(); } catch { setIdentityFailed(true); return; }
      const lease = runtime.attachEditor(id, { readContext: () => live.current(), prepareIdentity: identities.prepareIdentity });
      if (!lease) return;
      b = Object.freeze({ runtime, id, lease });
      bindingRef.current = b;
      setBinding(b);
    }
    setIdentityFailed(false);
    void b.lease.save(rendered);
  }
  function retryRefresh() {
    const b = liveBinding();
    if (mounted.current && b && b.lease.getSnapshot()?.status === 'saved-refresh-failed' && !isRunning()) void b.lease.retryRefresh();
  }
  let message: string | null = null;
  if (enabled && (rendered.group === 'cash' || owned)) {
    const prefix = 'Synthetic test storage only. Do not enter real financial data. ';
    let detail = 'Enter a name. Opening balance is optional; leave it blank for zero.';
    switch (owned?.state.status) {
      case 'preparing': case 'saving': detail = 'Saving synthetic Cash. Keep this screen open.'; break;
      case 'refreshing': detail = 'Cash saved. Refreshing the account list.'; break;
      case 'saved': detail = 'Cash saved. Returning to Account. Use Close if navigation does not complete.'; break;
      case 'saved-refresh-failed': detail = 'Cash saved. Retry only the list refresh, or use Close for Account recovery.'; break;
      case 'retry-required': case 'retry-blocked': case 'conflict': detail = 'Save requires reconciliation. Use Close for Account recovery; do not submit another Save.'; break;
      case 'preparation-failed': detail = 'Synthetic identity or command could not be prepared.'; break;
      default:
        if (pending) detail = 'Resolve pending Cash recovery on Account before saving.';
        else if (!runtime) detail = 'Initialize synthetic Cash storage on Account first.';
        else if (editor && !owned) detail = 'Another Cash editor owns this runtime. Return to Account.';
        else if (identityFailed) detail = 'Synthetic identity could not be prepared.';
        else if (!listReady(list?.read.status)) detail = 'Refresh accounts on Account before saving.';
    }
    message = prefix + detail;
  }
  return { canSave, save, locked, blocksEdits, running: !!owned?.running, isRunning,
    message, savedEditorId, isSavedEditor,
    onRetryRefresh: owned?.state.status === 'saved-refresh-failed' && !owned.running ? retryRefresh : undefined };
}
