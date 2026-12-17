export type Collection = 'projects' | 'tasks';
export type Action = 'CREATE' | 'UPDATE' | 'DELETE';
export interface Row {
  id: number;
  name?: string | null;
  title?: string | null;
  description?: string | null;
  status?: string | null;
  project?: { id: number; name?: string | null } | null;
}
export interface Data {
  name: string | null;
  title: string | null;
  description: string | null;
  status: string | null;
  projectId: number | null;
}
export interface PendingOperation {
  operationId: string;
  collection: Collection;
  action: Action;
  entityId: number;
  body: Row;
  base: Data | null;
}
export interface OfflineState {
  account?: unknown;
  collections: Partial<Record<Collection, Row[]>>;
  queue: PendingOperation[];
  ids: Record<string, number>;
  nextId: number;
}
export const emptyState = (): OfflineState => ({ collections: {}, queue: [], ids: {}, nextId: -1 });

/** One atomic IndexedDB record per user: snapshots, ID mappings and the persistent outbox. */
export class OfflineStore {
  private database?: Promise<IDBDatabase>;

  async read(user: string): Promise<OfflineState> {
    return this.change(user, state => state);
  }

  async change<T>(user: string, change: (state: OfflineState) => T): Promise<T> {
    const database = await this.open();
    return new Promise<T>((resolve, reject) => {
      const transaction = database.transaction('users', 'readwrite');
      const store = transaction.objectStore('users');
      const request = store.get(user);
      let value: T;
      transaction.oncomplete = () => resolve(value);
      transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo guardar en IndexedDB'));
      transaction.onabort = () => reject(transaction.error ?? new Error('La operación local se canceló'));
      request.onsuccess = () => {
        try {
          const state = (request.result as OfflineState | undefined) ?? emptyState();
          value = change(state);
          store.put(state, user);
        } catch (error) {
          transaction.abort();
          // Angular HttpErrorResponse implements Error without inheriting from it.
          // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
          reject(error);
        }
      };
    });
  }

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('final-isa-offline', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('users');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB no está disponible'));
    });
    return this.database;
  }
}
