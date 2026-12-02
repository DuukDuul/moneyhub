import type { Contribution } from '../core/index.ts';

function byDateThenId(a: Contribution, b: Contribution): number {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export interface InvestedRow {
  item: Contribution;
  /** sum of invested records up to and including this one (date, then id order), in satang */
  cumulative: number;
}

export interface PlannedRow {
  item: Contribution;
  overdue: boolean;
}

/** Planned items soonest first; overdue = dated before today. */
export function plannedRows(all: Contribution[], today: string): PlannedRow[] {
  return all.filter((c) => c.status === 'planned').sort(byDateThenId)
    .map((item) => ({ item, overdue: item.date < today }));
}

/** Invested records newest first, each with the cumulative cost to date. */
export function investedRows(all: Contribution[]): InvestedRow[] {
  let total = 0;
  const asc = all.filter((c) => c.status === 'invested').sort(byDateThenId).map((item) => {
    total += item.amount;
    return { item, cumulative: total };
  });
  return asc.reverse();
}
