import { describe, expect, it } from 'vitest';
import {
  bumpAmount, clampPercent, displayDate, displayTimestamp, fitClass, formatAmountInput, formatMoney,
  formatPercent, formatSigned, parseAmount, parseDisplayDate, todayLocal,
} from '../../src/ui/format.ts';

describe('todayLocal', () => {
  it('uses the local calendar date, not UTC', () => {
    expect(todayLocal(new Date(2026, 11, 2, 23, 59, 59))).toBe('2026-12-02');
    expect(todayLocal(new Date(2027, 0, 1, 0, 0, 1))).toBe('2027-01-01');
  });
});

describe('money formatting', () => {
  it('formats satang', () => {
    expect(formatMoney(0)).toBe('฿0.00');
    expect(formatMoney(5)).toBe('฿0.05');
    expect(formatMoney(13150000)).toBe('฿131,500.00');
    expect(formatMoney(-123456789)).toBe('-฿1,234,567.89');
    expect(formatAmountInput(1234567890)).toBe('12,345,678.90');
  });
  it('signs profit', () => {
    expect(formatSigned(1150000)).toBe('+฿11,500.00');
    expect(formatSigned(-100)).toBe('-฿1.00');
    expect(formatSigned(0)).toBe('฿0.00');
  });
  it('formats percent', () => {
    expect(formatPercent(9.58, true)).toBe('+9.58%');
    expect(formatPercent(-9.09, true)).toBe('-9.09%');
    expect(formatPercent(0, true)).toBe('0.00%');
    expect(formatPercent(83.6)).toBe('83.60%');
  });
  it('shrinks very long text', () => {
    expect(fitClass('฿131,500.00')).toBe('');
    expect(fitClass('฿12,345,678,901.00')).toBe('sm');
    expect(fitClass('฿123,456,789,012,345.67')).toBe('xs');
  });
  it('clamps progress', () => {
    expect(clampPercent(null)).toBe(0);
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(250)).toBe(100);
    expect(clampPercent(40.5)).toBe(40.5);
  });
});

describe('dates', () => {
  it('displays and parses dd/mm/yyyy', () => {
    expect(displayDate('2026-12-02')).toBe('02/12/2026');
    expect(parseDisplayDate('02/12/2026')).toBe('2026-12-02');
    expect(parseDisplayDate(' 2/1/2027 ')).toBe('2027-01-02');
  });
  it('rejects bad dates', () => {
    expect(parseDisplayDate('31/02/2026')).toBeNull();
    expect(parseDisplayDate('29/02/2026')).toBeNull();
    expect(parseDisplayDate('2026-12-02')).toBeNull();
    expect(parseDisplayDate('1/1/26')).toBeNull();
    expect(parseDisplayDate('')).toBeNull();
    expect(parseDisplayDate('29/02/2028')).toBe('2028-02-29');
  });
  it('shows a timestamp in local time', () => {
    const d = new Date(2026, 11, 1, 18, 30);
    expect(displayTimestamp(d.toISOString())).toBe('01/12/2026 18:30');
  });
});

describe('parseAmount', () => {
  it('parses to satang', () => {
    expect(parseAmount('5,000')).toEqual({ ok: true, value: 500000 });
    expect(parseAmount('0.5')).toEqual({ ok: true, value: 50 });
    expect(parseAmount('12.34')).toEqual({ ok: true, value: 1234 });
    expect(parseAmount('.5')).toEqual({ ok: true, value: 50 });
    expect(parseAmount(' 7. ')).toEqual({ ok: true, value: 700 });
  });
  it('rejects bad input', () => {
    for (const t of ['', 'abc', '1.234', '-5', '1e3', '.', '1 000', '9999999999999']) {
      expect(parseAmount(t).ok).toBe(false);
    }
  });
  it('zero only when allowed', () => {
    expect(parseAmount('0.00').ok).toBe(false);
    expect(parseAmount('0.00', true)).toEqual({ ok: true, value: 0 });
  });
});

describe('bumpAmount (quick amounts)', () => {
  it('adds, repeatedly', () => {
    let t = '0.00';
    t = bumpAmount(t, 1000);
    expect(t).toBe('1,000.00');
    t = bumpAmount(t, 5000);
    t = bumpAmount(t, 5000);
    t = bumpAmount(t, 10000);
    expect(t).toBe('21,000.00');
  });
  it('treats empty or invalid text as 0 and keeps decimals', () => {
    expect(bumpAmount('', 1000)).toBe('1,000.00');
    expect(bumpAmount('oops', 5000)).toBe('5,000.00');
    expect(bumpAmount('250.50', 1000)).toBe('1,250.50');
  });
  it('does not overflow', () => {
    expect(bumpAmount('999,999,999,999.00', 10000)).toBe('999,999,999,999.00');
  });
});
