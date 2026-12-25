import type { Doc, Store } from '../src/store';

/** In-memory Store with the same rules as Firestore transactions: atomic, and no reads after writes. */
export class MemoryStore implements Store {
  docs = new Map<string, Doc>();
  private rows(collection: string) {
    const prefix = `${collection}/`;
    return [...this.docs].filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
      .map(([k, data]) => ({ id: k.slice(prefix.length), data: structuredClone(data) }))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
  }
  async get(path: string) { return structuredClone(this.docs.get(path) ?? null); }
  async list(collection: string, limit: number, after?: string) {
    return this.rows(collection).filter((r) => !after || r.id > after).slice(0, limit);
  }
  async where(collection: string, field: string, value: string, limit: number) {
    return this.rows(collection).filter((r) => r.data[field] === value).slice(0, limit);
  }
  async deleteMany(paths: string[]) { paths.forEach((p) => this.docs.delete(p)); }
  async transaction<T>(fn: Parameters<Store['transaction']>[0]): Promise<T> {
    const writes: (() => void)[] = [];
    const out = await fn({
      getAll: async (ps) => {
        if (writes.length) throw new Error('Transaction read after write');
        return ps.map((p) => structuredClone(this.docs.get(p) ?? null));
      },
      set: (p, d) => void writes.push(() => this.docs.set(p, structuredClone(d))),
      delete: (p) => void writes.push(() => this.docs.delete(p)),
    });
    writes.forEach((w) => w());
    return out as T;
  }
}
