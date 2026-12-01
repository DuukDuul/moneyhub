import type { Balance, Contribution, ContributionStatus, Ledger, Settings } from '../core/index.ts';
import {
  DEFAULT_SETTINGS, assertNoIssues, balanceIssues, confirmPlan, contributionIssues,
  isIsoTimestamp, settingsIssues,
} from '../core/index.ts';
import type { SettingsInput } from '../core/index.ts';
import {
  SETTINGS_KEY, STORE_BALANCES, STORE_CONTRIBUTIONS, STORE_SETTINGS, newId, req, runTx,
} from './db.ts';

export interface NewContribution {
  date: string;
  amount: number;
  status: ContributionStatus;
}

export interface NewBalance {
  date: string;
  amount: number;
}

function byDateThenId(a: Contribution, b: Contribution): number {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function pickContribution(c: Contribution): Contribution {
  return { id: c.id, date: c.date, amount: c.amount, status: c.status };
}
function pickBalance(b: Balance): Balance {
  return { id: b.id, date: b.date, amount: b.amount, seq: b.seq };
}

async function readSettings(tx: IDBTransaction): Promise<Settings> {
  const rec = (await req(tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY))) as
    (Settings & { key: string }) | undefined;
  if (!rec) return { ...DEFAULT_SETTINGS };
  const s: Settings = {
    cpDay: rec.cpDay, cpMonth: rec.cpMonth, cpBaseYear: rec.cpBaseYear,
    targetBps: rec.targetBps, lastBackup: rec.lastBackup,
  };
  assertNoIssues(settingsIssues(s));
  return s;
}

// ---- contributions ----

export function listContributions(db: IDBDatabase): Promise<Contribution[]> {
  return runTx(db, [STORE_CONTRIBUTIONS], 'readonly', async (tx) => {
    const all = (await req(tx.objectStore(STORE_CONTRIBUTIONS).getAll())) as Contribution[];
    return all.map(pickContribution).sort(byDateThenId);
  });
}

export function addContribution(db: IDBDatabase, input: NewContribution, today: string): Promise<Contribution> {
  const c: Contribution = { id: newId(), date: input.date, amount: input.amount, status: input.status };
  return runTx(db, [STORE_CONTRIBUTIONS], 'readwrite', async (tx) => {
    assertNoIssues(contributionIssues(c, { today }));
    await req(tx.objectStore(STORE_CONTRIBUTIONS).add(c));
    return c;
  });
}

export function updateContribution(db: IDBDatabase, c: Contribution, today: string): Promise<Contribution> {
  const next = pickContribution(c);
  return runTx(db, [STORE_CONTRIBUTIONS], 'readwrite', async (tx) => {
    assertNoIssues(contributionIssues(next, { today }));
    const store = tx.objectStore(STORE_CONTRIBUTIONS);
    if ((await req(store.getKey(next.id))) === undefined) throw new Error('Contribution not found');
    await req(store.put(next));
    return next;
  });
}

export function deleteContribution(db: IDBDatabase, id: string): Promise<void> {
  return runTx(db, [STORE_CONTRIBUTIONS], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE_CONTRIBUTIONS);
    if ((await req(store.getKey(id))) === undefined) throw new Error('Contribution not found');
    await req(store.delete(id));
  });
}

/** Confirm a plan (explicit final amount and date) in one transaction. */
export function confirmContribution(
  db: IDBDatabase, id: string, finalAmount: number, finalDate: string, today: string,
): Promise<Contribution> {
  return runTx(db, [STORE_CONTRIBUTIONS], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE_CONTRIBUTIONS);
    const plan = (await req(store.get(id))) as Contribution | undefined;
    if (!plan) throw new Error('Contribution not found');
    const next = confirmPlan(pickContribution(plan), finalAmount, finalDate, today);
    await req(store.put(next));
    return next;
  });
}

// ---- balances ----

export function listBalances(db: IDBDatabase): Promise<Balance[]> {
  return runTx(db, [STORE_BALANCES], 'readonly', async (tx) => {
    const all = (await req(tx.objectStore(STORE_BALANCES).getAll())) as Balance[];
    return all.map(pickBalance).sort((a, b) => a.seq - b.seq);
  });
}

/** Adds a balance; entry order (seq) is assigned inside the same transaction. */
export function addBalance(db: IDBDatabase, input: NewBalance, today: string): Promise<Balance> {
  return runTx(db, [STORE_BALANCES], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE_BALANCES);
    const all = (await req(store.getAll())) as Balance[];
    const seq = all.reduce((m, b) => Math.max(m, b.seq), 0) + 1;
    const b: Balance = { id: newId(), date: input.date, amount: input.amount, seq };
    assertNoIssues(balanceIssues(b, { today }));
    await req(store.add(b));
    return b;
  });
}

/** Edits a balance keeping its entry order. */
export function updateBalance(db: IDBDatabase, b: Balance, today: string): Promise<Balance> {
  return runTx(db, [STORE_BALANCES], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE_BALANCES);
    const old = (await req(store.get(b.id))) as Balance | undefined;
    if (!old) throw new Error('Balance not found');
    const next: Balance = { id: old.id, date: b.date, amount: b.amount, seq: old.seq };
    assertNoIssues(balanceIssues(next, { today }));
    await req(store.put(next));
    return next;
  });
}

export function deleteBalance(db: IDBDatabase, id: string): Promise<void> {
  return runTx(db, [STORE_BALANCES], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE_BALANCES);
    if ((await req(store.getKey(id))) === undefined) throw new Error('Balance not found');
    await req(store.delete(id));
  });
}

// ---- settings ----

export function getSettings(db: IDBDatabase): Promise<Settings> {
  return runTx(db, [STORE_SETTINGS], 'readonly', readSettings);
}

/** Saves everything except lastBackup, which is kept as stored. */
export function saveSettings(db: IDBDatabase, input: SettingsInput): Promise<Settings> {
  return runTx(db, [STORE_SETTINGS], 'readwrite', async (tx) => {
    const current = await readSettings(tx);
    const next: Settings = {
      cpDay: input.cpDay, cpMonth: input.cpMonth, cpBaseYear: input.cpBaseYear,
      targetBps: input.targetBps, lastBackup: current.lastBackup,
    };
    assertNoIssues(settingsIssues(next));
    await req(tx.objectStore(STORE_SETTINGS).put({ key: SETTINGS_KEY, ...next }));
    return next;
  });
}

/** Call only after the backup file was saved successfully. */
export function setLastBackup(db: IDBDatabase, at: string): Promise<Settings> {
  return runTx(db, [STORE_SETTINGS], 'readwrite', async (tx) => {
    if (!isIsoTimestamp(at)) throw new Error('lastBackup must be an ISO UTC timestamp');
    const current = await readSettings(tx);
    const next: Settings = { ...current, lastBackup: at };
    await req(tx.objectStore(STORE_SETTINGS).put({ key: SETTINGS_KEY, ...next }));
    return next;
  });
}

// ---- whole ledger ----

export function loadLedger(db: IDBDatabase): Promise<Ledger> {
  return runTx(db, [STORE_CONTRIBUTIONS, STORE_BALANCES, STORE_SETTINGS], 'readonly', async (tx) => {
    const cs = (await req(tx.objectStore(STORE_CONTRIBUTIONS).getAll())) as Contribution[];
    const bs = (await req(tx.objectStore(STORE_BALANCES).getAll())) as Balance[];
    const settings = await readSettings(tx);
    return {
      contributions: cs.map(pickContribution).sort(byDateThenId),
      balances: bs.map(pickBalance).sort((a, b) => a.seq - b.seq),
      settings,
    };
  });
}
