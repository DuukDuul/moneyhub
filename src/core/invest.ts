import type { Balance, Contribution } from './types.ts';
import { assertDate } from './date.ts';
import { percentOf, sumSatang } from './money.ts';
import { assertNoIssues, contributionIssues } from './validate.ts';

/** Current cost = sum of invested contributions dated today or earlier. */
export function currentCost(contributions: Contribution[], today: string): number {
  assertDate(today, 'today');
  return sumSatang(
    contributions.filter((c) => c.status === 'invested' && c.date <= today).map((c) => c.amount),
  );
}

/**
 * Latest balance: highest date, ties resolved by highest seq (entered last).
 * With onOrBefore, only balances dated on or before that date are considered.
 */
export function latestBalance(balances: Balance[], onOrBefore?: string): Balance | null {
  let best: Balance | null = null;
  for (const b of balances) {
    if (onOrBefore !== undefined && b.date > onOrBefore) continue;
    if (best === null || b.date > best.date || (b.date === best.date && b.seq > best.seq)) best = b;
  }
  return best;
}

export interface Profit {
  profit: number;
  /** percent of cost with 2 decimals */
  percent: number;
}

/** null when there is no balance or the cost is zero. */
export function profit(balance: Balance | null, cost: number): Profit | null {
  if (balance === null || cost <= 0) return null;
  const p = balance.amount - cost;
  return { profit: p, percent: percentOf(p, cost) };
}

/**
 * Confirm a planned contribution. Only way to turn a plan into invested:
 * explicit final amount and date, same rules as any invested contribution.
 */
export function confirmPlan(plan: Contribution, finalAmount: number, finalDate: string, today: string): Contribution {
  assertDate(today, 'today');
  if (plan.status !== 'planned') throw new RangeError('Only a planned contribution can be confirmed');
  const next: Contribution = { id: plan.id, date: finalDate, amount: finalAmount, status: 'invested' };
  assertNoIssues(contributionIssues(next, { today }));
  return next;
}
