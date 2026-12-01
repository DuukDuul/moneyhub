export const DB_NAME = 'moneyhub';
export const DB_VERSION = 1;
export const STORE_CONTRIBUTIONS = 'contributions';
export const STORE_BALANCES = 'balances';
export const STORE_SETTINGS = 'settings';
export const SETTINGS_KEY = 'settings';

export function openDb(factory: IDBFactory = indexedDB, name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(name, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CONTRIBUTIONS)) db.createObjectStore(STORE_CONTRIBUTIONS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_BALANCES)) db.createObjectStore(STORE_BALANCES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('Could not open the database'));
    req.onblocked = () => reject(new Error('Database upgrade is blocked by another tab'));
  });
}

export function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('Database request failed'));
  });
}

/**
 * Run fn inside one transaction. Resolves only after the transaction has completed
 * (durably committed); rejects if fn throws (the transaction is aborted) or the
 * transaction fails/aborts for any reason.
 */
export function runTx<T>(
  db: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(stores, mode);
    } catch (e) {
      reject(e);
      return;
    }
    let result: T;
    let failure: unknown;
    let failed = false;
    tx.oncomplete = () => {
      if (!failed) resolve(result);
    };
    tx.onabort = () => reject(failed ? failure : (tx.error ?? new Error('Transaction aborted')));
    tx.onerror = () => {
      // an abort event follows; reject there
    };
    let p: Promise<T>;
    try {
      p = fn(tx);
    } catch (e) {
      p = Promise.reject(e);
    }
    p.then(
      (r) => {
        result = r;
      },
      (e) => {
        failed = true;
        failure = e;
        try {
          tx.abort();
        } catch {
          // already finished/aborted
          reject(e);
        }
      },
    );
  });
}

export function newId(): string {
  return crypto.randomUUID();
}
