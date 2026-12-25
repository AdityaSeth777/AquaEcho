import { decodeJwt, decodeProtectedHeader, exportPKCS8, generateKeyPair } from 'jose';
import { describe, expect, it } from 'vitest';
import { revokeApple } from '../src/apple';
import { harness } from './helpers';

const { privateKey } = await generateKeyPair('ES256', { extractable: true });
const keys = { APPLE_TEAM_ID: 'TEAM', APPLE_KEY_ID: 'KEY', APPLE_CLIENT_ID: 'com.aquaecho.app', APPLE_PRIVATE_KEY: (await exportPKCS8(privateKey)).replaceAll('\n', '\\n') };

describe('ending Sign in with Apple', () => {
  const { env } = harness();
  it('swaps the code for a token and revokes it', async () => {
    const sent: { url: string; body: URLSearchParams }[] = [];
    const send = (async (url: string, init: RequestInit) => {
      sent.push({ url, body: init.body as URLSearchParams });
      return url.endsWith('/token') ? Response.json({ refresh_token: 'r1' }) : new Response(null);
    }) as typeof fetch;
    expect(await revokeApple({ ...env, ...keys }, 'c1', send)).toBe(true);
    expect(sent.map((s) => s.url)).toEqual(['https://appleid.apple.com/auth/token', 'https://appleid.apple.com/auth/revoke']);
    expect(sent[0]!.body.get('code')).toBe('c1');
    expect(sent[1]!.body.get('token')).toBe('r1');
    const secret = sent[0]!.body.get('client_secret')!;
    expect(decodeProtectedHeader(secret)).toMatchObject({ alg: 'ES256', kid: 'KEY' });
    expect(decodeJwt(secret)).toMatchObject({ iss: 'TEAM', sub: 'com.aquaecho.app', aud: 'https://appleid.apple.com' });
  });
  it('reports failure instead of throwing', async () => {
    expect(await revokeApple(env, 'c1')).toBe(false);
    expect(await revokeApple({ ...env, ...keys }, 'c1', async () => new Response(null, { status: 400 }))).toBe(false);
    expect(await revokeApple({ ...env, ...keys }, 'c1', async () => { throw new Error('down'); })).toBe(false);
  });
  it('deletes the account whether or not Apple answers', async () => {
    for (const works of [true, false]) {
      const h = harness();
      const codes: string[] = [];
      h.services.revokeApple = async (code) => { codes.push(code); return works; };
      expect((await h.call('stale:asha', 'DELETE', '/me', { appleCode: 'c1' })).status).toBe(403);
      expect(codes).toEqual([]);
      expect((await h.call('asha', 'DELETE', '/me', { appleCode: 'c1' })).body).toEqual({ done: true, appleRevoked: works });
      expect(h.deletedAuth).toEqual(['asha']);
    }
  });
});
