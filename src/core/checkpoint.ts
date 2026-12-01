import type { Ledger, Settings } from './types.ts';
import { FIRST_CP_YEAR } from './types.ts';
import { MAX_YEAR, assertDate, formatDate } from './date.ts';
import { percentOf, roundDiv, sumSatang } from './money.ts';
import { latestBalance } from './invest.ts';

export interface CheckpointDetails {
  year: number;
  /** CP year - base year */
  years: number;
  date: string;
  status: 'reached' | 'future';
  target: number;
  /** cumulative cost up to and including the CP date (future CP also counts planned) */
  cost: number;
  /** balance compared against the target (null = "No balance") */
  balance: { amount: number; date: string } | null;
  /** balance / target as percent with 2 decimals; null if no balance or zero target */
  progressPercent: number | null;
  /** max(target - balance, 0); null if no balance */
  shortfall: number | null;
  /** reached only: balance >= target; null if no balance */
  met: boolean | null;
  /** future only: planned deposits dated on or before the CP date (overdue included) */
  plannedRemaining: number | null;
  /** future only: max(shortfall - plannedRemaining, 0); null if no balance */
  growthNeeded: number | null;
}

export function cpDate(year: number, settings: Settings): string {
  return formatDate(year, settings.cpMonth, settings.cpDay);
}

export function cpYears(year: number, settings: Settings): number {
  return year - settings.cpBaseYear;
}

/**
 * target = cost * (1 + rate)^years rounded half up to satang, exact (BigInt).
 * rate is in basis points.
 */
export function targetFor(cost: number, rateBps: number, years: number): number {
  if (!Number.isSafeInteger(cost) || cost < 0) throw new RangeError('cost must be a non-negative safe integer');
  if (!Number.isSafeInteger(rateBps) || rateBps < 0) throw new RangeError('rate must be non-negative integer bps');
  if (!Number.isInteger(years) || years < 0) throw new RangeError('years must be a non-negative integer');
  const num = BigInt(10000 + rateBps) ** BigInt(years);
  const den = 10000n ** BigInt(years);
  const t = roundDiv(BigInt(cost) * num, den);
  if (t > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Target exceeds the safe integer range');
  return Number(t);
}

export function checkpointDetails(year: number, ledger: Ledger, today: string): CheckpointDetails {
  assertDate(today, 'today');
  const { contributions, balances, settings } = ledger;
  const date = cpDate(year, settings);
  assertDate(date, 'check point date');
  const years = cpYears(year, settings);
  const reached = date <= today;

  const cost = sumSatang(
    contributions
      .filter((c) => c.date <= date && (reached ? c.status === 'invested' : true))
      .map((c) => c.amount),
  );
  const target = targetFor(cost, settings.targetBps, years);
  const bal = latestBalance(balances, reached ? date : undefined);
  const balance = bal ? { amount: bal.amount, date: bal.date } : null;
  const progressPercent = balance && target > 0 ? percentOf(balance.amount, target) : null;
  const shortfall = balance ? Math.max(target - balance.amount, 0) : null;

  let plannedRemaining: number | null = null;
  let growthNeeded: number | null = null;
  if (!reached) {
    plannedRemaining = sumSatang(
      contributions.filter((c) => c.status === 'planned' && c.date <= date).map((c) => c.amount),
    );
    growthNeeded = shortfall === null ? null : Math.max(shortfall - plannedRemaining, 0);
  }
  return {
    year, years, date,
    status: reached ? 'reached' : 'future',
    target, cost, balance, progressPercent, shortfall,
    met: reached && balance ? balance.amount >= target : null,
    plannedRemaining, growthNeeded,
  };
}

export interface CheckpointList {
  /** reached CPs since the first CP year, oldest first */
  reached: CheckpointDetails[];
  /** next futureCount CPs, soonest first */
  future: CheckpointDetails[];
}

export function listCheckpoints(ledger: Ledger, today: string, futureCount = 5): CheckpointList {
  assertDate(today, 'today');
  const reached: CheckpointDetails[] = [];
  const future: CheckpointDetails[] = [];
  for (let year = FIRST_CP_YEAR; year <= MAX_YEAR; year++) {
    if (cpDate(year, ledger.settings) <= today) {
      reached.push(checkpointDetails(year, ledger, today));
    } else {
      if (future.length >= futureCount) break;
      future.push(checkpointDetails(year, ledger, today));
    }
  }
  return { reached, future };
}
