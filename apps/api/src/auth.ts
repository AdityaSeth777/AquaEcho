import { DEVICE_TOKEN_PREFIX, type Device, type Profile } from '@aquaecho/schema';
import type { MiddlewareHandler } from 'hono';
import { hash } from './codes';
import type { AppEnv } from './env';
import { ApiFailure } from './errors';

/** Everything a watch may do. A lost watch must not expose history or change the account. */
const DEVICE_ROUTES = [/^GET \/v1\/me$/, /^PUT \/v1\/sessions\/[^/]+$/];

export const authenticate: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = c.req.header('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new ApiFailure('unauthenticated', 'Sign in to continue.');
  const { store, verifyToken } = c.var.services;

  if (token.startsWith(DEVICE_TOKEN_PREFIX)) {
    const device = (await store.get(`devices/${await hash(token)}`)) as Device | null;
    if (!device) throw new ApiFailure('unauthenticated', 'This watch is no longer paired.');
    if (!DEVICE_ROUTES.some((r) => r.test(`${c.req.method} ${c.req.path}`))) {
      throw new ApiFailure('forbidden', 'Use the phone app or website for this.');
    }
    c.set('user', { uid: device.uid, authTime: 0 });
    c.set('subject', device.uid);
  } else {
    const user = await verifyToken(token).catch(() => {
      throw new ApiFailure('unauthenticated', 'Sign in again.');
    });
    const subject = c.req.header('x-swimmer') ?? user.uid;
    if (subject !== user.uid) {
      const child = /^[\w-]+$/.test(subject) ? ((await store.get(`users/${subject}`)) as Profile | null) : null;
      if (child?.guardianUid !== user.uid) throw new ApiFailure('not_found', 'Swimmer not found.');
    }
    c.set('user', user);
    c.set('subject', subject);
  }
  if (c.env.RATE_LIMITER && !(await c.env.RATE_LIMITER.limit({ key: c.var.user.uid })).success) {
    throw new ApiFailure('rate_limited', 'Too many requests. Try again in a minute.');
  }
  await next();
};
