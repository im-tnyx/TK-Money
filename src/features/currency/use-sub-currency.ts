import { useCallback, useLayoutEffect, useState, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import type { GestureResponderEvent } from 'react-native';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { createSwipeRevealCoordinator, createSwipeTouchBoundary, type SwipeRelease } from '../../shared/ui/swipe-reveal';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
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
  const swipeDisabled = view.screenProps.disabled || view.sheet?.visible === true;
  useFocusEffect(useCallback(() => {
    swipe.close();
    return () => swipe.close();
  }, [swipe]));
  useLayoutEffect(() => {
    swipe.close();
  }, [swipe, swipeDisabled]);
  const { preferences } = useCurrencyPreferences();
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
      onRowTouchStart: (event: GestureResponderEvent) => touchBoundary.markInside(event.nativeEvent),
      onRevealStart: () => !swipeDisabled && swipe.start(item.code),
      onActionThreshold: () => { if (!swipeDisabled) swipe.arm(item.code); },
      onRevealEnd: (result: SwipeRelease) => {
        const release = swipeDisabled ? 'closed' : result;
        const accepted = swipe.finish(item.code, release);
        // The gesture only requests the existing confirmation. Its threshold already supplied haptic feedback.
        if (accepted && release === 'action') view.requestRemove(item.code, false);
        return accepted;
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
