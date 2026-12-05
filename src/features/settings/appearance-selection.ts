type SelectionAction = {
  disabled: boolean;
  selected: boolean;
  tap: () => void;
  clearSaveError: () => void;
  write: () => Promise<void>;
  reportSaveError: () => void;
};

/** Preserve one tap per enabled control press; selecting the current value does not write. */
export async function selectAppearanceOption({
  disabled, selected, tap, clearSaveError, write, reportSaveError,
}: SelectionAction) {
  tap();
  if (selected || disabled) return;
  clearSaveError();
  try {
    await write();
  } catch {
    reportSaveError();
  }
}
