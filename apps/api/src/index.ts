import { purgeUser, sweepExpired } from './account';
import { createApp } from './app';
import type { Env } from './env';
import { googleServices } from './google';

const app = createApp(googleServices);

export default {
  fetch: app.fetch,
  /** Hourly: finishes large account deletions and clears expired codes. */
  async scheduled(_: unknown, env: Env) {
    const services = googleServices(env);
    const [pending] = await services.store.list('deletions', 1);
    if (pending) await purgeUser(services, pending.id);
    await sweepExpired(services);
  },
};
