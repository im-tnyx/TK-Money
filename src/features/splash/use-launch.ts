import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';

import { useAppStartupReady } from '../../platform/startup/app-startup-readiness';

export function useLaunch() {
  const router = useRouter();
  const startupReady = useAppStartupReady();
  const [splashElapsed, setSplashElapsed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSplashElapsed(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (startupReady && splashElapsed) router.replace('/(tabs)/transactions');
  }, [startupReady, splashElapsed, router]);

}
