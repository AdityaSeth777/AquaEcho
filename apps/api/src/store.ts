export type Doc = Record<string, unknown>;

export interface Tx {
  /** All reads must happen before the first write. */
  getAll(paths: string[]): Promise<(Doc | null)[]>;
  set(path: string, data: Doc): void;
  delete(path: string): void;
}

export interface Store {
  get(path: string): Promise<Doc | null>;
  /** Ordered by document id. `after` is the last id of the previous page. */
  list(collection: string, limit: number, after?: string): Promise<{ id: string; data: Doc }[]>;
  where(collection: string, field: string, value: string, limit: number): Promise<{ id: string; data: Doc }[]>;
  deleteMany(paths: string[]): Promise<void>;
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
