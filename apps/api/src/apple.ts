import { SignJWT, importPKCS8 } from 'jose';
import type { Env } from './env';

const APPLE = 'https://appleid.apple.com';

/**
 * Ends AquaEcho's Sign in with Apple link, which Apple requires when an account is deleted.
 * `code` comes from signing in again on the iPhone just before deleting, and works once.
 * Returns false rather than throwing: an Apple outage must never stop someone deleting their data.
 */
export async function revokeApple(env: Env, code: string, send: typeof fetch = (...a) => fetch(...a)): Promise<boolean> {
  const { APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY, APPLE_CLIENT_ID } = env;
  if (!APPLE_TEAM_ID || !APPLE_KEY_ID || !APPLE_PRIVATE_KEY || !APPLE_CLIENT_ID) return false;
  try {
    const key = await importPKCS8(APPLE_PRIVATE_KEY.replaceAll('\\n', '\n'), 'ES256');
    const secret = await new SignJWT().setProtectedHeader({ alg: 'ES256', kid: APPLE_KEY_ID })
      .setIssuer(APPLE_TEAM_ID).setSubject(APPLE_CLIENT_ID).setAudience(APPLE).setIssuedAt().setExpirationTime('5m').sign(key);
    const post = (path: string, fields: Record<string, string>) =>
      send(`${APPLE}/auth/${path}`, { method: 'POST', body: new URLSearchParams({ client_id: APPLE_CLIENT_ID, client_secret: secret, ...fields }) });
    const res = await post('token', { grant_type: 'authorization_code', code });
    if (!res.ok) return false;
    const { refresh_token: token } = (await res.json()) as { refresh_token?: string };
    return Boolean(token) && (await post('revoke', { token: token!, token_type_hint: 'refresh_token' })).ok;
  } catch {
    return false;
  }
}
