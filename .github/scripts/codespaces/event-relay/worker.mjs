import { DurableObject } from 'cloudflare:workers';
import { entryFetch, relayFetch, socketEnded } from './relay.mjs';

// This candidate is not imported by any existing preview workflow.
export default { fetch: entryFetch };

export class PreviewRelay extends DurableObject {
  // Standard WebSocket API: the pinned workerd close matrix demonstrated
  // clean terminal close here, unlike its hibernatable WebSocket variants.
  // This registry is intentionally volatile; never restore a socket from
  // SQLite or reconnect after process loss. Admission high-water stays durable.
  #sockets = new Map();
  #ending = new WeakSet();

  #relayContext = {
    storage: this.ctx.storage,
    blockConcurrencyWhile: fn => this.ctx.blockConcurrencyWhile(fn),
    getWebSockets: () => [...this.#sockets.keys()],
    socketGeneration: ws => this.#sockets.get(ws),
  };

  #finish(server) {
    if (!this.#sockets.has(server) || this.#ending.has(server)) return;
    this.#ending.add(server);
    // Keep the generation association available until the serialized
    // revocation completes. Repeated close/error callbacks are idempotent.
    this.ctx.waitUntil((async () => {
      try {
        await socketEnded(this.#relayContext, server);
      } catch {
        try { server.close(1008, 'session ended'); } catch { /* no delivery */ }
      } finally {
        this.#sockets.delete(server);
      }
    })());
  }

  #upgrade(generation) {
    const [client, server] = Object.values(new WebSocketPair());
    this.#sockets.set(server, generation);
    try {
      // The relay is server-to-client only. Every unsolicited application
      // message revokes the generation; there is no command or heartbeat.
      const finish = () => this.#finish(server);
      server.addEventListener('message', finish, { once: true });
      server.addEventListener('close', finish, { once: true });
      server.addEventListener('error', finish, { once: true });
      server.accept();
      return new Response(null, { status: 101, webSocket: client });
    } catch (error) {
      this.#sockets.delete(server);
      try { server.close(1008, 'session ended'); } catch { /* no delivery */ }
      throw error;
    }
  }

  fetch(request) {
    return relayFetch(this.#relayContext, this.env, request, {
      makeUpgrade: (_, generation) => this.#upgrade(generation),
    });
  }
}
