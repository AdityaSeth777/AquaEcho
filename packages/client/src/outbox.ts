import { ApiRequestError, type ApiClient } from '@aquaecho/api-client';
import type { SessionInput } from '@aquaecho/schema';

export type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };
export type Queued = { id: string; swim: SessionInput; /** Set when the server refused it for good. */ problem?: string };

/**
 * Swims wait here until the server has them, so none are lost offline.
 * Each user has their own queue: swims never upload to whoever signs in next.
 */
export function createOutbox(storage: Storage, api: Pick<ApiClient, 'saveSession'>, uid: string) {
  const key = `outbox:${uid}`;
  const listeners = new Set<(q: Queued[]) => void>();
  let chain: Promise<unknown> = Promise.resolve();
  let flushing: Promise<void> | null = null;

  const read = async (): Promise<Queued[]> => JSON.parse((await storage.getItem(key)) ?? '[]') as Queued[];
  /** Changes run one after another, so two at once cannot overwrite each other. */
  const update = (fn: (q: Queued[]) => Queued[]) => {
    const next = chain.then(async () => {
      const q = fn(await read());
      await storage.setItem(key, JSON.stringify(q));
      listeners.forEach((l) => l(q));
    });
    chain = next.catch(() => undefined);
    return next;
  };

  async function send() {
    for (const { id, swim, problem } of await read()) {
      if (problem) continue;
      try {
        await api.saveSession(id, swim);
      } catch (e) {
        if (!(e instanceof ApiRequestError) || e.retryable) return; // Try the rest later.
        // 410: deleted on another device, so there is nothing left to save.
        if (e.code !== 'gone') {
          await update((q) => q.map((x) => (x.id === id ? { ...x, problem: e.message } : x)));
          continue;
        }
      }
      await update((q) => q.filter((x) => x.id !== id));
    }
  }

  return {
    list: read,
    add: (id: string, swim: SessionInput) => update((q) => (q.some((x) => x.id === id) ? q : [...q, { id, swim }])),
    discard: (id: string) => update((q) => q.filter((x) => x.id !== id)),
    flush: () => (flushing ??= send().finally(() => { flushing = null; })),
    subscribe(l: (q: Queued[]) => void) {
      listeners.add(l);
      void read().then((q) => listeners.has(l) && l(q));
      return () => void listeners.delete(l);
    },
  };
}
export type Outbox = ReturnType<typeof createOutbox>;
