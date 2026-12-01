// xlsx -> MoneyHub backup JSON. Pure, testable functions (no money amounts are ever logged).
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import type { Contribution } from '../src/core/index.ts';
import {
  BackupError, DEFAULT_SETTINGS, buildBackup, formatDate, isValidDate, parseBackup, serializeBackup,
} from '../src/core/index.ts';
import type { Cell, SheetRow } from './xlsx.ts';
import { XlsxError, readFirstSheet } from './xlsx.ts';

export interface RowError {
  /** sheet row number, or null for a file-level problem */
  row: number | null;
  reason: string;
}

export class ConvertError extends Error {
  readonly errors: RowError[];
  constructor(errors: RowError[]) {
    super(errors.map((e) => (e.row === null ? e.reason : `row ${e.row}: ${e.reason}`)).join('\n'));
    this.name = 'ConvertError';
    this.errors = errors;
  }
}

export interface ConvertResult {
  json: string;
  counts: { rows: number; invested: number; planned: number; duplicates: number };
}

/** Known typo in the source file: text 07/02/0207 means 2027-02-07. */
const TYPO_DATE = '07/02/0207';

/** Exact decimal string -> integer scaled by 10^scale. Throws a reason string. */
export function decimalToScaled(raw: string, scale: number): bigint {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(raw.trim());
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) throw 'not a number';
  const exp = m[4] === undefined ? 0 : Number(m[4]);
  if (!Number.isSafeInteger(exp) || Math.abs(exp) > 30) throw 'number out of range';
  const frac = m[3] ?? '';
  const digits = `${m[2]}${frac}` || '0';
  const shift = exp - frac.length + scale;
  let v: bigint;
  if (shift >= 0) v = BigInt(digits) * 10n ** BigInt(shift);
  else {
    const cut = -shift;
    const padded = digits.padStart(cut + 1, '0');
    if (!/^0*$/.test(padded.slice(padded.length - cut))) {
      throw scale === 0 ? 'date serial is not a whole number' : 'amount has more than 2 decimals';
    }
    v = BigInt(padded.slice(0, padded.length - cut));
  }
  return m[1] === '-' ? -v : v;
}

function serialToDate(raw: string): string {
  let serial: bigint;
  try {
    serial = decimalToScaled(raw, 0);
  } catch (e) {
    throw typeof e === 'string' ? e : 'invalid date serial';
  }
  if (serial < 61n || serial > 2958465n) throw 'date serial is out of the supported range';
  const d = new Date(Date.UTC(1899, 11, 30) + Number(serial) * 86400000);
  const s = formatDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  if (!isValidDate(s)) throw 'invalid date';
  return s;
}

function textToDate(text: string): string {
  const t = text.trim();
  const m = t === TYPO_DATE ? ['', '07', '02', '2027'] : /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (!m) throw 'date text is not dd/mm/yyyy';
  const s = formatDate(Number(m[3]), Number(m[2]), Number(m[1]));
  if (!isValidDate(s)) throw 'not a real calendar date';
  return s;
}

function cellToDate(cell: Cell): string {
  switch (cell.kind) {
    case 'number': return serialToDate(cell.raw);
    case 'text': return textToDate(cell.text);
    case 'unsupported': throw `Date: ${cell.reason}`;
    default: throw 'Date is empty';
  }
}

function cellToSatang(cell: Cell): number {
  let v: bigint;
  switch (cell.kind) {
    case 'number':
      try { v = decimalToScaled(cell.raw, 2); } catch (e) { throw `Value: ${String(e)}`; }
      break;
    case 'text':
      if (!/^\d+(\.\d{1,2})?$/.test(cell.text.trim())) throw 'Value: text is not a plain amount';
      v = decimalToScaled(cell.text, 2);
      break;
    case 'unsupported': throw `Value: ${cell.reason}`;
    default: throw 'Value is empty';
  }
  if (v <= 0n) throw 'Value must be greater than zero';
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw 'Value is too large';
  return Number(v);
}

function headerText(cell: Cell | undefined): string {
  return cell && cell.kind === 'text' ? cell.text.trim().toLowerCase() : '';
}

function isBlank(r: SheetRow): boolean {
  for (const c of r.cells.values()) if (c.kind !== 'empty') return false;
  return true;
}

/** Convert xlsx bytes to backup JSON. today = YYYY-MM-DD, now = ISO UTC timestamp. */
export function convertXlsx(file: Buffer, today: string, now: string): ConvertResult {
  if (!isValidDate(today)) throw new ConvertError([{ row: null, reason: 'today must be a real YYYY-MM-DD date' }]);
  let rows: SheetRow[];
  try {
    rows = readFirstSheet(file).rows;
  } catch (e) {
    if (e instanceof XlsxError) throw new ConvertError([{ row: null, reason: e.message }]);
    throw e;
  }

  const nonBlank = rows.filter((r) => !isBlank(r));
  const header = nonBlank[0];
  if (!header) throw new ConvertError([{ row: null, reason: 'The first sheet is empty' }]);
  let dateCol = -1;
  let valueCol = -1;
  const problems: RowError[] = [];
  for (const [col, cell] of header.cells) {
    const h = headerText(cell);
    if (h === 'date') {
      if (dateCol >= 0) problems.push({ row: header.row, reason: 'Duplicate Date column' });
      dateCol = col;
    } else if (h === 'value') {
      if (valueCol >= 0) problems.push({ row: header.row, reason: 'Duplicate Value column' });
      valueCol = col;
    }
  }
  if (dateCol < 0) problems.push({ row: header.row, reason: 'No "Date" column in the header row' });
  if (valueCol < 0) problems.push({ row: header.row, reason: 'No "Value" column in the header row' });
  if (problems.length > 0) throw new ConvertError(problems);

  const errors: RowError[] = [];
  const contributions: Contribution[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  for (const r of nonBlank.slice(1)) {
    const dateCell = r.cells.get(dateCol) ?? { kind: 'empty' as const };
    const valueCell = r.cells.get(valueCol) ?? { kind: 'empty' as const };
    let date = '';
    let amount = 0;
    let ok = true;
    try {
      date = cellToDate(dateCell);
    } catch (e) {
      ok = false;
      errors.push({ row: r.row, reason: String(e) });
    }
    try {
      amount = cellToSatang(valueCell);
    } catch (e) {
      ok = false;
      errors.push({ row: r.row, reason: String(e) });
    }
    if (!ok) continue;
    const key = `${date}|${amount}`;
    if (seen.has(key)) duplicates++;
    seen.add(key);
    contributions.push({
      id: `xlsx-row-${r.row}`, date, amount, status: date > today ? 'planned' : 'invested',
    });
  }
  if (errors.length > 0) throw new ConvertError(errors);
  const ids = new Set(contributions.map((c) => c.id));
  if (ids.size !== contributions.length) throw new ConvertError([{ row: null, reason: 'Duplicate row numbers in sheet' }]);

  let json: string;
  try {
    const backup = buildBackup(
      { contributions, balances: [], settings: { ...DEFAULT_SETTINGS } }, now,
    );
    json = serializeBackup(backup);
    parseBackup(json); // output must pass the same validation as restore
  } catch (e) {
    if (e instanceof BackupError) throw new ConvertError([{ row: null, reason: `Output failed validation: ${e.message}` }]);
    throw e;
  }
  const planned = contributions.filter((c) => c.status === 'planned').length;
  return {
    json,
    counts: { rows: contributions.length, invested: contributions.length - planned, planned, duplicates },
  };
}

function localToday(d: Date): string {
  return formatDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function samePath(a: string, b: string): boolean {
  const norm = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);
  return norm(a) === norm(b);
}

export interface CliIo {
  log: (s: string) => void;
  error: (s: string) => void;
  now: () => Date;
}

/** Returns the process exit code. Writes nothing unless everything is valid. */
export function runCli(args: string[], io: CliIo): number {
  const usage = 'Usage: npm run convert -- <input.xlsx> <output-backup.json> [--today YYYY-MM-DD]  (output name must contain "backup" and end with .json so git ignores it)';
  const pos: string[] = [];
  let today: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--today') {
      today = args[++i];
    } else if (a.startsWith('--')) {
      io.error(`Unknown option ${a}\n${usage}`);
      return 2;
    } else pos.push(a);
  }
  if (pos.length !== 2 || (args.includes('--today') && today === undefined)) {
    io.error(usage);
    return 2;
  }
  const inPath = resolve(pos[0]!);
  const outPath = resolve(pos[1]!);
  const outName = basename(outPath);
  if (!outName.includes('backup') || !outName.endsWith('.json')) {
    io.error('Refusing: the output file name must contain "backup" (lowercase) and end with .json so git ignores it');
    return 2;
  }
  const now = io.now();
  const todayStr = today ?? localToday(now);
  if (!isValidDate(todayStr)) {
    io.error('--today must be a real YYYY-MM-DD date');
    return 2;
  }
  if (samePath(inPath, outPath)) {
    io.error('Refusing: the output path is the same as the input file');
    return 2;
  }
  if (existsSync(outPath)) {
    io.error('Refusing to overwrite an existing output file');
    return 2;
  }
  let input: Buffer;
  try {
    if (existsSync(outPath) === false && existsSync(inPath) && samePath(realpathSync(inPath), outPath)) {
      io.error('Refusing: the output path is the same as the input file');
      return 2;
    }
    input = readFileSync(inPath);
  } catch {
    io.error('Could not read the input file');
    return 2;
  }
  let result: ConvertResult;
  try {
    result = convertXlsx(input, todayStr, now.toISOString());
  } catch (e) {
    if (e instanceof ConvertError) {
      io.error(`Conversion failed, nothing written (${e.errors.length} problem(s)):\n${e.message}`);
      return 1;
    }
    throw e;
  }
  try {
    writeFileSync(outPath, result.json, { flag: 'wx' }); // wx: never overwrite
  } catch {
    io.error('Could not write the output file (it may already exist)');
    return 1;
  }
  const c = result.counts;
  io.log(
    `Wrote ${c.rows} contribution(s): ${c.invested} invested, ${c.planned} planned; ` +
      `${c.duplicates} duplicate date+amount row(s) kept.`,
  );
  return 0;
}
