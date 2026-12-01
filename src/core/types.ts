export type ContributionStatus = 'invested' | 'planned';

export interface Contribution {
  id: string;
  /** YYYY-MM-DD local calendar date */
  date: string;
  /** integer satang, > 0 */
  amount: number;
  status: ContributionStatus;
}

export interface Balance {
  id: string;
  date: string;
  /** integer satang, >= 0 */
  amount: number;
  /** entry order, unique, >= 1; the higher seq on the same date is the latest */
  seq: number;
}

export interface Settings {
  cpDay: number;
  cpMonth: number;
  cpBaseYear: number;
  /** yearly target rate in basis points (1000 = 10%) */
  targetBps: number;
  /** ISO UTC timestamp or null */
  lastBackup: string | null;
}

export interface Ledger {
  contributions: Contribution[];
  balances: Balance[];
  settings: Settings;
}

/** CP base year, fixed by the spec. */
export const CP_BASE_YEAR = 2025;

export const DEFAULT_SETTINGS: Settings = {
  cpDay: 7,
  cpMonth: 1,
  cpBaseYear: CP_BASE_YEAR,
  targetBps: 1000,
  lastBackup: null,
};

/** First check point year (spec section 2). */
export const FIRST_CP_YEAR = 2027;
