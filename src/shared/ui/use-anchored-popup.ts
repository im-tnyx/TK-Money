import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { I18nManager, Keyboard, useWindowDimensions, type LayoutChangeEvent, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { popupBounds, resolveAnchoredPopup, validPopupRect, type PopupRect } from './anchored-popup-placement';

export type NativePopupAnchor = ComponentRef<typeof View>;

type Measurement = { anchor: PopupRect; frame: PopupRect };

/** Presentation-only native measurement. A stale or unmounted trigger cannot position another popup. */
export function useAnchoredPopup({ anchor, maxWidth, gap, edge, onDismiss }: {
  anchor: NativePopupAnchor | null; maxWidth: number; gap: number; edge: number; onDismiss: () => void;
}) {
  const overlayRef = useRef<NativePopupAnchor>(null);
  const revision = useRef(0);
  const alive = useRef(false);
  const dismiss = useRef(onDismiss);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  useEffect(() => { dismiss.current = onDismiss; }, [onDismiss]);

  const measure = useCallback(() => {
    const overlay = overlayRef.current;
    if (!alive.current || !overlay || !anchor) return;
    const request = ++revision.current;
    overlay.measureInWindow((x, y, width, height) => {
      if (!alive.current || request !== revision.current) return;
      const frame = { x, y, width, height };
      anchor.measureInWindow((ax, ay, aw, ah) => {
        if (!alive.current || request !== revision.current) return;
        const rect = { x: ax, y: ay, width: aw, height: ah };
        if (!validPopupRect(frame) || !validPopupRect(rect)) { dismiss.current(); return; }
        setMeasurement({ anchor: rect, frame });
      });
    });
  }, [anchor]);

  useEffect(() => {
    alive.current = true;
    if (!anchor) dismiss.current();
    else measure();
    const hide = Keyboard.addListener('keyboardDidHide', measure);
    const show = Keyboard.addListener('keyboardDidShow', measure);
    return () => {
      alive.current = false;
      revision.current++;
      hide.remove(); show.remove();
    };
  }, [anchor, measure]);

  useEffect(() => { measure(); }, [measure, window.width, window.height, insets.top, insets.right, insets.bottom, insets.left]);

  const bounds = measurement ? popupBounds(measurement.frame, insets, edge) : null;
  const width = bounds ? Math.min(maxWidth, Math.max(0, bounds.right - bounds.left)) : maxWidth;
  const placement = measurement && bounds && cardHeight > 0
    ? resolveAnchoredPopup(measurement.anchor, measurement.frame, bounds, width, cardHeight, gap, I18nManager.isRTL) : null;
  useEffect(() => {
    if (measurement && cardHeight > 0 && !placement) dismiss.current();
  }, [measurement, cardHeight, placement?.left, placement?.top]);
  const ready = placement !== null;
  return {
    overlayRef, onOverlayLayout: measure,
    onCardLayout: (event: LayoutChangeEvent) => setCardHeight(event.nativeEvent.layout.height),
    cardStyle: { width, start: placement && measurement ? (I18nManager.isRTL ? measurement.frame.width - placement.left - width : placement.left) : 0,
      top: placement?.top ?? 0, opacity: ready ? 1 : 0 },
    ready,
  };
}
