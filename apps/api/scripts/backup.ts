// pnpm --filter @aquaecho/api backup save FILE | check FILE | restore FILE
import { readFile, writeFile } from 'node:fs/promises';
import { createBackup, openBackup, restoreBackup } from '../src/backup';
import type { Env } from '../src/env';
import { googleServices } from '../src/google';

const [command, path] = process.argv.slice(2);
const key = process.env.BACKUP_KEY;
if (!path || !key || !['save', 'check', 'restore'].includes(command ?? '')) {
  console.error('Usage: backup save|check|restore FILE\nNeeds BACKUP_KEY, and FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY unless checking.');
  process.exit(1);
}
const store = () => googleServices(process.env as unknown as Env).store;
const load = async () => new Uint8Array(await readFile(path));

if (command === 'save') {
  const { file, count } = await createBackup(store(), key);
  await writeFile(path, file, { flag: 'wx', mode: 0o600 }); // Never overwrites an earlier backup.
  console.log(`Saved ${count} documents to ${path}`);
} else if (command === 'check') {
  console.log(`Readable. Holds ${(await openBackup(await load(), key)).length} documents.`);
} else {
  console.log(`Restored ${await restoreBackup(store(), await load(), key)} documents`);
}
