import { useCallback, useLayoutEffect, useState, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import type { GestureResponderEvent } from 'react-native';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { createSwipeRevealCoordinator, createSwipeTouchBoundary, type SwipeRelease } from '../../shared/ui/swipe-reveal';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import { currencyReferenceSymbol } from '../../shared/currency/currency-catalog';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { formatCurrencyReferenceRow } from '../../shared/currency/currency-formatter';
import { useCurrencySettings } from './use-currency-settings';
import { useReferenceRates } from './use-reference-rate';

export function useSubCurrency() {
  const view = useCurrencySettings('sub');
  const { tap } = useHapticFeedback();
  const [openCode, setOpenCode] = useState<CurrencyCode | null>(null);
  const swipe = useRef(createSwipeRevealCoordinator<CurrencyCode>(setOpenCode, tap)).current;
  const touchBoundary = useRef(createSwipeTouchBoundary()).current;
  const { preferences, getSnapshot } = useCurrencyPreferences();
  const gestureOrigin = useRef<{ code: CurrencyCode; expected: CurrencyPreferences } | null>(null);
  const swipeDisabled = view.screenProps.disabled || view.sheet?.visible === true || view.removingCode !== null;
  useFocusEffect(useCallback(() => {
    swipe.close();
    return () => swipe.close();
  }, [swipe]));
  useLayoutEffect(() => {
    swipe.close();
  }, [swipe, swipeDisabled, preferences]);
  const { mainCode, mainDisplay, subCodes } = preferences;
  const quotes = useReferenceRates(view.screenProps.isReady ? subCodes : [], mainCode);
  const subCurrencies = view.screenProps.subCurrencies.map((item) => {
    const result = quotes[item.code];
    const rate = result?.status === 'ready' ? result.rate : null;
    const caption = item.code + ' · ' + item.name + ' (' + currencyReferenceSymbol(item.code) + ')';
    return {
      ...item,
      swipeOpen: openCode === item.code,
      swipeDisabled,
      actionPending: view.removingCode === item.code,
      onRowTouchStart: (event: GestureResponderEvent) => touchBoundary.markInside(event.nativeEvent),
      onRevealStart: () => {
        if (swipeDisabled || getSnapshot().preferences !== preferences || !swipe.start(item.code)) return false;
        gestureOrigin.current = { code: item.code, expected: preferences };
        return true;
      },
      onActionThreshold: () => { if (!swipeDisabled) swipe.arm(item.code); },
      onRevealEnd: (result: SwipeRelease) => {
        const release = swipeDisabled ? 'closed' : result;
        const accepted = swipe.finish(item.code, release);
        if (!accepted) return false;
        const origin = gestureOrigin.current;
        gestureOrigin.current = null;
        // A completed long swipe is explicit consent; its threshold already supplied haptic feedback.
        if (release === 'action') return origin?.code === item.code && view.requestRemove(item.code, false, origin.expected);
        return true;
      },
      deleteLabel: 'Remove ' + item.code + ' currency',
      onDelete: () => {
        if (swipeDisabled || swipe.isDragging()) return;
        swipe.close();
        view.requestRemove(item.code, true);
      },
      onPress: () => {
        if (swipeDisabled || swipe.isDragging()) return;
        if (openCode !== null) { swipe.close(); return; }
        item.onPress();
      },
      referenceLabel: formatCurrencyReferenceRow(item.code, mainCode, mainDisplay, rate?.rate ?? null, result?.status !== 'unavailable'),
      referenceSubtitle: caption + (rate ? ' · ' + rate.date : result?.status === 'unavailable' ? ' · Rate unavailable' : ' · Loading rate…'),
    };
  });
  return {
    ...view,
    screenProps: {
      ...view.screenProps,
      onOutsideTouch: (event: GestureResponderEvent) => {
        if (touchBoundary.isOutside(event.nativeEvent) && !swipe.isDragging()) swipe.close();
      },
      onScrollBeginDrag: () => swipe.close(),
      onAdd: () => { swipe.close(); view.screenProps.onAdd(); },
      goBack: () => { swipe.close(); view.screenProps.goBack(); },
      subCurrencies,
      hasReferenceRates: subCurrencies.some(({ code }) => quotes[code]?.status === 'ready'),
    },
  };
}
