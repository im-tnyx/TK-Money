import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Keyboard, Platform, type KeyboardEvent, type LayoutChangeEvent } from 'react-native';
import { dockedKeyboardOverlap, resolveAndroidKeyboardAnimationDuration, resolveAndroidKeyboardHostOverlap } from './bottom-sheet-policy';

/** Shared native keyboard state and local Android residual-overlap animation. */
export function useBottomSheetKeyboard(enabled: boolean, reduceMotion: boolean) {
  const [overlap, setOverlap] = useState(0);
  const [androidOffset] = useState(() => new Animated.Value(0));
  const [androidKeyboardProgress] = useState(() => new Animated.Value(0));
  const viewportBottom = useRef<number | null>(null);
  const keyboardTop = useRef<number | null>(null);
  const target = useRef({ offset: 0, open: 0 });

  const applyAndroidTarget = useCallback((eventDuration: number | null) => {
    const offset = resolveAndroidKeyboardHostOverlap(viewportBottom.current, keyboardTop.current);
    const open = keyboardTop.current === null ? 0 : 1;
    const previous = target.current;
    target.current = { offset, open };
    const duration = eventDuration === null ? 0 : resolveAndroidKeyboardAnimationDuration(eventDuration, reduceMotion);
    function move(value: Animated.Value, from: number, to: number) {
      if (from === to) return;
      value.stopAnimation();
      if (duration === 0) value.setValue(to);
      else Animated.timing(value, { toValue: to, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    }
    move(androidOffset, previous.offset, offset);
    move(androidKeyboardProgress, previous.open, open);
  }, [androidOffset, androidKeyboardProgress, reduceMotion]);

  const onAndroidHostLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    viewportBottom.current = layout.y + layout.height;
    // Native resize has already moved the viewport; only correct its residual.
    if (enabled) applyAndroidTarget(null);
  }, [enabled, applyAndroidTarget]);

  useEffect(() => {
    if (!enabled) { setOverlap(0); return; }
    if (Platform.OS === 'android') {
      const update = (frame: KeyboardEvent['endCoordinates'] | null | undefined, duration: number | null) => {
        const height = frame && Number.isFinite(frame.height) && frame.height > 0 && Number.isFinite(frame.screenY) ? frame.height : 0;
        keyboardTop.current = height > 0 && frame ? frame.screenY : null;
        setOverlap(height);
        applyAndroidTarget(duration);
      };
      const initial = Keyboard.metrics();
      update(initial, null);
      const subscriptions = [
        Keyboard.addListener('keyboardDidShow', event => update(event.endCoordinates, event.duration)),
        Keyboard.addListener('keyboardDidHide', event => update(undefined, event.duration)),
      ];
      return () => {
        subscriptions.forEach(subscription => subscription.remove());
        keyboardTop.current = null;
        target.current = { offset: 0, open: 0 };
        androidOffset.stopAnimation();
        androidKeyboardProgress.stopAnimation();
        androidOffset.setValue(0);
        androidKeyboardProgress.setValue(0);
      };
    }
    const measure = (frame: KeyboardEvent['endCoordinates']) => dockedKeyboardOverlap(Dimensions.get('screen'), frame);
    const update = (event: KeyboardEvent) => setOverlap(measure(event.endCoordinates));
    const hide = () => setOverlap(0);
    const initial = Keyboard.metrics();
    setOverlap(initial ? measure(initial) : 0);
    const subscriptions = [Keyboard.addListener('keyboardWillShow', update), Keyboard.addListener('keyboardWillChangeFrame', update),
      Keyboard.addListener('keyboardWillHide', hide), Keyboard.addListener('keyboardDidHide', hide)];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [enabled, applyAndroidTarget, androidOffset, androidKeyboardProgress]);

  return { overlap: enabled ? overlap : 0, androidOffset, androidKeyboardProgress, onAndroidHostLayout };
}
