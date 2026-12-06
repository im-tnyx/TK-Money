import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, usePreventRemove, useRouter } from 'expo-router';
import { Keyboard, type GestureResponderEvent } from 'react-native';

import { accountGroupDisplayStore, customAccountGroupStore } from '../../data/preferences/account-group-display';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { createAccountGroupDisplayController } from '../../shared/account-groups/account-group-display';
import { createCustomGroupController, MAX_CUSTOM_GROUPS, MAX_CUSTOM_GROUP_NAME_LENGTH, type CustomGroup, type CustomGroupAction, type CustomGroupPreferences, type CustomGroupResult } from '../../shared/account-groups/custom-account-groups';
import { createSwipeRevealCoordinator, createSwipeTouchBoundary, type SwipeRelease } from '../../shared/ui/swipe-reveal';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { ACCOUNT_GROUPS } from './account-setup-session';

// Shared across route remounts; no reads or writes until the catalogue is opened.
const controller = createAccountGroupDisplayController(accountGroupDisplayStore);
const customController = createCustomGroupController(customAccountGroupStore, ACCOUNT_GROUPS.map(({ label }) => label));

type Editor = Readonly<{
  key: number;
  kind: 'add' | 'rename' | 'delete';
  id: string | null;
  name: string;
  base: CustomGroupPreferences;
  error: string | null;
}>;

const errors: Record<Exclude<CustomGroupResult, 'saved' | 'unchanged'>, string> = {
  name: 'Enter a valid group name of up to 20 characters.',
  duplicate: 'An account group with that name already exists.',
  limit: 'A maximum of five custom groups is allowed.',
  missing: 'This custom group no longer exists.',
  stale: 'The group list changed. Close and reopen this editor.',
  failed: 'Could not save the group. Your previous groups are unchanged. Try again.',
};

export function useAccountGroups() {
  const router = useRouter();
  const { tap } = useHapticFeedback();
  const backGate = useRef(createSettingsNavigationGate());
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const custom = useSyncExternalStore(customController.subscribe, customController.getSnapshot, customController.getSnapshot);
  const [editor, setEditor] = useState<Editor | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const nextKey = useRef(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const swipe = useRef(createSwipeRevealCoordinator<string>(setOpenId, tap)).current;
  const touchBoundary = useRef(createSwipeTouchBoundary()).current;

  const updateEditor = useCallback((next: Editor | null) => {
    editorRef.current = next;
    setEditor(next);
  }, []);

  useEffect(() => { void controller.hydrate(); void customController.hydrate(); }, []);
  useFocusEffect(useCallback(() => {
    backGate.current.reset();
    swipe.close();
    return () => { swipe.close(); updateEditor(null); };
  }, [swipe, updateEditor]));

  const disabled = !state.isReady || state.isSaving || custom.isSaving || editor !== null;
  const customDisabled = !custom.isReady || custom.isSaving || state.isSaving || editor !== null;
  const canAdd = !customDisabled && custom.preferences.groups.length < MAX_CUSTOM_GROUPS &&
    custom.preferences.nextId < Number.MAX_SAFE_INTEGER;

  useLayoutEffect(() => { swipe.close(); }, [swipe, customDisabled]);

  const message = state.hasReadError ? 'Could not load account group settings. Saved settings have not been changed.'
    : !state.isReady ? 'Loading account group settings…'
    : state.isSaving ? 'Saving account group settings…'
    : state.hasSaveError ? 'Could not save account group settings. Your previous setting is unchanged. Try again.'
    : null;
  const customMessage = custom.hasReadError ? 'Could not load custom groups. Saved groups have not been changed.'
    : !custom.isReady ? 'Loading custom groups…'
    : custom.preferences.groups.length === MAX_CUSTOM_GROUPS ? 'Maximum of five custom groups reached.'
    : null;

  function openEditor(kind: Editor['kind'], group?: CustomGroup, feedback = true) {
    const current = customController.getSnapshot();
    if (editorRef.current || !current.isReady || current.isSaving || controller.getSnapshot().isSaving ||
        current.preferences !== custom.preferences) return;
    if (kind === 'add' && (current.preferences.groups.length >= MAX_CUSTOM_GROUPS || current.preferences.nextId >= Number.MAX_SAFE_INTEGER)) return;
    if (kind !== 'add' && (!group || !current.preferences.groups.includes(group))) return;
    swipe.close();
    if (feedback) tap();
    updateEditor({ key: nextKey.current++, kind, id: group?.id ?? null, name: group?.name ?? '', base: current.preferences, error: null });
  }

  const dismissEditor = useCallback(() => {
    if (!editorRef.current || customController.getSnapshot().isSaving) return;
    Keyboard.dismiss();
    updateEditor(null);
  }, [updateEditor]);

  usePreventRemove(editor !== null, dismissEditor);

  async function saveEditor(key: number) {
    const current = editorRef.current;
    if (!current || current.key !== key || customController.getSnapshot().isSaving || controller.getSnapshot().isSaving) return;
    const action: CustomGroupAction = current.kind === 'add' ? { type: 'add', name: current.name }
      : current.kind === 'rename' && current.id !== null ? { type: 'rename', id: current.id, name: current.name }
      : current.kind === 'delete' && current.id !== null ? { type: 'remove', id: current.id }
      : (() => { throw Error('Invalid group editor'); })();
    tap();
    const result = await customController.commit(action, current.base);
    // An old completion must not close or mutate a newly opened editor.
    if (editorRef.current?.key !== key) return;
    if (result === 'saved' || result === 'unchanged') { Keyboard.dismiss(); updateEditor(null); }
    else updateEditor({ ...editorRef.current, error: errors[result] });
  }

  const sheet = editor ? {
    key: editor.key,
    title: editor.kind === 'add' ? 'Add Account Group' : editor.kind === 'rename' ? 'Rename Account Group' : 'Delete Account Group',
    kind: editor.kind,
    name: editor.name,
    error: editor.error,
    isSaving: custom.isSaving,
    onName: (name: string) => {
      const current = editorRef.current;
      if (!current || current.key !== editor.key || current.kind === 'delete' || customController.getSnapshot().isSaving ||
          name.length > MAX_CUSTOM_GROUP_NAME_LENGTH) return;
      updateEditor({ ...current, name, error: null });
    },
    onDismiss: () => { if (editorRef.current?.key === editor.key) dismissEditor(); },
    onSave: () => { void saveEditor(editor.key); },
  } : null;

  const customRows = custom.preferences.groups.map((group) => ({
    ...group,
    swipeOpen: openId === group.id,
    swipeDisabled: customDisabled,
    onRowTouchStart: (event: GestureResponderEvent) => touchBoundary.markInside(event.nativeEvent),
    onRevealStart: () => !customDisabled && !editorRef.current && customController.getSnapshot().preferences === custom.preferences &&
      !customController.getSnapshot().isSaving && swipe.start(group.id),
    onActionThreshold: () => { if (!customDisabled) swipe.arm(group.id); },
    onRevealEnd: (result: SwipeRelease) => {
      const release = customDisabled ? 'closed' : result;
      const accepted = swipe.finish(group.id, release);
      if (accepted && release === 'action') openEditor('delete', group, false);
      return accepted;
    },
    deleteLabel: 'Delete custom group ' + group.name,
    onDelete: () => {
      if (customDisabled || swipe.isDragging()) return;
      swipe.close();
      openEditor('delete', group);
    },
    onPress: () => {
      if (customDisabled || swipe.isDragging()) return;
      if (openId !== null) { swipe.close(); return; }
      openEditor('rename', group);
    },
  }));

  return {
    rows: ACCOUNT_GROUPS.map(({ id, label, detail }) => ({ id, label, detail: state.showDescriptions ? detail : undefined })),
    customRows,
    canAdd,
    sheet,
    showDescriptions: state.showDescriptions,
    disabled,
    message,
    customMessage,
    onRetry: state.hasReadError ? () => { void controller.hydrate(); } : undefined,
    onRetryCustom: custom.hasReadError ? () => { void customController.hydrate(); } : undefined,
    onToggleDescriptions: (value: boolean) => {
      if (disabled || editorRef.current || customController.getSnapshot().isSaving ||
          value === state.showDescriptions || controller.getSnapshot() !== state) return;
      swipe.close();
      tap();
      void controller.commit(value, state);
    },
    // TopBar supplies haptic feedback for Add and Back.
    onAdd: () => { if (canAdd) openEditor('add', undefined, false); },
    onOutsideTouch: (event: GestureResponderEvent) => {
      if (touchBoundary.isOutside(event.nativeEvent) && !swipe.isDragging()) swipe.close();
    },
    onScrollBeginDrag: () => swipe.close(),
    onBack: () => {
      swipe.close();
      if (editorRef.current) { dismissEditor(); return; }
      backGate.current.open(() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/more');
      }, () => {});
    },
  };
}
