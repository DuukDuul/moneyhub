import { describe, expect, it } from 'vitest';
import type { Balance, Contribution, Ledger } from '../../src/core/index.ts';
import {
  DEFAULT_SETTINGS, ValidationError, checkpointDetails, confirmPlan, cpDate, currentCost, latestBalance,
  listCheckpoints, percentOf, profit, targetFor,
} from '../../src/core/index.ts';

const c = (id: string, date: string, amount: number, status: Contribution['status'] = 'invested'): Contribution =>
  ({ id, date, amount, status });
const b = (id: string, date: string, amount: number, seq: number): Balance => ({ id, date, amount, seq });
const ledger = (contributions: Contribution[], balances: Balance[] = [], settings = DEFAULT_SETTINGS): Ledger =>
  ({ contributions, balances, settings });

describe('current cost', () => {
  it('sums invested dated today or earlier only', () => {
    const list = [
      c('1', '2027-01-01', 1000), c('2', '2027-02-15', 500), c('3', '2027-03-01', 700, 'planned'),
      c('4', '2027-02-16', 300),
    ];
    expect(currentCost(list, '2027-02-15')).toBe(1500);
    expect(currentCost([], '2027-02-15')).toBe(0);
  });
  it('throws on unsafe totals and bad today', () => {
    const big = [c('1', '2027-01-01', Number.MAX_SAFE_INTEGER), c('2', '2027-01-02', 5)];
    expect(() => currentCost(big, '2027-02-15')).toThrow(RangeError);
    expect(() => currentCost([], '2027-02-30')).toThrow(RangeError);
  });
});

describe('latest balance and profit', () => {
  it('latest by date, same-date tie goes to highest entry order, independent of array order', () => {
    const list = [b('x', '2027-01-07', 100, 3), b('y', '2027-01-07', 200, 7), b('z', '2026-12-01', 900, 9)];
    expect(latestBalance(list)?.id).toBe('y');
    expect(latestBalance([...list].reverse())?.id).toBe('y');
    expect(latestBalance(list, '2027-01-06')?.id).toBe('z');
    expect(latestBalance(list, '2026-11-30')).toBeNull();
    expect(latestBalance([])).toBeNull();
  });
  it('profit is null without balance or with zero cost', () => {
    expect(profit(null, 1000)).toBeNull();
    expect(profit(b('x', '2027-01-01', 500, 1), 0)).toBeNull();
  });
  it('computes profit and percent, including loss', () => {
    expect(profit(b('x', '2027-01-01', 110000, 1), 100000)).toEqual({ profit: 10000, percent: 10 });
    expect(profit(b('x', '2027-01-01', 90000, 1), 100000)).toEqual({ profit: -10000, percent: -10 });
    expect(profit(b('x', '2027-01-01', 0, 1), 100000)).toEqual({ profit: -100000, percent: -100 });
  });
  it('percent rounds half up to 2 decimals, exactly', () => {
    expect(percentOf(1, 3)).toBe(33.33);
    expect(percentOf(2, 3)).toBe(66.67);
    expect(percentOf(-1, 3)).toBe(-33.33);
    expect(percentOf(1, 32)).toBe(3.13);
    expect(percentOf(0, 7)).toBe(0);
  });
});

describe('target (exact, half up)', () => {
  it('compounds exactly', () => {
    expect(targetFor(100000, 1000, 2)).toBe(121000);
    expect(targetFor(10000, 1000, 10)).toBe(25937);
    expect(targetFor(100000000000, 1000, 10)).toBe(259374246010);
    expect(targetFor(123456, 1000, 0)).toBe(123456);
    expect(targetFor(0, 1000, 5)).toBe(0);
  });
  it('rounds half up at the tie', () => {
    expect(targetFor(5, 1000, 1)).toBe(6); // 5.5
    expect(targetFor(25, 1000, 1)).toBe(28); // 27.5
    expect(targetFor(15, 1000, 1)).toBe(17); // 16.5
    expect(targetFor(3, 1000, 1)).toBe(3); // 3.3
    expect(targetFor(1, 1000, 1)).toBe(1); // 1.1
    expect(targetFor(4, 1250, 1)).toBe(5); // 4.5
  });
  it('works for 0% and long horizons without drift', () => {
    expect(targetFor(999, 0, 40)).toBe(999);
    expect(targetFor(1, 1000, 30)).toBe(17); // 17.449...
  });
  it('rejects bad input and overflow', () => {
    expect(() => targetFor(-1, 1000, 1)).toThrow(RangeError);
    expect(() => targetFor(1, 1000, -1)).toThrow(RangeError);
    expect(() => targetFor(1, 10.5, 1)).toThrow(RangeError);
    expect(() => targetFor(Number.MAX_SAFE_INTEGER, 1000, 1)).toThrow(RangeError);
  });
});

describe('confirm plan', () => {
  const plan = c('p', '2027-09-01', 5000, 'planned');
  it('returns an invested contribution with the explicit amount and date', () => {
    expect(confirmPlan(plan, 4800, '2027-02-10', '2027-02-15')).toEqual({
      id: 'p', date: '2027-02-10', amount: 4800, status: 'invested',
    });
  });
  it('applies the same invested rules', () => {
    expect(() => confirmPlan(plan, 4800, '2027-02-16', '2027-02-15')).toThrow(ValidationError);
    expect(() => confirmPlan(plan, 0, '2027-02-10', '2027-02-15')).toThrow(ValidationError);
    expect(() => confirmPlan(plan, 1.5, '2027-02-10', '2027-02-15')).toThrow(ValidationError);
    expect(() => confirmPlan(plan, 100, '2027-02-30', '2027-02-15')).toThrow(ValidationError);
  });
  it('only plans can be confirmed', () => {
    expect(() => confirmPlan(c('i', '2027-01-01', 5), 5, '2027-01-01', '2027-02-15')).toThrow(RangeError);
  });
});

describe('check points', () => {
  const TODAY = '2027-02-15';
  const contributions = [
    c('a', '2026-03-01', 100000),
    c('b', '2027-01-07', 50000), // exactly on the CP date: included
    c('c', '2027-02-01', 20000), // after CP 2027
    c('d', '2027-03-01', 30000, 'planned'),
    c('e', '2027-01-20', 10000, 'planned'), // overdue, unconfirmed
  ];
  const balances = [
    b('x', '2026-12-01', 160000, 1),
    b('y', '2027-01-07', 170000, 2),
    b('z', '2027-01-07', 175000, 3),
    b('w', '2027-02-10', 200000, 4),
  ];
  const L = ledger(contributions, balances);

  it('cp date and years', () => {
    expect(cpDate(2027, DEFAULT_SETTINGS)).toBe('2027-01-07');
    expect(checkpointDetails(2027, L, TODAY).years).toBe(2);
    expect(checkpointDetails(2028, L, TODAY).years).toBe(3);
  });

  it('reached CP: invested only, inclusive date, balance as of CP date (ties by entry order)', () => {
    const d = checkpointDetails(2027, L, TODAY);
    expect(d).toEqual({
      year: 2027, years: 2, date: '2027-01-07', status: 'reached',
      target: 181500, cost: 150000,
      balance: { amount: 175000, date: '2027-01-07' },
      progressPercent: 96.42, shortfall: 6500, met: false,
      plannedRemaining: null, growthNeeded: null,
    });
  });

  it('reached CP met', () => {
    const L2 = ledger(contributions, [b('q', '2027-01-05', 181500, 1)]);
    const d = checkpointDetails(2027, L2, TODAY);
    expect(d.met).toBe(true);
    expect(d.shortfall).toBe(0);
    expect(d.progressPercent).toBe(100);
  });

  it('CP on today counts as reached (invested only)', () => {
    const d = checkpointDetails(2027, L, '2027-01-07');
    expect(d.status).toBe('reached');
    expect(d.cost).toBe(150000);
    const day = checkpointDetails(2027, L, '2027-01-06');
    expect(day.status).toBe('future');
  });

  it('future CP: invested + planned (overdue plans count), latest balance, remaining and growth needed', () => {
    const d = checkpointDetails(2028, L, TODAY);
    expect(d.status).toBe('future');
    expect(d.cost).toBe(210000);
    expect(d.target).toBe(279510);
    expect(d.balance).toEqual({ amount: 200000, date: '2027-02-10' });
    expect(d.progressPercent).toBe(71.55);
    expect(d.shortfall).toBe(79510);
    expect(d.plannedRemaining).toBe(40000);
    expect(d.growthNeeded).toBe(39510);
    expect(d.met).toBeNull();
  });

  it('planned after the CP date is not counted for that CP', () => {
    const L2 = ledger([c('a', '2027-01-01', 1000), c('p', '2028-06-01', 9000, 'planned')], balances);
    const d = checkpointDetails(2028, L2, TODAY);
    expect(d.cost).toBe(1000);
    expect(d.plannedRemaining).toBe(0);
    expect(checkpointDetails(2029, L2, TODAY).cost).toBe(10000);
  });

  it('a year with no plans keeps the last cumulative cost', () => {
    const d29 = checkpointDetails(2029, L, TODAY);
    const d30 = checkpointDetails(2030, L, TODAY);
    expect(d29.cost).toBe(210000);
    expect(d30.cost).toBe(210000);
    expect(d29.target).toBe(307461);
    expect(d30.target).toBe(targetFor(210000, 1000, 5));
  });

  it('growth needed is never negative', () => {
    const L2 = ledger([c('a', '2027-01-01', 1000), c('p', '2027-05-01', 100000, 'planned')], [b('x', '2027-02-01', 100000, 1)]);
    const d = checkpointDetails(2028, L2, TODAY);
    expect(d.shortfall).toBe(34431);
    expect(d.plannedRemaining).toBe(100000);
    expect(d.growthNeeded).toBe(0);
  });

  it('no balance: comparison fields are null', () => {
    const d = checkpointDetails(2028, ledger(contributions), TODAY);
    expect(d.balance).toBeNull();
    expect(d.progressPercent).toBeNull();
    expect(d.shortfall).toBeNull();
    expect(d.growthNeeded).toBeNull();
    expect(d.plannedRemaining).toBe(40000);
  });

  it('reached CP with only later balances shows no balance', () => {
    const d = checkpointDetails(2027, ledger(contributions, [b('x', '2027-01-08', 999999, 1)]), TODAY);
    expect(d.balance).toBeNull();
    expect(d.met).toBeNull();
    expect(d.shortfall).toBeNull();
  });

  it('zero cost: target 0, no percent', () => {
    const d = checkpointDetails(2028, ledger([], [b('x', '2027-01-01', 500, 1)]), TODAY);
    expect(d.cost).toBe(0);
    expect(d.target).toBe(0);
    expect(d.progressPercent).toBeNull();
    expect(d.shortfall).toBe(0);
    expect(d.growthNeeded).toBe(0);
  });

  it('changing the CP day/month keeps years from the base year', () => {
    const s = { ...DEFAULT_SETTINGS, cpDay: 15, cpMonth: 3 };
    const d = checkpointDetails(2027, ledger(contributions, balances, s), TODAY);
    expect(d.date).toBe('2027-03-15');
    expect(d.years).toBe(2);
    expect(d.status).toBe('future');
    expect(d.cost).toBe(210000); // includes planned 2027-03-01 and overdue plan
    expect(d.target).toBe(254100);
  });

  it('uses the configured rate', () => {
    const s = { ...DEFAULT_SETTINGS, targetBps: 500 };
    const d = checkpointDetails(2027, ledger([c('a', '2026-01-01', 100000)], [], s), TODAY);
    expect(d.target).toBe(110250);
  });

  describe('list', () => {
    it('next 5 future plus reached group, then show more', () => {
      const list = listCheckpoints(L, TODAY);
      expect(list.reached.map((x) => x.year)).toEqual([2027]);
      expect(list.future.map((x) => x.year)).toEqual([2028, 2029, 2030, 2031, 2032]);
      expect(list.future.every((x) => x.status === 'future')).toBe(true);
      const more = listCheckpoints(L, TODAY, 8);
      expect(more.future.map((x) => x.year)).toEqual([2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035]);
    });
    it('before the first CP nothing is reached; first future is 2027', () => {
      const list = listCheckpoints(L, '2026-12-31');
      expect(list.reached).toEqual([]);
      expect(list.future[0]!.year).toBe(2027);
    });
    it('several reached CPs in order', () => {
      const list = listCheckpoints(L, '2030-06-01');
      expect(list.reached.map((x) => x.year)).toEqual([2027, 2028, 2029, 2030]);
      expect(list.future[0]!.year).toBe(2031);
    });
    it('inclusive CP date in the list', () => {
      const list = listCheckpoints(L, '2028-01-07');
      expect(list.reached.map((x) => x.year)).toEqual([2027, 2028]);
    });
  });
});
