import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export const supportsAndroidSurfaceBlur = Platform.OS === 'android' && Platform.Version >= 31;

export function useSurfaceBlur() {
  const [iosAllowsBlur, setIOSAllowsBlur] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;

    let useInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', (enabled) => {
      useInitialValue = false;
      setIOSAllowsBlur(!enabled);
    });

    void AccessibilityInfo.isReduceTransparencyEnabled().then((enabled) => {
      if (useInitialValue) setIOSAllowsBlur(!enabled);
    }, () => {
      // Use an opaque surface if the accessibility preference is unavailable.
    });

    return () => {
      useInitialValue = false;
      subscription.remove();
    };
  }, []);

  return supportsAndroidSurfaceBlur || iosAllowsBlur;
}
