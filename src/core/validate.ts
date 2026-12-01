import type { Settings } from './types.ts';
import { CP_BASE_YEAR } from './types.ts';
import { daysInMonth, isValidDate } from './date.ts';
import { isSatang } from './money.ts';

export class ValidationError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(issues.join('; '));
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

export function assertNoIssues(issues: string[]): void {
  if (issues.length > 0) throw new ValidationError(issues);
}

export interface CheckOptions {
  /** YYYY-MM-DD. When omitted (restore), "no future date" rules are skipped. */
  today?: string;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function checkToday(today: string | undefined, issues: string[]): void {
  if (today !== undefined && !isValidDate(today)) issues.push('today must be a real YYYY-MM-DD date');
}

export function contributionIssues(c: unknown, opts: CheckOptions = {}): string[] {
  const issues: string[] = [];
  if (!isObject(c)) return ['contribution must be an object'];
  checkToday(opts.today, issues);
  if (typeof c.id !== 'string' || c.id === '') issues.push('contribution id must be a non-empty string');
  const dateOk = isValidDate(c.date);
  if (!dateOk) issues.push('contribution date must be a real YYYY-MM-DD date');
  if (!isSatang(c.amount, 1)) issues.push('contribution amount must be a positive safe integer (satang)');
  if (c.status !== 'invested' && c.status !== 'planned') issues.push('contribution status must be invested or planned');
  if (
    dateOk && c.status === 'invested' && opts.today !== undefined && isValidDate(opts.today) &&
    (c.date as string) > opts.today
  ) {
    issues.push('an invested contribution cannot be dated in the future');
  }
  return issues;
}

export function balanceIssues(b: unknown, opts: CheckOptions = {}): string[] {
  const issues: string[] = [];
  if (!isObject(b)) return ['balance must be an object'];
  checkToday(opts.today, issues);
  if (typeof b.id !== 'string' || b.id === '') issues.push('balance id must be a non-empty string');
  const dateOk = isValidDate(b.date);
  if (!dateOk) issues.push('balance date must be a real YYYY-MM-DD date');
  if (!isSatang(b.amount, 0)) issues.push('balance amount must be a non-negative safe integer (satang)');
  if (!isSatang(b.seq, 1)) issues.push('balance seq must be a positive safe integer');
  if (dateOk && opts.today !== undefined && isValidDate(opts.today) && (b.date as string) > opts.today) {
    issues.push('a balance cannot be dated in the future');
  }
  return issues;
}

const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export function isIsoTimestamp(s: unknown): s is string {
  return typeof s === 'string' && ISO_TS_RE.test(s) && isValidDate(s.slice(0, 10)) &&
    !Number.isNaN(Date.parse(s));
}

export function settingsIssues(s: unknown): string[] {
  const issues: string[] = [];
  if (!isObject(s)) return ['settings must be an object'];
  const { cpDay, cpMonth, cpBaseYear, targetBps, lastBackup } = s;
  const monthOk = typeof cpMonth === 'number' && Number.isInteger(cpMonth) && cpMonth >= 1 && cpMonth <= 12;
  if (!monthOk) issues.push('CP month must be an integer 1-12');
  if (typeof cpDay !== 'number' || !Number.isInteger(cpDay) || cpDay < 1) {
    issues.push('CP day must be a positive integer');
  } else if (monthOk) {
    // 29 February is not allowed, so February is always capped at 28
    if (cpDay > daysInMonth(2001, cpMonth as number)) {
      issues.push(cpMonth === 2 && cpDay === 29 ? '29 February is not allowed' : 'CP day does not exist in that month');
    }
  }
  if (cpBaseYear !== CP_BASE_YEAR) {
    issues.push(`CP base year must be ${CP_BASE_YEAR} (fixed by the spec)`);
  }
  if (typeof targetBps !== 'number' || !Number.isSafeInteger(targetBps) || targetBps < 0 || targetBps > 1_000_000) {
    issues.push('target rate must be an integer number of basis points between 0 and 1000000');
  }
  if (lastBackup !== null && !isIsoTimestamp(lastBackup)) {
    issues.push('lastBackup must be null or an ISO UTC timestamp');
  }
  return issues;
}

/** Collection-level rules: duplicate ids, duplicate balance seq. */
export function duplicateIssues(contribIds: string[], balanceIds: string[], balanceSeqs: number[]): string[] {
  const issues: string[] = [];
  if (new Set(contribIds).size !== contribIds.length) issues.push('duplicate contribution ids');
  if (new Set(balanceIds).size !== balanceIds.length) issues.push('duplicate balance ids');
  if (new Set(balanceSeqs).size !== balanceSeqs.length) issues.push('duplicate balance entry order values');
  return issues;
}

export type SettingsInput = Omit<Settings, 'lastBackup'>;
