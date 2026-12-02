import type { ContributionStatus, SettingsInput } from '../core/index.ts';
import { CP_BASE_YEAR, settingsIssues } from '../core/index.ts';
import type { Parsed } from './format.ts';
import { parseAmount, parseDisplayDate } from './format.ts';

export interface ContributionValue {
  amount: number;
  date: string;
  status: ContributionStatus;
}

export interface BalanceValue {
  amount: number;
  date: string;
}

function readDate(text: string): Parsed<string> {
  const d = parseDisplayDate(text);
  return d ? { ok: true, value: d } : { ok: false, error: 'Enter a real date as dd/mm/yyyy.' };
}

export function parseContributionForm(
  f: { amount: string; date: string; status: ContributionStatus }, today: string,
): Parsed<ContributionValue> {
  const amount = parseAmount(f.amount);
  if (!amount.ok) return amount;
  const date = readDate(f.date);
  if (!date.ok) return date;
  if (f.status === 'invested' && date.value > today) {
    return { ok: false, error: 'An invested record cannot be dated in the future. Use Planned instead.' };
  }
  return { ok: true, value: { amount: amount.value, date: date.value, status: f.status } };
}

/** Confirming a planned item always results in an invested record. */
export function parseConfirmForm(f: { amount: string; date: string }, today: string): Parsed<ContributionValue> {
  return parseContributionForm({ ...f, status: 'invested' }, today);
}

export function parseBalanceForm(f: { amount: string; date: string }, today: string): Parsed<BalanceValue> {
  const amount = parseAmount(f.amount, true);
  if (!amount.ok) return amount;
  const date = readDate(f.date);
  if (!date.ok) return date;
  if (date.value > today) return { ok: false, error: 'A balance cannot be dated in the future.' };
  return { ok: true, value: { amount: amount.value, date: date.value } };
}

/** Percent text ("10", "7.5") to basis points. */
export function parsePercentBps(text: string): Parsed<number> {
  const m = /^(\d+)(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!m) return { ok: false, error: 'Yearly target must be a percentage such as 10 or 7.5.' };
  const bps = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(bps) || bps > 1_000_000) return { ok: false, error: 'Yearly target is too large.' };
  return { ok: true, value: bps };
}

export function parseSettingsForm(f: { targetPct: string; day: string; month: string }): Parsed<SettingsInput> {
  const target = parsePercentBps(f.targetPct);
  if (!target.ok) return target;
  if (!/^\d{1,2}$/.test(f.day.trim())) return { ok: false, error: 'CP day must be a whole number.' };
  const cpDay = Number(f.day);
  const cpMonth = Number(f.month);
  const value: SettingsInput = { cpDay, cpMonth, cpBaseYear: CP_BASE_YEAR, targetBps: target.value };
  const issues = settingsIssues({ ...value, lastBackup: null });
  if (issues.length > 0) {
    const msg = issues[0];
    return { ok: false, error: msg.charAt(0).toUpperCase() + msg.slice(1) + '.' };
  }
  return { ok: true, value };
}

export function bpsToPercentText(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(2, '0').replace(/0$/, '')}`;
}
