import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let useInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      useInitialValue = false;
      setReduceMotion(enabled);
    });

    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (useInitialValue) setReduceMotion(enabled);
    }, () => {
      // Keep animations disabled if the setting is unavailable.
    });

    return () => {
      useInitialValue = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
