import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS, ValidationError, assertNoIssues, balanceIssues, contributionIssues, formatDate,
  isValidDate, parseDate, settingsIssues,
} from '../../src/core/index.ts';

const TODAY = '2027-06-15';
const good = { id: 'a', date: '2027-01-10', amount: 100, status: 'invested' };

describe('dates', () => {
  it('accepts real calendar dates only', () => {
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2000-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2100-02-29')).toBe(false);
    expect(isValidDate('2026-04-31')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('2026-00-10')).toBe(false);
    expect(isValidDate('2026-01-00')).toBe(false);
    expect(isValidDate('2026-1-1')).toBe(false);
    expect(isValidDate('2026-01-01T00:00:00Z')).toBe(false);
    expect(isValidDate('0207-02-07')).toBe(false);
    expect(isValidDate(20260101)).toBe(false);
    expect(isValidDate(null)).toBe(false);
  });
  it('round-trips without any timezone shift', () => {
    for (const s of ['2027-01-01', '2026-12-31', '2028-02-29', '2027-03-28']) {
      const { y, m, d } = parseDate(s);
      expect(formatDate(y, m, d)).toBe(s);
    }
    expect(() => parseDate('2026-02-30')).toThrow();
  });
});

describe('contribution rules', () => {
  it('accepts a valid contribution', () => {
    expect(contributionIssues(good, { today: TODAY })).toEqual([]);
  });
  it('rejects bad amounts', () => {
    for (const amount of [0, -5, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '100']) {
      expect(contributionIssues({ ...good, amount }, { today: TODAY }).length).toBeGreaterThan(0);
    }
    expect(contributionIssues({ ...good, amount: Number.MAX_SAFE_INTEGER }, { today: TODAY })).toEqual([]);
  });
  it('rejects bad dates, status and id', () => {
    expect(contributionIssues({ ...good, date: '2027-02-30' }, { today: TODAY }).length).toBe(1);
    expect(contributionIssues({ ...good, status: 'done' }, { today: TODAY }).length).toBe(1);
    expect(contributionIssues({ ...good, id: '' }, { today: TODAY }).length).toBe(1);
    expect(contributionIssues(null, { today: TODAY }).length).toBe(1);
  });
  it('no future invested, but future planned is fine; today is allowed', () => {
    expect(contributionIssues({ ...good, date: '2027-06-16' }, { today: TODAY }).length).toBe(1);
    expect(contributionIssues({ ...good, date: TODAY }, { today: TODAY })).toEqual([]);
    expect(contributionIssues({ ...good, date: '2027-06-16', status: 'planned' }, { today: TODAY })).toEqual([]);
  });
  it('skips the future rule when today is not given (restore)', () => {
    expect(contributionIssues({ ...good, date: '2099-01-01' })).toEqual([]);
  });
  it('assertNoIssues throws ValidationError', () => {
    expect(() => assertNoIssues(['x'])).toThrow(ValidationError);
  });
});

describe('balance rules', () => {
  const b = { id: 'b', date: '2027-01-10', amount: 0, seq: 1 };
  it('allows zero, rejects negative, fractional, future, bad seq', () => {
    expect(balanceIssues(b, { today: TODAY })).toEqual([]);
    expect(balanceIssues({ ...b, amount: -1 }, { today: TODAY }).length).toBe(1);
    expect(balanceIssues({ ...b, amount: 1.2 }, { today: TODAY }).length).toBe(1);
    expect(balanceIssues({ ...b, amount: 2 ** 60 }, { today: TODAY }).length).toBe(1);
    expect(balanceIssues({ ...b, date: '2027-06-16' }, { today: TODAY }).length).toBe(1);
    expect(balanceIssues({ ...b, date: '2027-06-16' })).toEqual([]);
    expect(balanceIssues({ ...b, seq: 0 }, { today: TODAY }).length).toBe(1);
    expect(balanceIssues({ ...b, seq: 1.5 }, { today: TODAY }).length).toBe(1);
  });
});

describe('settings rules', () => {
  it('defaults are valid', () => {
    expect(settingsIssues(DEFAULT_SETTINGS)).toEqual([]);
  });
  it('rejects 29 February and impossible days', () => {
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpMonth: 2, cpDay: 29 })).toEqual(['29 February is not allowed']);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpMonth: 2, cpDay: 28 })).toEqual([]);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpMonth: 4, cpDay: 31 }).length).toBe(1);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpMonth: 12, cpDay: 31 })).toEqual([]);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpMonth: 13 }).length).toBe(1);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpDay: 0 }).length).toBe(1);
  });
  it('checks rate, base year and lastBackup', () => {
    expect(settingsIssues({ ...DEFAULT_SETTINGS, targetBps: -1 }).length).toBe(1);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, targetBps: 10.5 }).length).toBe(1);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpBaseYear: 25 }).length).toBe(1);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpBaseYear: 2028 })).toEqual(['CP base year must be 2025 (fixed by the spec)']);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, cpBaseYear: 2024 }).length).toBe(1);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, lastBackup: 'yesterday' }).length).toBe(1);
    expect(settingsIssues({ ...DEFAULT_SETTINGS, lastBackup: '2027-01-01T10:00:00.000Z' })).toEqual([]);
    expect(settingsIssues(undefined).length).toBe(1);
  });
});
