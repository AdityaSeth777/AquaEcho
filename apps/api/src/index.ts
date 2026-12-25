import { purgeUser } from './account';
import { createApp } from './app';
import type { Env } from './env';
import { googleServices } from './google';

const app = createApp(googleServices);

export default {
  fetch: app.fetch,
  /** Finishes account deletions that were too large for one request. */
  async scheduled(_: unknown, env: Env) {
    const services = googleServices(env);
    const [pending] = await services.store.list('deletions', 1);
    if (pending) await purgeUser(services, pending.id);
  },
};
