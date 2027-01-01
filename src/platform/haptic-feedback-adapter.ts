export function playHapticTap(
  platform: string,
  vibrate: (milliseconds: number) => void,
  selectionAsync: () => Promise<unknown>,
) {
  try {
    if (platform === 'android') {
      vibrate(50);
    } else if (platform === 'ios') {
      void selectionAsync().catch(() => {});
    }
  } catch {
    // Device haptics must never block the original interaction.
  }
}

export function playHapticSoft(impact: () => Promise<unknown>) {
  try { void impact().catch(() => {}); } catch { /* Best effort, existing preference gate owns admission. */ }
}
