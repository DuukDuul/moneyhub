import { formatDate, isValidDate } from '../core/index.ts';

/** Local calendar date as YYYY-MM-DD (never UTC). */
export function todayLocal(now: Date = new Date()): string {
  return formatDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function withCommas(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Satang to "1,234.56" (no symbol, no sign). */
export function formatAmountInput(satang: number): string {
  const a = Math.abs(satang);
  return `${withCommas(Math.floor(a / 100))}.${String(a % 100).padStart(2, '0')}`;
}

/** Satang to "฿1,234.56"; negative gets a leading minus. */
export function formatMoney(satang: number): string {
  return `${satang < 0 ? '-' : ''}฿${formatAmountInput(satang)}`;
}

/** Like formatMoney but positive gets "+" (zero has no sign). */
export function formatSigned(satang: number): string {
  return satang > 0 ? `+${formatMoney(satang)}` : formatMoney(satang);
}

export function formatPercent(p: number, signed = false): string {
  const s = Math.abs(p).toFixed(2);
  if (p < 0 && Number(s) !== 0) return `-${s}%`;
  return `${signed && p > 0 ? '+' : ''}${s}%`;
}

/** YYYY-MM-DD to dd/mm/yyyy. */
export function displayDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** dd/mm/yyyy (1-2 digit day and month allowed) to YYYY-MM-DD, or null if not a real date. */
export function parseDisplayDate(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const iso = formatDate(Number(m[3]), Number(m[2]), Number(m[1]));
  return isValidDate(iso) ? iso : null;
}

/** ISO UTC timestamp to local "dd/mm/yyyy hh:mm". */
export function displayTimestamp(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Size class so very long amounts still fit a 375px screen. */
export function fitClass(text: string): '' | 'sm' | 'xs' {
  if (text.length > 18) return 'xs';
  if (text.length > 14) return 'sm';
  return '';
}

export function clampPercent(p: number | null): number {
  if (p === null || !Number.isFinite(p)) return 0;
  return Math.min(100, Math.max(0, p));
}

export const MAX_SATANG = 10 ** 14 - 1;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** Amount text ("5,000", "5000.5") to integer satang. */
export function parseAmount(text: string, allowZero = false): Parsed<number> {
  const t = text.trim().replace(/,/g, '');
  if (t === '') return { ok: false, error: 'Enter an amount.' };
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(t);
  if (!m || (m[1] === '' && !m[2])) return { ok: false, error: 'Amount must be a number with at most 2 decimals.' };
  if (m[1].length > 12) return { ok: false, error: 'Amount is too large.' };
  const satang = Number(m[1] || '0') * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  if (satang > MAX_SATANG) return { ok: false, error: 'Amount is too large.' };
  if (satang === 0 && !allowZero) return { ok: false, error: 'Amount must be greater than 0.' };
  return { ok: true, value: satang };
}

/** Quick amount: ADD baht to the current text (invalid or empty counts as 0). */
export function bumpAmount(text: string, baht: number): string {
  const cur = parseAmount(text, true);
  const next = (cur.ok ? cur.value : 0) + baht * 100;
  return next > MAX_SATANG ? text : formatAmountInput(next);
}
