import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';

import { SplashScreen } from '../features/splash/splash-screen';
import { useAppTheme } from '../shared/theme/theme-provider';

export default function LaunchRoute() {
  const router = useRouter();
  const { isReady } = useAppTheme();
  const [splashElapsed, setSplashElapsed] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    const timer = setTimeout(() => setSplashElapsed(true), 1200);
    return () => clearTimeout(timer);
  }, [isReady]);

  useEffect(() => {
    if (isReady && splashElapsed) router.replace('/(tabs)/transactions');
  }, [isReady, splashElapsed, router]);

  return <SplashScreen />;
}
