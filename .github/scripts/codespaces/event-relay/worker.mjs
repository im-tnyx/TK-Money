import { DurableObject } from 'cloudflare:workers';
import { entryFetch, relayFetch, socketEnded } from './relay.mjs';

// This candidate is not imported by any existing preview workflow.
export default { fetch: entryFetch };

export class PreviewRelay extends DurableObject {
  fetch(request) { return relayFetch(this.ctx, this.env, request); }
  // The relay is server-to-client only. No application heartbeat, commands,
  // subscription mutation or client-selected PR on the socket.
  async webSocketMessage(ws) { await socketEnded(this.ctx, ws); }
  async webSocketClose(ws) { await socketEnded(this.ctx, ws); }
  async webSocketError(ws) { await socketEnded(this.ctx, ws); }
}
