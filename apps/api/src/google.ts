import { SignJWT, createRemoteJWKSet, decodeJwt, importPKCS8, jwtVerify, type JWTPayload } from 'jose';
import { revokeApple } from './apple';
import type { Env, Services, User } from './env';
import { ApiFailure } from './errors';
import { FirestoreStore } from './firestore';

const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

let cached: { value: string; expires: number } | null = null;

async function accessToken(env: Env): Promise<string> {
  if (cached && cached.expires > Date.now()) return cached.value;
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new Error('Missing FIREBASE_CLIENT_EMAIL or FIREBASE_PRIVATE_KEY');
  }
  const key = await importPKCS8(env.FIREBASE_PRIVATE_KEY.replaceAll('\\n', '\n'), 'RS256');
  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit',
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(env.FIREBASE_CLIENT_EMAIL).setAudience(TOKEN_URL)
    .setIssuedAt().setExpirationTime('1h').sign(key);
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cached = { value: body.access_token, expires: Date.now() + (body.expires_in - 120) * 1000 };
  return cached.value;
}

export function toUser(p: JWTPayload): User {
  if (!p.sub) throw new ApiFailure('unauthenticated', 'Sign in again.');
  return { uid: p.sub, authTime: Number(p.auth_time ?? 0) };
}

export function googleServices(env: Env): Services {
  const project = env.FIREBASE_PROJECT_ID;
  const emulated = Boolean(env.FIRESTORE_EMULATOR_HOST && env.FIREBASE_AUTH_EMULATOR_HOST);
  // Emulator tokens are unsigned. Accepting them is only safe for demo projects, which cannot reach real data.
  if (emulated && !project.startsWith('demo-')) throw new Error('Emulators require a demo- project id');

  const token = () => (emulated ? Promise.resolve('owner') : accessToken(env));
  const claims = { issuer: `https://securetoken.google.com/${project}`, audience: project };
  const identity = emulated
    ? `http://${env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com`
    : 'https://identitytoolkit.googleapis.com';

  return {
    store: new FirestoreStore(project, token, emulated ? env.FIRESTORE_EMULATOR_HOST : undefined),
    now: () => new Date(),
    revokeApple: (code) => revokeApple(env, code),
    async verifyToken(jwt) {
      if (emulated) {
        const p = decodeJwt(jwt);
        if (p.aud !== project) throw new ApiFailure('unauthenticated', 'Sign in again.');
        return toUser(p);
      }
      return toUser((await jwtVerify(jwt, JWKS, { ...claims, algorithms: ['RS256'] })).payload);
    },
    async deleteAuthUser(uid) {
      const res = await fetch(`${identity}/v1/projects/${project}/accounts:delete`, {
        method: 'POST',
        headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' },
        body: JSON.stringify({ localId: uid }),
      });
      // Already gone is success: deletion may be retried by the scheduled job.
      if (!res.ok && !(await res.text()).includes('USER_NOT_FOUND')) throw new Error(`Auth delete failed: ${res.status}`);
    },
  };
}
