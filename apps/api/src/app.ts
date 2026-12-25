import type { ApiError } from '@aquaecho/schema';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import type { AppEnv, Env, Services } from './env';
import { authenticate } from './auth';
import { ApiFailure } from './errors';
import { devices, pairing } from './routes/devices';
import { goals } from './routes/goals';
import { links } from './routes/links';
import { me } from './routes/me';
import { minors } from './routes/minors';
import { sessions } from './routes/sessions';

const failure = (code: ApiError['error']['code'], message: string): ApiError => ({ error: { code, message } });

export function createApp(services: (env: Env) => Services) {
  const app = new Hono<AppEnv>();

  app.use(cors({
    origin: (origin, c) => ((c.env as Env).ALLOWED_ORIGINS.split(',').includes(origin) ? origin : null),
    allowHeaders: ['authorization', 'content-type', 'x-swimmer'],
    allowMethods: ['GET', 'PUT', 'POST', 'PATCH', 'DELETE'],
    maxAge: 86_400,
  }));
  app.get('/health', (c) => c.json({ ok: true }));
  app.use('/v1/*', bodyLimit({
    maxSize: 900_000,
    onError: (c) => c.json(failure('invalid', 'That upload is too large.'), 413),
  }));
  app.use('*', async (c, next) => { c.set('services', services(c.env)); await next(); });
  // A watch has no account until it is paired, so this one route is open.
  app.route('/pair', pairing);
  app.use('/v1/*', authenticate);

  app.route('/v1/me', me);
  app.route('/v1/sessions', sessions);
  app.route('/v1/goals', goals);
  app.route('/v1/links', links);
  app.route('/v1/minors', minors);
  app.route('/v1/devices', devices);

  app.notFound((c) => c.json(failure('not_found', 'Not found.'), 404));
  app.onError((e, c) => {
    if (e instanceof ApiFailure) return c.json(failure(e.code, e.message), e.status);
    console.error(e);
    return c.json(failure('internal', 'Something went wrong. Your swim is still saved on your device.'), 500);
  });
  return app;
}
