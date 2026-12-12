// Test-only minimal close probe. Never imported by the candidate Worker.
import { DurableObject } from 'cloudflare:workers';

const MODES = new Set(['regular', 'hibernate-close', 'hibernate-send',
  'hibernate-lock', 'hibernate-locked-callback', 'hibernate-after-lock']);
const state = ws => ws.readyState;

export default {
  fetch(request, env) {
    const [, operation, mode, extra] = new URL(request.url).pathname.split('/');
    if (extra !== undefined || !MODES.has(mode) ||
        !((operation === 'connect' && request.method === 'GET') ||
          (operation === 'finish' && request.method === 'POST'))) {
      return new Response(null, { status: 404 });
    }
    return env.PROBE.get(env.PROBE.idFromName(mode)).fetch(request);
  },
};

export class CloseProbe extends DurableObject {
  regular = null;

  async fetch(request) {
    const [, operation, mode] = new URL(request.url).pathname.split('/');
    if (operation === 'connect') {
      const [client, server] = Object.values(new WebSocketPair());
      if (mode === 'regular') {
        server.accept();
        this.regular = server;
        server.addEventListener('close', event => {
          console.log('CLOSE_PROBE_CALLBACK', mode, state(server), event.code, event.wasClean);
          if (state(server) === 2) server.close();
        });
      } else {
        this.ctx.acceptWebSocket(server);
        server.serializeAttachment({ mode });
      }
      return new Response(null, { status: 101, webSocket: client });
    }

    const ws = mode === 'regular' ? this.regular : this.ctx.getWebSockets()[0];
    if (!ws || state(ws) !== 1) return new Response(null, { status: 409 });
    const finish = () => {
      const before = state(ws);
      if (mode !== 'hibernate-close') ws.send('probe-terminal');
      ws.close(1008, 'probe ended');
      const after = state(ws);
      console.log('CLOSE_PROBE_SENT', mode, before, after);
      return Response.json({ before, after });
    };
    const persist = async () => {
      await this.ctx.storage.put('closed', true);
      await this.ctx.storage.sync();
    };
    if (mode === 'hibernate-lock' || mode === 'hibernate-locked-callback') {
      return this.ctx.blockConcurrencyWhile(async () => {
        await persist();
        return finish();
      });
    }
    if (mode === 'hibernate-after-lock') {
      await this.ctx.blockConcurrencyWhile(persist);
      return finish();
    }
    return finish();
  }

  async webSocketClose(ws, code, reason, wasClean) {
    const mode = ws.deserializeAttachment()?.mode;
    console.log('CLOSE_PROBE_CALLBACK', mode, state(ws), code, wasClean);
    const acknowledge = () => {
      // If the outgoing side is already closed this is a no-op. Reply to
      // valid peer closes only; 1006 is not a wire close code.
      if (code !== 1006 && state(ws) === 2) ws.close();
    };
    if (mode === 'hibernate-locked-callback') {
      await this.ctx.blockConcurrencyWhile(async () => {
        await this.ctx.storage.get('closed');
        acknowledge();
      });
    } else acknowledge();
  }

  webSocketError(ws) {
    console.log('CLOSE_PROBE_ERROR', ws.deserializeAttachment()?.mode, state(ws));
  }
}
