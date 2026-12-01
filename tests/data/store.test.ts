import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { BackupError, DEFAULT_SETTINGS, ValidationError, parseBackup, serializeBackup } from '../../src/core/index.ts';
import { applyRestore, createBackup } from '../../src/data/backup.ts';
import { openDb } from '../../src/data/db.ts';
import {
  addBalance, addContribution, confirmContribution, deleteBalance, deleteContribution, getSettings,
  listBalances, listContributions, loadLedger, saveSettings, setLastBackup, updateBalance, updateContribution,
} from '../../src/data/store.ts';

const TODAY = '2027-06-15';
const NOW = '2027-06-15T10:00:00.000Z';

let db: IDBDatabase;
beforeEach(async () => {
  db = await openDb(new IDBFactory());
});

/** Wrap a db so that the Nth call of a store method throws inside the transaction. */
function failing(real: IDBDatabase, method: 'put' | 'add', nth: number): IDBDatabase {
  let count = 0;
  const wrapTx = (tx: IDBTransaction) =>
    new Proxy(tx, {
      get(t, p) {
        if (p === 'objectStore') {
          return (name: string) => {
            const store = t.objectStore(name);
            return new Proxy(store, {
              get(s, q) {
                if (q === method) {
                  return (v: unknown) => {
                    if (++count === nth) throw new Error('boom');
                    return (s as any)[method](v);
                  };
                }
                const val = Reflect.get(s, q);
                return typeof val === 'function' ? val.bind(s) : val;
              },
            });
          };
        }
        const val = Reflect.get(t, p);
        return typeof val === 'function' ? val.bind(t) : val;
      },
      set(t, p, v) {
        (t as any)[p] = v;
        return true;
      },
    });
  return { transaction: (n: string[], m: IDBTransactionMode) => wrapTx(real.transaction(n, m)) } as unknown as IDBDatabase;
}

describe('contributions', () => {
  it('adds, lists sorted, updates and deletes', async () => {
    const a = await addContribution(db, { date: '2027-02-01', amount: 200, status: 'invested' }, TODAY);
    await addContribution(db, { date: '2027-01-01', amount: 100, status: 'invested' }, TODAY);
    expect((await listContributions(db)).map((c) => c.date)).toEqual(['2027-01-01', '2027-02-01']);
    await updateContribution(db, { ...a, amount: 250 }, TODAY);
    expect((await listContributions(db)).find((c) => c.id === a.id)?.amount).toBe(250);
    await deleteContribution(db, a.id);
    expect(await listContributions(db)).toHaveLength(1);
  });
  it('validates on write and rejects', async () => {
    await expect(addContribution(db, { date: '2027-06-16', amount: 1, status: 'invested' }, TODAY)).rejects.toBeInstanceOf(ValidationError);
    await expect(addContribution(db, { date: '2027-02-30', amount: 1, status: 'planned' }, TODAY)).rejects.toBeInstanceOf(ValidationError);
    await expect(addContribution(db, { date: '2027-06-01', amount: 0, status: 'invested' }, TODAY)).rejects.toBeInstanceOf(ValidationError);
    await expect(addContribution(db, { date: '2027-06-01', amount: 1.5, status: 'invested' }, TODAY)).rejects.toBeInstanceOf(ValidationError);
    expect(await listContributions(db)).toEqual([]);
  });
  it('rejects update/delete of a missing item and a bad update', async () => {
    const ghost = { id: 'nope', date: '2027-01-01', amount: 1, status: 'invested' as const };
    await expect(updateContribution(db, ghost, TODAY)).rejects.toThrow(/not found/);
    await expect(deleteContribution(db, 'nope')).rejects.toThrow(/not found/);
    const a = await addContribution(db, { date: '2027-01-01', amount: 5, status: 'invested' }, TODAY);
    await expect(updateContribution(db, { ...a, date: '2030-01-01' }, TODAY)).rejects.toBeInstanceOf(ValidationError);
    expect((await listContributions(db))[0]!.date).toBe('2027-01-01');
  });
  it('a write failure rejects and leaves nothing behind', async () => {
    await expect(addContribution(failing(db, 'add', 1), { date: '2027-01-01', amount: 5, status: 'planned' }, TODAY)).rejects.toThrow('boom');
    expect(await listContributions(db)).toEqual([]);
  });
  it('confirms a plan only with explicit amount and date', async () => {
    const p = await addContribution(db, { date: '2027-09-01', amount: 500, status: 'planned' }, TODAY);
    await expect(confirmContribution(db, p.id, 480, '2027-06-16', TODAY)).rejects.toBeInstanceOf(ValidationError);
    expect((await listContributions(db))[0]!.status).toBe('planned');
    const done = await confirmContribution(db, p.id, 480, '2027-06-10', TODAY);
    expect(done).toEqual({ id: p.id, date: '2027-06-10', amount: 480, status: 'invested' });
    expect(await listContributions(db)).toEqual([done]);
    await expect(confirmContribution(db, p.id, 1, '2027-06-10', TODAY)).rejects.toThrow();
  });
});

describe('balances', () => {
  it('assigns increasing entry order; same-date ties keep the last entered', async () => {
    const x = await addBalance(db, { date: '2027-06-01', amount: 100 }, TODAY);
    const y = await addBalance(db, { date: '2027-06-01', amount: 200 }, TODAY);
    expect(y.seq).toBe(x.seq + 1);
    const list = await listBalances(db);
    expect(list.map((b) => b.id)).toEqual([x.id, y.id]);
  });
  it('rejects future, negative and fractional balances; allows zero', async () => {
    await expect(addBalance(db, { date: '2027-06-16', amount: 1 }, TODAY)).rejects.toBeInstanceOf(ValidationError);
    await expect(addBalance(db, { date: '2027-06-01', amount: -1 }, TODAY)).rejects.toBeInstanceOf(ValidationError);
    await expect(addBalance(db, { date: '2027-06-01', amount: 0.5 }, TODAY)).rejects.toBeInstanceOf(ValidationError);
    await addBalance(db, { date: '2027-06-01', amount: 0 }, TODAY);
    expect(await listBalances(db)).toHaveLength(1);
  });
  it('update keeps the entry order; delete works', async () => {
    const x = await addBalance(db, { date: '2027-06-01', amount: 100 }, TODAY);
    const u = await updateBalance(db, { ...x, amount: 300, seq: 99 }, TODAY);
    expect(u.seq).toBe(x.seq);
    expect((await listBalances(db))[0]!.amount).toBe(300);
    await deleteBalance(db, x.id);
    expect(await listBalances(db)).toEqual([]);
    await expect(deleteBalance(db, x.id)).rejects.toThrow(/not found/);
  });
});

describe('settings', () => {
  it('defaults, then save validates and preserves lastBackup', async () => {
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
    await setLastBackup(db, NOW);
    const { lastBackup: _l, ...input } = DEFAULT_SETTINGS;
    const saved = await saveSettings(db, { ...input, targetBps: 1200, cpDay: 15 });
    expect(saved).toMatchObject({ targetBps: 1200, cpDay: 15, lastBackup: NOW });
    expect(await getSettings(db)).toEqual(saved);
  });
  it('rejects 29 February and bad values without changing stored settings', async () => {
    const { lastBackup: _l, ...input } = DEFAULT_SETTINGS;
    await expect(saveSettings(db, { ...input, cpMonth: 2, cpDay: 29 })).rejects.toBeInstanceOf(ValidationError);
    await expect(saveSettings(db, { ...input, targetBps: 1.5 })).rejects.toBeInstanceOf(ValidationError);
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
  });
});

async function seed() {
  await addContribution(db, { date: '2027-01-01', amount: 1000, status: 'invested' }, TODAY);
  await addContribution(db, { date: '2027-12-01', amount: 2000, status: 'planned' }, TODAY);
  await addBalance(db, { date: '2027-02-01', amount: 4000 }, TODAY);
  await addBalance(db, { date: '2027-02-01', amount: 4100 }, TODAY);
  const { lastBackup: _l, ...input } = DEFAULT_SETTINGS;
  await saveSettings(db, { ...input, cpDay: 9 });
}

describe('backup and restore', () => {
  it('backup contains its own creation time; device lastBackup changes only via setLastBackup', async () => {
    await seed();
    const backup = await createBackup(db, NOW);
    expect(backup.settings.lastBackup).toBe(NOW);
    expect((await getSettings(db)).lastBackup).toBeNull();
    await setLastBackup(db, NOW);
    expect((await getSettings(db)).lastBackup).toBe(NOW);
    await expect(setLastBackup(db, 'bad')).rejects.toThrow();
  });

  it('backup -> restore -> backup is identical (including same-date balance order)', async () => {
    await seed();
    const first = serializeBackup(await createBackup(db, NOW));
    const db2 = await openDb(new IDBFactory());
    const preview = parseBackup(first);
    expect(preview.counts).toEqual({ contributions: 2, balances: 2 });
    await applyRestore(db2, preview.backup);
    expect(serializeBackup(await createBackup(db2, NOW))).toBe(first);
    const latest = (await listBalances(db2)).at(-1)!;
    expect(latest.amount).toBe(4100);
  });

  it('restore replaces everything', async () => {
    await seed();
    const snap = parseBackup(serializeBackup(await createBackup(db, NOW))).backup;
    await addContribution(db, { date: '2027-03-01', amount: 7, status: 'invested' }, TODAY);
    await addBalance(db, { date: '2027-03-01', amount: 7 }, TODAY);
    await applyRestore(db, snap);
    const l = await loadLedger(db);
    expect(l.contributions).toHaveLength(2);
    expect(l.balances).toHaveLength(2);
    expect(l.settings.cpDay).toBe(9);
    expect(l.settings.lastBackup).toBe(NOW);
  });

  it('a valid backup restores even when it has dates after the device date', async () => {
    await seed();
    const text = serializeBackup(await createBackup(db, NOW));
    const o = JSON.parse(text);
    o.contributions.push({ id: 'far', date: '2099-01-01', amount: 5, status: 'invested' });
    o.balances.push({ id: 'farb', date: '2099-01-01', amount: 5, seq: 50 });
    const db2 = await openDb(new IDBFactory());
    await applyRestore(db2, parseBackup(JSON.stringify(o)).backup);
    expect(await listContributions(db2)).toHaveLength(3);
  });

  it('is atomic: a failure midway keeps all old data', async () => {
    await seed();
    const before = serializeBackup(await createBackup(db, NOW));
    const o = JSON.parse(before);
    o.contributions = [
      { id: 'n1', date: '2027-01-01', amount: 1, status: 'invested' },
      { id: 'n2', date: '2027-01-02', amount: 2, status: 'invested' },
      { id: 'n3', date: '2027-01-03', amount: 3, status: 'invested' },
    ];
    o.balances = [];
    const incoming = parseBackup(JSON.stringify(o)).backup;
    await expect(applyRestore(failing(db, 'put', 2), incoming)).rejects.toThrow('boom');
    expect(serializeBackup(await createBackup(db, NOW))).toBe(before);
  });

  it('invalid backups never reach the database', async () => {
    await seed();
    const before = serializeBackup(await createBackup(db, NOW));
    const bad = { ...parseBackup(before).backup, version: 2 };
    await expect(applyRestore(db, bad)).rejects.toBeInstanceOf(BackupError);
    expect(serializeBackup(await createBackup(db, NOW))).toBe(before);
  });
});
