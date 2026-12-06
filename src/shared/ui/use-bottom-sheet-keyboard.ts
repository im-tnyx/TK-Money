import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, Platform, type KeyboardEvent } from 'react-native';
import { dockedKeyboardOverlap } from './bottom-sheet-policy';

/** Native keyboard state is separate from the presentational modal shell. */
export function useBottomSheetKeyboard(enabled: boolean) {
  const [overlap, setOverlap] = useState(0);
  useEffect(() => {
    if (!enabled) { setOverlap(0); return; }
    const measure = (frame: KeyboardEvent['endCoordinates']) =>
      Platform.OS === 'ios' ? dockedKeyboardOverlap(Dimensions.get('screen'), frame) : Math.max(0, frame.height);
    const update = (event: KeyboardEvent) => setOverlap(measure(event.endCoordinates));
    const hide = () => setOverlap(0);
    const initial = Keyboard.metrics();
    setOverlap(initial ? measure(initial) : 0);
    const subscriptions = Platform.OS === 'ios'
      ? [Keyboard.addListener('keyboardWillShow', update), Keyboard.addListener('keyboardWillChangeFrame', update),
        Keyboard.addListener('keyboardWillHide', hide), Keyboard.addListener('keyboardDidHide', hide)]
      : [Keyboard.addListener('keyboardDidShow', update), Keyboard.addListener('keyboardDidHide', hide)];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [enabled]);
  return enabled ? overlap : 0;
}
