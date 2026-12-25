import { SUBCOLLECTIONS } from './account';
import type { Doc, Store } from './store';

/* Encrypted backups. The free Firestore plan has no managed ones. */

/** Short-lived codes are left out on purpose. */
const TOP = ['users', 'links', 'devices', 'auditLog', 'deletions'];
const PAGE = 300;
/** Firestore's limit is 500 writes per commit. */
const BATCH = 200;
const MAGIC = 'AQUAECHO1';
const IV_BYTES = 12;

export async function* readAll(store: Store): AsyncGenerator<[path: string, data: Doc]> {
  async function* collection(path: string): AsyncGenerator<[string, Doc]> {
    for (let after: string | undefined; ; ) {
      const rows = await store.list(path, PAGE, after);
      for (const r of rows) yield [`${path}/${r.id}`, r.data];
      if (rows.length < PAGE) return;
      after = rows.at(-1)!.id;
    }
  }
  for (const top of TOP) {
    for await (const row of collection(top)) {
      yield row;
      if (top === 'users') for (const sub of SUBCOLLECTIONS) yield* collection(`${row[0]}/${sub}`);
    }
  }
}

const importKey = (key: string) => {
  const raw = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
  if (raw.length !== 32) throw new Error('BACKUP_KEY must be 32 random bytes in base64. Make one with: openssl rand -base64 32');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
};
const through = async (bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function createBackup(store: Store, key: string) {
  const cryptoKey = await importKey(key); // Fail on a bad key before reading anything.
  const docs: [string, Doc][] = [];
  for await (const row of readAll(store)) docs.push(row);
  const packed = await through(new TextEncoder().encode(JSON.stringify(docs)), new CompressionStream('gzip'));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const magic = new TextEncoder().encode(MAGIC);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: magic }, cryptoKey, packed));
  const file = new Uint8Array(magic.length + iv.length + sealed.length);
  file.set(magic); file.set(iv, magic.length); file.set(sealed, magic.length + iv.length);
  return { file, count: docs.length };
}

export async function openBackup(file: Uint8Array<ArrayBuffer>, key: string): Promise<[string, Doc][]> {
  const magic = file.slice(0, MAGIC.length);
  if (new TextDecoder().decode(magic) !== MAGIC) throw new Error('This is not an AquaEcho backup.');
  const start = MAGIC.length + IV_BYTES;
  const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.slice(MAGIC.length, start), additionalData: magic }, await importKey(key), file.slice(start))
    .catch(() => { throw new Error('Wrong key, or the file is damaged.'); });
  return JSON.parse(new TextDecoder().decode(await through(new Uint8Array(packed), new DecompressionStream('gzip')))) as [string, Doc][];
}

/** Only into an empty database, so a restore can never overwrite newer swims. */
export async function restoreBackup(store: Store, file: Uint8Array<ArrayBuffer>, key: string) {
  const docs = await openBackup(file, key);
  for (const top of TOP) {
    if ((await store.list(top, 1)).length) throw new Error(`The database already has data in "${top}". Restore into an empty project.`);
  }
  for (let i = 0; i < docs.length; i += BATCH) {
    await store.transaction(async (tx) => { for (const [path, data] of docs.slice(i, i + BATCH)) tx.set(path, data); });
  }
  return docs.length;
}
