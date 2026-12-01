import type { Balance, Contribution, Ledger, Settings } from './types.ts';
import {
  balanceIssues, contributionIssues, duplicateIssues, isIsoTimestamp, settingsIssues,
} from './validate.ts';

export const BACKUP_FORMAT = 'moneyhub-backup';
export const BACKUP_VERSION = 1;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  contributions: Contribution[];
  balances: Balance[];
  settings: Settings;
}

export interface RestorePreview {
  backup: Backup;
  counts: { contributions: number; balances: number };
}

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function copyContribution(c: Contribution): Contribution {
  return { id: c.id, date: c.date, amount: c.amount, status: c.status };
}
function copyBalance(b: Balance): Balance {
  return { id: b.id, date: b.date, amount: b.amount, seq: b.seq };
}
function copySettings(s: Settings): Settings {
  return {
    cpDay: s.cpDay, cpMonth: s.cpMonth, cpBaseYear: s.cpBaseYear,
    targetBps: s.targetBps, lastBackup: s.lastBackup,
  };
}

/** Canonical order so identical data always serializes identically. */
function normalize(contributions: Contribution[], balances: Balance[], settings: Settings): Backup {
  const cs = contributions.map(copyContribution).sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const bs = balances.map(copyBalance).sort((a, b) => a.seq - b.seq);
  return {
    format: BACKUP_FORMAT, version: BACKUP_VERSION,
    contributions: cs, balances: bs, settings: copySettings(settings),
  };
}

/** Build a backup of the ledger. lastBackup inside the file = its own creation time. */
export function buildBackup(ledger: Ledger, createdAt: string): Backup {
  if (!isIsoTimestamp(createdAt)) throw new BackupError('Backup creation time must be an ISO UTC timestamp');
  return normalize(ledger.contributions, ledger.balances, { ...ledger.settings, lastBackup: createdAt });
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 2) + '\n';
}

/**
 * Validate an unknown value as a backup. Shape and rules are checked, but NOT the
 * "no future date" rules: a valid backup restores whatever the device date is.
 */
export function validateBackup(value: unknown): Backup {
  if (!isObject(value)) throw new BackupError('Not a MoneyHub backup file');
  if (value.format !== BACKUP_FORMAT) throw new BackupError('Not a MoneyHub backup file');
  const version = value.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new BackupError('Backup version is missing or invalid');
  }
  if (version > BACKUP_VERSION) {
    throw new BackupError(
      `This backup was made by a newer version of MoneyHub (backup version ${version}, this app supports ${BACKUP_VERSION}). Update the app first.`,
    );
  }
  if (version !== BACKUP_VERSION) throw new BackupError(`Unsupported backup version ${version}`);
  if (!Array.isArray(value.contributions)) throw new BackupError('Backup contributions must be a list');
  if (!Array.isArray(value.balances)) throw new BackupError('Backup balances must be a list');

  const issues: string[] = [];
  const contributions = value.contributions as unknown[];
  const balances = value.balances as unknown[];
  contributions.forEach((c, i) => {
    for (const m of contributionIssues(c)) issues.push(`contribution #${i + 1}: ${m}`);
  });
  balances.forEach((b, i) => {
    for (const m of balanceIssues(b)) issues.push(`balance #${i + 1}: ${m}`);
  });
  for (const m of settingsIssues(value.settings)) issues.push(m);
  if (issues.length > 0) throw new BackupError(`Backup is invalid: ${issues.slice(0, 10).join('; ')}`);

  const cs = contributions as Contribution[];
  const bs = balances as Balance[];
  const dup = duplicateIssues(cs.map((c) => c.id), bs.map((b) => b.id), bs.map((b) => b.seq));
  if (dup.length > 0) throw new BackupError(`Backup is invalid: ${dup.join('; ')}`);
  return normalize(cs, bs, value.settings as Settings);
}

/** Parse + validate everything, and return counts for the restore preview. */
export function parseBackup(text: string): RestorePreview {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('Backup file is not valid JSON');
  }
  const backup = validateBackup(raw);
  return { backup, counts: { contributions: backup.contributions.length, balances: backup.balances.length } };
}
