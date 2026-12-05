import { SplashScreen } from '../features/splash/splash-screen';
import { useLaunch } from '../features/splash/use-launch';

export default function LaunchRoute() {
  useLaunch();
  return <SplashScreen />;
}
