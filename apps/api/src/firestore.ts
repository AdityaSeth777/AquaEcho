import type { Doc, Store, Tx } from './store';

/* Firestore REST client. The Admin SDK depends on gRPC, which Workers does not run. */

type Value = Record<string, unknown>;
type RestDoc = { name: string; fields?: Record<string, Value> };

export function encode(v: unknown): Value {
  if (v === null) return { nullValue: null };
  switch (typeof v) {
    case 'string': return { stringValue: v };
    case 'boolean': return { booleanValue: v };
    case 'number':
      if (!Number.isFinite(v)) throw new TypeError('Cannot store a non-finite number');
      return Number.isSafeInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    case 'object':
      return Array.isArray(v)
        ? { arrayValue: { values: v.map(encode) } }
        : { mapValue: { fields: encodeFields(v as Doc) } };
    default: throw new TypeError(`Cannot store ${typeof v}`);
  }
}
const encodeFields = (d: Doc) =>
  Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encode(v)]));

export function decode(v: Value): unknown {
  if ('nullValue' in v) return null;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('arrayValue' in v) return ((v.arrayValue as { values?: Value[] }).values ?? []).map(decode);
  if ('mapValue' in v) return decodeFields((v.mapValue as { fields?: Record<string, Value> }).fields);
  return Object.values(v)[0];
}
const decodeFields = (f: Record<string, Value> = {}): Doc =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, decode(v)]));

const lastSegment = (name: string) => name.slice(name.lastIndexOf('/') + 1);
const MAX_ATTEMPTS = 4;

export class FirestoreError extends Error {
  constructor(readonly status: number, detail: string) { super(`Firestore ${status}: ${detail}`); }
}

export class FirestoreStore implements Store {
  private readonly root: string;
  private readonly url: string;

  constructor(projectId: string, private readonly token: () => Promise<string>, emulatorHost?: string) {
    this.root = `projects/${projectId}/databases/(default)/documents`;
    this.url = `${emulatorHost ? `http://${emulatorHost}` : 'https://firestore.googleapis.com'}/v1/${this.root}`;
  }

  private name = (path: string) => `${this.root}/${path}`;

  private async call<T>(suffix: string, body: unknown): Promise<T> {
    const res = await fetch(this.url + suffix, {
      method: 'POST',
      headers: { authorization: `Bearer ${await this.token()}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new FirestoreError(res.status, (await res.text()).slice(0, 300));
    return (await res.json()) as T;
  }

  private async batchGet(paths: string[], transaction?: string): Promise<(Doc | null)[]> {
    const rows = await this.call<{ found?: RestDoc; missing?: string }[]>(':batchGet', {
      documents: paths.map(this.name), transaction,
    });
    const found = new Map(rows.flatMap((r) => (r.found ? [[r.found.name, decodeFields(r.found.fields)] as const] : [])));
    return paths.map((p) => found.get(this.name(p)) ?? null);
  }

  async get(path: string) { return (await this.batchGet([path]))[0] ?? null; }

  private async query(collection: string, q: Record<string, unknown>) {
    const cut = collection.lastIndexOf('/');
    const parent = cut < 0 ? '' : `/${collection.slice(0, cut)}`;
    const rows = await this.call<{ document?: RestDoc }[]>(`${parent}:runQuery`, {
      structuredQuery: { from: [{ collectionId: collection.slice(cut + 1) }], ...q },
    });
    return rows.flatMap((r) => (r.document ? [{ id: lastSegment(r.document.name), data: decodeFields(r.document.fields) }] : []));
  }

  list(collection: string, limit: number, after?: string) {
    return this.query(collection, {
      orderBy: [{ field: { fieldPath: '__name__' } }], limit,
      ...(after ? { startAt: { values: [{ referenceValue: this.name(`${collection}/${after}`) }], before: false } } : {}),
    });
  }

  where(collection: string, field: string, value: string, limit: number) {
    return this.query(collection, {
      where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: encode(value) } }, limit,
    });
  }

  async deleteMany(paths: string[]) {
    if (paths.length) await this.call(':commit', { writes: paths.map((p) => ({ delete: this.name(p) })) });
  }

  async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        const { transaction } = await this.call<{ transaction: string }>(':beginTransaction', { options: { readWrite: {} } });
        const writes: unknown[] = [];
        const result = await fn({
          getAll: (paths) => {
            if (writes.length) throw new Error('Transaction read after write');
            return this.batchGet(paths, transaction);
          },
          set: (path, data) => void writes.push({ update: { name: this.name(path), fields: encodeFields(data) } }),
          delete: (path) => void writes.push({ delete: this.name(path) }),
        });
        await this.call(':commit', { writes, transaction });
        return result;
      } catch (e) {
        // 409 ABORTED means another write got there first; the whole function is safe to rerun.
        if (!(e instanceof FirestoreError && e.status === 409) || attempt >= MAX_ATTEMPTS) throw e;
        await new Promise((r) => setTimeout(r, 50 * 2 ** attempt * Math.random()));
      }
    }
  }
}
