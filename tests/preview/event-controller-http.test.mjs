import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createMetadataReader, refreshRetryDelay } from '../../.github/scripts/codespaces/active-preview-session.mjs';
import { readBounded } from '../../.github/scripts/codespaces/verify-codespace-served-source.mjs';

test('metadata reader aborts a pending request without converting cancellation into retryable failure', async () => {
  const controller = new AbortController();
  let calls = 0, requestSignal;
  const read = createMetadataReader('ghu_' + 'a'.repeat(36), (_, options) => {
    calls++;
    requestSignal = options.signal;
    return new Promise((resolve, reject) => {
      requestSignal.addEventListener('abort', () => reject(Error('fixture secret')), { once: true });
    });
  });
  const pending = read('pulls/22', controller.signal);
  const rejected = assert.rejects(pending, error =>
    error.message === 'ACTIVE_REFRESH_ABORTED' && refreshRetryDelay(error, null, 0) === null);
  controller.abort(Error('fixture secret'));
  await rejected;
  assert.equal(requestSignal.aborted, true);
  await assert.rejects(read('pulls/22', controller.signal), /ACTIVE_REFRESH_ABORTED/);
  assert.equal(calls, 1);
});

test('metadata reader discards an otherwise successful response after cancellation', async () => {
  const controller = new AbortController();
  const read = createMetadataReader('ghu_' + 'b'.repeat(36), async () => {
    controller.abort();
    return new Response('{"fixture":true}', { status: 200 });
  });
  await assert.rejects(read('pulls/22', controller.signal), /ACTIVE_REFRESH_ABORTED/);
});

test('actual loopback Metro body read is aborted and does not return parsed success',
  { timeout: 10000 }, async t => {
    const controller = new AbortController();
    let started;
    const responseStarted = new Promise(resolve => { started = resolve; });
    const server = createServer((_, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.write('{"incomplete":');
      started();
    });
    t.after(() => { server.closeAllConnections(); server.close(); });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const port = server.address().port;
    const url = 'http://127.0.0.1:' + port + '/fixture';
    const pending = readBounded(url, 65536, {}, port, controller.signal);
    const rejected = assert.rejects(pending, /ACTIVE_REFRESH_ABORTED/);
    await responseStarted;
    controller.abort();
    await rejected;
    await assert.rejects(readBounded(url, 65536, {}, port, controller.signal), /ACTIVE_REFRESH_ABORTED/);
  });
