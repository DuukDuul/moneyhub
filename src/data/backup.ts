import type { Backup } from '../core/index.ts';
import { buildBackup, validateBackup } from '../core/index.ts';
import { SETTINGS_KEY, STORE_BALANCES, STORE_CONTRIBUTIONS, STORE_SETTINGS, req, runTx } from './db.ts';
import { loadLedger } from './store.ts';

export { parseBackup, serializeBackup } from '../core/index.ts';

/**
 * Snapshot of all data as a backup object. lastBackup inside = createdAt.
 * Does NOT touch the device's lastBackup: call setLastBackup (store.ts) only
 * after the file was saved successfully.
 */
export async function createBackup(db: IDBDatabase, createdAt: string = new Date().toISOString()): Promise<Backup> {
  return buildBackup(await loadLedger(db), createdAt);
}

/**
 * Replace ALL data with the backup in ONE transaction (all-or-nothing).
 * Shape is validated again; "no future date" rules are not applied.
 */
export function applyRestore(db: IDBDatabase, backup: Backup): Promise<void> {
  let b: Backup;
  try {
    b = validateBackup(backup);
  } catch (e) {
    return Promise.reject(e);
  }
  return runTx(db, [STORE_CONTRIBUTIONS, STORE_BALANCES, STORE_SETTINGS], 'readwrite', async (tx) => {
    const cs = tx.objectStore(STORE_CONTRIBUTIONS);
    const bs = tx.objectStore(STORE_BALANCES);
    const ss = tx.objectStore(STORE_SETTINGS);
    await Promise.all([req(cs.clear()), req(bs.clear()), req(ss.clear())]);
    for (const c of b.contributions) cs.put(c);
    for (const x of b.balances) bs.put(x);
    ss.put({ key: SETTINGS_KEY, ...b.settings });
  });
}
