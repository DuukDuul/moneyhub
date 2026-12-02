import { describe, expect, it } from 'vitest';
import {
  bpsToPercentText, parseBalanceForm, parseConfirmForm, parseContributionForm, parsePercentBps,
  parseSettingsForm,
} from '../../src/ui/forms.ts';
import { investedRows, plannedRows } from '../../src/ui/records.ts';
import { parseRoute, routeToHash } from '../../src/ui/route.ts';
import type { Route } from '../../src/ui/route.ts';
import type { Contribution } from '../../src/core/index.ts';

const today = '2026-12-02';

describe('contribution form', () => {
  it('accepts a valid invested item', () => {
    const r = parseContributionForm({ amount: '1,500.50', date: '02/12/2026', status: 'invested' }, today);
    expect(r).toEqual({ ok: true, value: { amount: 150050, date: '2026-12-02', status: 'invested' } });
  });
  it('rejects future invested but allows future planned', () => {
    expect(parseContributionForm({ amount: '10', date: '03/12/2026', status: 'invested' }, today).ok).toBe(false);
    expect(parseContributionForm({ amount: '10', date: '03/12/2026', status: 'planned' }, today).ok).toBe(true);
  });
  it('rejects zero amount and bad date', () => {
    expect(parseContributionForm({ amount: '0.00', date: '02/12/2026', status: 'invested' }, today).ok).toBe(false);
    expect(parseContributionForm({ amount: '5', date: '32/12/2026', status: 'invested' }, today).ok).toBe(false);
  });
  it('confirm is always invested and not future', () => {
    const r = parseConfirmForm({ amount: '5,000', date: '02/12/2026' }, today);
    expect(r).toEqual({ ok: true, value: { amount: 500000, date: '2026-12-02', status: 'invested' } });
    expect(parseConfirmForm({ amount: '5,000', date: '05/12/2026' }, today).ok).toBe(false);
  });
});

describe('balance form', () => {
  it('allows zero, rejects future', () => {
    expect(parseBalanceForm({ amount: '0', date: '02/12/2026' }, today)).toEqual({ ok: true, value: { amount: 0, date: '2026-12-02' } });
    expect(parseBalanceForm({ amount: '1', date: '03/12/2026' }, today).ok).toBe(false);
    expect(parseBalanceForm({ amount: '', date: '02/12/2026' }, today).ok).toBe(false);
  });
});

describe('settings form', () => {
  it('parses percent to bps', () => {
    expect(parsePercentBps('10')).toEqual({ ok: true, value: 1000 });
    expect(parsePercentBps('7.5')).toEqual({ ok: true, value: 750 });
    expect(parsePercentBps('7.25')).toEqual({ ok: true, value: 725 });
    expect(parsePercentBps('0')).toEqual({ ok: true, value: 0 });
    for (const t of ['', '-1', 'x', '1.234', '99999']) expect(parsePercentBps(t).ok).toBe(false);
  });
  it('formats bps back', () => {
    expect(bpsToPercentText(1000)).toBe('10');
    expect(bpsToPercentText(750)).toBe('7.5');
    expect(bpsToPercentText(725)).toBe('7.25');
  });
  it('accepts a valid day/month', () => {
    const r = parseSettingsForm({ targetPct: '10', day: '7', month: '1' });
    expect(r).toEqual({ ok: true, value: { cpDay: 7, cpMonth: 1, cpBaseYear: 2025, targetBps: 1000 } });
  });
  it('rejects 29 February and impossible days', () => {
    expect(parseSettingsForm({ targetPct: '10', day: '29', month: '2' }).ok).toBe(false);
    expect(parseSettingsForm({ targetPct: '10', day: '31', month: '4' }).ok).toBe(false);
    expect(parseSettingsForm({ targetPct: '10', day: '0', month: '4' }).ok).toBe(false);
    expect(parseSettingsForm({ targetPct: '10', day: '', month: '4' }).ok).toBe(false);
    expect(parseSettingsForm({ targetPct: '10', day: '28', month: '2' }).ok).toBe(true);
  });
});

describe('records rows', () => {
  const c = (id: string, date: string, amount: number, status: Contribution['status']): Contribution => ({ id, date, amount, status });
  const all = [
    c('b', '2026-10-05', 1000, 'invested'),
    c('a', '2026-09-07', 2000, 'invested'),
    c('c', '2026-11-05', 500, 'invested'),
    c('p2', '2026-12-05', 300, 'planned'),
    c('p1', '2026-11-25', 400, 'planned'),
  ];
  it('invested newest first with cumulative cost', () => {
    const rows = investedRows(all);
    expect(rows.map((r) => r.item.id)).toEqual(['c', 'b', 'a']);
    expect(rows.map((r) => r.cumulative)).toEqual([3500, 3000, 2000]);
  });
  it('planned soonest first with overdue flag', () => {
    const rows = plannedRows(all, today);
    expect(rows.map((r) => r.item.id)).toEqual(['p1', 'p2']);
    expect(rows.map((r) => r.overdue)).toEqual([true, false]);
    expect(plannedRows([c('x', today, 1, 'planned')], today)[0].overdue).toBe(false);
  });
});

describe('routes', () => {
  const routes: Route[] = [
    { name: 'hub' }, { name: 'investment' }, { name: 'records' }, { name: 'checkpoints' },
    { name: 'add' }, { name: 'add', from: 'records' }, { name: 'edit', id: 'a/b c' },
    { name: 'confirm', id: 'x1' }, { name: 'balance' }, { name: 'settings' }, { name: 'restore' },
  ];
  it('round trips every route', () => {
    for (const r of routes) expect(parseRoute(routeToHash(r))).toEqual(r);
  });
  it('falls back to the hub', () => {
    for (const h of ['', '#', '#/', '#/nope', '#/edit', '#/edit/a/b', '#/records/x', '#/edit/%E0%A4%A']) {
      expect(parseRoute(h)).toEqual({ name: 'hub' });
    }
  });
});
