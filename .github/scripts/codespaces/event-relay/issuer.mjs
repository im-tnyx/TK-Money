import { isActionsRepository, OWNER_ID } from '../../../../scripts/native/repository-identity.mjs';
// Isolated signing core, NOT an installed issuer or trust attestation.
// An independently reviewed trusted-main caller must provide the private key
// and independently revalidated immutable PR / dedicated Codespace tuple.
// No network, secret reader, executable entrypoint or logging.
import { AUDIENCE, CONTROL_AUDIENCE, REPO_ID, base64url, canonicalClaims,
  canonicalControl, validClaims, validControl } from './protocol.mjs';

const enc = new TextEncoder();
const deny = () => { throw Error('RELAY_ISSUER_DENIED'); };

export function createManualIssuer({ dispatch, privateKey, now = Date.now }) {
  if (!isActionsRepository(dispatch) || dispatch.GITHUB_ACTOR_ID !== String(OWNER_ID) || dispatch.GITHUB_REF !== 'refs/heads/main' ||
      dispatch.GITHUB_EVENT_NAME !== 'workflow_dispatch' || dispatch.GITHUB_RUN_ATTEMPT !== '1' ||
      dispatch.GITHUB_ACTOR !== 'im-tnyx' || dispatch.TRIGGERING_ACTOR !== 'im-tnyx' ||
      dispatch.GITHUB_WORKFLOW_REF !== dispatch.GITHUB_REPOSITORY + '/.github/workflows/expo-pr-preview.yml@refs/heads/main' ||
      !/^[a-f0-9]{40}$/.test(dispatch.GITHUB_SHA ?? '') ||
      !['codespaces_live', 'codespaces_stop'].includes(dispatch.PREVIEW_OPERATION) ||
      privateKey?.type !== 'private' || privateKey.algorithm?.name !== 'Ed25519' ||
      !privateKey.usages?.includes('sign')) deny();
  const live = dispatch.PREVIEW_OPERATION === 'codespaces_live';
  async function sign(version, claims) {
    const prefix = version + '.' + base64url(enc.encode(JSON.stringify(claims)));
    return 'Bearer ' + prefix + '.' + base64url(new Uint8Array(
      await crypto.subtle.sign('Ed25519', privateKey, enc.encode(prefix))));
  }
  async function control(operation, revision, admission, iat, exp) {
    const c = canonicalControl({ aud: CONTROL_AUDIENCE, repo: REPO_ID,
      operation, revision, admission, iat, exp });
    if (!validControl(c, now())) deny();
    return sign('ctl1', c);
  }
  return Object.freeze({
    inspect() {
      const iat = now();
      return control('inspect', null, null, iat, iat + 30_000);
    },
    // Manual Live may fence a failed activation. Manual Stop cannot reserve
    // or mint admission. Real trusted workflow serialization remains a gate.
    stop(revision) {
      const iat = now();
      return control('stop', revision, null, iat, iat + 30_000);
    },
    async reserve(revision, tuple, { generation = crypto.randomUUID(), iat = now(), exp = iat + 30_000 } = {}) {
      if (!live) deny();
      const claims = canonicalClaims({ ...tuple, aud: AUDIENCE, repo: REPO_ID, generation, iat, exp });
      if (!validClaims(claims, now())) deny();
      const authorization = await control('reserve', revision, claims, iat, exp);
      let released = false;
      return Object.freeze({
        authorization, claims: Object.freeze(claims),
        // Release only after a trusted caller receives the exact successful
        // TLS reservation response. This check is not remote attestation.
        async release(receipt) {
          if (released || receipt?.revision !== revision + 1 ||
              receipt?.generation !== generation || receipt?.state !== 'reserved' ||
              receipt?.highWater !== iat || !validClaims(claims, now())) deny();
          released = true;
          return sign('v1', claims);
        },
      });
    },
  });
}
