import { DisclosureIndicator } from '../../shared/ui/disclosure-indicator';

/** Form-only size and weight; expansion and RTL direction remain shared. */
export function AccountDisclosureChevron({ expanded }: { expanded: boolean }) {
  return <DisclosureIndicator expanded={expanded} presentation="form" />;
}
