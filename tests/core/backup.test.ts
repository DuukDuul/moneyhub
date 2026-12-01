import { describe, expect, it } from 'vitest';
import type { Ledger } from '../../src/core/index.ts';
import {
  BackupError, DEFAULT_SETTINGS, buildBackup, parseBackup, serializeBackup,
} from '../../src/core/index.ts';

const NOW = '2027-03-01T08:00:00.000Z';
const ledger: Ledger = {
  contributions: [
    { id: 'c2', date: '2027-02-01', amount: 2000, status: 'invested' },
    { id: 'c1', date: '2026-02-01', amount: 1000, status: 'invested' },
    { id: 'c3', date: '2099-01-01', amount: 3000, status: 'planned' },
  ],
  balances: [
    { id: 'b2', date: '2027-02-01', amount: 5000, seq: 2 },
    { id: 'b1', date: '2027-02-01', amount: 4000, seq: 1 },
  ],
  settings: { ...DEFAULT_SETTINGS, lastBackup: '2020-01-01T00:00:00.000Z' },
};

const valid = () => JSON.parse(serializeBackup(buildBackup(ledger, NOW)));
const text = (o: unknown) => JSON.stringify(o);
const reject = (o: unknown, re: RegExp) => {
  expect(() => parseBackup(text(o))).toThrow(BackupError);
  expect(() => parseBackup(text(o))).toThrow(re);
};

describe('backup format', () => {
  it('contains lastBackup equal to its own creation time and is sorted', () => {
    const b = buildBackup(ledger, NOW);
    expect(b.settings.lastBackup).toBe(NOW);
    expect(b.contributions.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    expect(b.balances.map((x) => x.seq)).toEqual([1, 2]);
    expect(ledger.settings.lastBackup).toBe('2020-01-01T00:00:00.000Z'); // input untouched
  });
  it('serialize -> parse -> serialize is identical', () => {
    const s1 = serializeBackup(buildBackup(ledger, NOW));
    const { backup, counts } = parseBackup(s1);
    expect(counts).toEqual({ contributions: 3, balances: 2 });
    expect(serializeBackup(backup)).toBe(s1);
  });
  it('keeps same-date balance entry order', () => {
    const { backup } = parseBackup(serializeBackup(buildBackup(ledger, NOW)));
    expect(backup.balances.map((x) => x.id)).toEqual(['b1', 'b2']);
  });
  it('rejects a bad creation time', () => {
    expect(() => buildBackup(ledger, 'now')).toThrow(BackupError);
  });
});

describe('backup validation', () => {
  it('accepts future-dated invested and balances (clock set back must not block restore)', () => {
    const o = valid();
    o.contributions.push({ id: 'f', date: '2099-12-31', amount: 1, status: 'invested' });
    o.balances.push({ id: 'fb', date: '2099-12-31', amount: 1, seq: 9 });
    expect(parseBackup(text(o)).counts).toEqual({ contributions: 4, balances: 3 });
  });
  it('rejects non-JSON and wrong shapes', () => {
    expect(() => parseBackup('{oops')).toThrow(/not valid JSON/);
    reject([], /Not a MoneyHub backup/);
    reject({ ...valid(), format: 'other' }, /Not a MoneyHub backup/);
    reject({ ...valid(), contributions: {} }, /contributions must be a list/);
    reject({ ...valid(), balances: null }, /balances must be a list/);
  });
  it('rejects unknown or newer versions with a clear error', () => {
    reject({ ...valid(), version: 2 }, /newer version/);
    reject({ ...valid(), version: 0 }, /version/);
    reject({ ...valid(), version: '1' }, /version/);
    const { version: _v, ...noVersion } = valid();
    reject(noVersion, /version/);
  });
  it('rejects duplicate ids and duplicate balance order', () => {
    const o = valid();
    o.contributions[1].id = o.contributions[0].id;
    reject(o, /duplicate contribution ids/);
    const p = valid();
    p.balances[1].id = p.balances[0].id;
    reject(p, /duplicate balance ids/);
    const q = valid();
    q.balances[1].seq = q.balances[0].seq;
    reject(q, /entry order/);
  });
  it('rejects rule violations and bad types', () => {
    const cases: Array<(o: ReturnType<typeof valid>) => void> = [
      (o) => { o.contributions[0].amount = 0; },
      (o) => { o.contributions[0].amount = 1.5; },
      (o) => { o.contributions[0].amount = 2 ** 60; },
      (o) => { o.contributions[0].date = '2027-02-30'; },
      (o) => { o.contributions[0].status = 'done'; },
      (o) => { o.balances[0].amount = -1; },
      (o) => { o.balances[0].seq = 0; },
      (o) => { o.settings.cpMonth = 2; o.settings.cpDay = 29; },
      (o) => { o.settings.targetBps = 12.5; },
      (o) => { o.settings.cpBaseYear = 2030; },
      (o) => { o.settings.lastBackup = 'x'; },
      (o) => { o.settings = null; },
    ];
    for (const mutate of cases) {
      const o = valid();
      mutate(o);
      expect(() => parseBackup(text(o))).toThrow(BackupError);
    }
  });
});
