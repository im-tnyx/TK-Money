export type OwnedNotification = Readonly<{ id: string; scope: string; owner: 'tk-money-payment-reminder-v1' }>;
export type VerifiedNotificationInventory = Readonly<{ status: 'verified'; scope: string; owned: readonly OwnedNotification[] }>;
/** Native port must prove experience isolation BEFORE issuing a verified
 * inventory. Payload tags alone are not that proof; no native issuer exists yet.
 * A rejected/late cancellation quarantines this instance; restart must inspect OS state. */
export function createOwnedNotificationCleanup(scope: string, port: {
  inventory(): Promise<VerifiedNotificationInventory>;
  cancel(id: string): Promise<void>;
}) {
  let busy = false, uncertain = false;
  return Object.freeze({ async verifyClean(): Promise<'verified' | 'uncertain'> {
    if (busy || uncertain) return 'uncertain';
    try {
      const after = await port.inventory();
      return after.status === 'verified' && after.scope === scope && after.owned.length === 0 ? 'verified' : 'uncertain';
    } catch { return 'uncertain'; }
  }, async cleanup(): Promise<'verified-clean' | 'uncertain'> {
    if (busy || uncertain) return 'uncertain'; busy = true;
    try {
      const inventory = await port.inventory();
      if (inventory.status !== 'verified' || inventory.scope !== scope || inventory.owned.some(n =>
        n.scope !== scope || n.owner !== 'tk-money-payment-reminder-v1' || !n.id) ||
        new Set(inventory.owned.map(n => n.id)).size !== inventory.owned.length) throw new Error('Notification ownership unverified');
      for (const notification of inventory.owned) await port.cancel(notification.id);
      const after = await port.inventory();
      if (after.status !== 'verified' || after.scope !== scope || after.owned.length !== 0) throw new Error('Notification cleanup unconfirmed');
      return 'verified-clean';
    } catch { uncertain = true; return 'uncertain'; } finally { busy = false; }
  } });
}
