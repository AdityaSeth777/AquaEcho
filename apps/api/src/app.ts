import type { ApiError } from '@aquaecho/schema';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import type { AppEnv, Env, Services } from './env';
import { ApiFailure } from './errors';
import { goals } from './routes/goals';
import { links } from './routes/links';
import { me } from './routes/me';
import { sessions } from './routes/sessions';

const failure = (code: ApiError['error']['code'], message: string): ApiError => ({ error: { code, message } });

export function createApp(services: (env: Env) => Services) {
  const app = new Hono<AppEnv>();

  app.use(cors({
    origin: (origin, c) => ((c.env as Env).ALLOWED_ORIGINS.split(',').includes(origin) ? origin : null),
    allowHeaders: ['authorization', 'content-type'],
    allowMethods: ['GET', 'PUT', 'POST', 'PATCH', 'DELETE'],
    maxAge: 86_400,
  }));
  app.get('/health', (c) => c.json({ ok: true }));
  app.use('/v1/*', bodyLimit({
    maxSize: 900_000,
    onError: (c) => c.json(failure('invalid', 'That upload is too large.'), 413),
  }));
  app.use('/v1/*', async (c, next) => {
    const token = c.req.header('authorization')?.match(/^Bearer (.+)$/)?.[1];
    if (!token) throw new ApiFailure('unauthenticated', 'Sign in to continue.');
    const svc = services(c.env);
    c.set('services', svc);
    c.set('user', await svc.verifyToken(token).catch(() => {
      throw new ApiFailure('unauthenticated', 'Sign in again.');
    }));
    if (c.env.RATE_LIMITER && !(await c.env.RATE_LIMITER.limit({ key: c.var.user.uid })).success) {
      throw new ApiFailure('rate_limited', 'Too many requests. Try again in a minute.');
    }
    await next();
  });

  app.route('/v1/me', me);
  app.route('/v1/sessions', sessions);
  app.route('/v1/goals', goals);
  app.route('/v1/links', links);

  app.notFound((c) => c.json(failure('not_found', 'Not found.'), 404));
  app.onError((e, c) => {
    if (e instanceof ApiFailure) return c.json(failure(e.code, e.message), e.status);
    console.error(e);
    return c.json(failure('internal', 'Something went wrong. Your swim is still saved on your device.'), 500);
  });
  return app;
}
