import { MoreScreen } from '../../../features/settings/more-screen';
import { useMoreScreen } from '../../../features/settings/use-more-screen';

export default function MoreRoute() {
  const screenProps = useMoreScreen();
  return <MoreScreen {...screenProps} />;
}
