import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseBackup } from '../../src/core/index.ts';
import { ConvertError, convertXlsx, decimalToScaled, runCli } from '../../scripts/convert-lib.ts';
import { HEADER, buildXlsx, makeZip, n, s } from '../helpers/xlsx-build.ts';
import type { C } from '../helpers/xlsx-build.ts';

const TODAY = '2027-06-15';
const NOW = '2027-06-15T10:00:00.000Z';

const run = (rows: C[][], opts: Partial<Parameters<typeof buildXlsx>[0]> = {}) =>
  convertXlsx(buildXlsx({ rows, ...opts }), TODAY, NOW);
const failsWith = (rows: C[][], re: RegExp, opts: Partial<Parameters<typeof buildXlsx>[0]> = {}) => {
  try {
    run(rows, opts);
  } catch (e) {
    expect(e).toBeInstanceOf(ConvertError);
    expect((e as ConvertError).message).toMatch(re);
    return e as ConvertError;
  }
  throw new Error('expected failure');
};
const contributions = (rows: C[][], opts = {}) => parseBackup(run(rows, opts).json).backup.contributions;

describe('convertXlsx', () => {
  it('converts serial dates, text dates, planned vs invested, ignoring other columns', () => {
    const rows: C[][] = [
      [s('Note'), s('Date'), s('Value'), s('Total')],
      [s('a'), n(46000), n(1000), n(999)], // 2025-12-09
      [null, s('15/06/2027'), n('2500.5'), null], // today -> invested
      [null, s('16/06/2027'), n(300), null], // future -> planned
      [null, s('7/2/2028'), s('1,0'.replace(',', '.')), null],
    ];
    const r = run(rows);
    const cs = parseBackup(r.json).backup.contributions;
    expect(cs.map((c) => [c.date, c.amount, c.status])).toEqual([
      ['2025-12-09', 100000, 'invested'],
      ['2027-06-15', 250050, 'invested'],
      ['2027-06-16', 30000, 'planned'],
      ['2028-02-07', 100, 'planned'],
    ]);
    expect(r.counts).toEqual({ rows: 4, invested: 2, planned: 2, duplicates: 0 });
  });

  it('works with inline strings and with a non-first-column layout', () => {
    const cs = contributions([[s('Value'), s('Date')], [n(10), s('01/01/2026')]], { inline: true });
    expect(cs).toHaveLength(1);
    expect(cs[0]).toMatchObject({ date: '2026-01-01', amount: 1000 });
  });

  it('reads the first sheet only (via workbook rels, not file order)', () => {
    const cs = contributions([HEADER, [s('01/01/2026'), n(5)]], { secondSheet: true, sheetFile: 'zz.xml' });
    expect(cs).toHaveLength(1);
  });

  it('known typo 07/02/0207 becomes 2027-02-07; other short years are errors', () => {
    expect(contributions([HEADER, [s('07/02/0207'), n(5)]])[0]!.date).toBe('2027-02-07');
    failsWith([HEADER, [s('08/02/0207'), n(5)]], /row 2: not a real calendar date/);
  });

  it('serial dates: 1900 system conversion, fraction and range errors', () => {
    expect(contributions([HEADER, [n(61), n(1)]])[0]!.date).toBe('1900-03-01');
    expect(contributions([HEADER, [n(2958465), n(1)]])[0]!.date).toBe('9999-12-31');
    failsWith([HEADER, [n(60), n(1)]], /row 2: date serial is out of the supported range/);
    failsWith([HEADER, [n('46000.5'), n(1)]], /row 2: date serial is not a whole number/);
    failsWith([HEADER, [n(2958466), n(1)]], /row 2/);
    expect(contributions([HEADER, [n('4.6E4'), n(1)]])[0]!.date).toBe('2025-12-09');
  });

  it('rejects the 1904 date system', () => {
    failsWith([HEADER, [n(46000), n(1)]], /1904/, { date1904: true });
  });

  it('reports every bad row with row number and reason, nothing converted', () => {
    const e = failsWith(
      [
        HEADER,
        [s('01/01/2026'), n(100)], // ok (row 2)
        [s('31/02/2026'), n(100)], // row 3
        [s('hello'), n(100)], // row 4
        [s('01/01/2026'), n(0)], // row 5
        [s('01/01/2026'), n(-5)], // row 6
        [s('01/01/2026'), n('1.005')], // row 7
        [s('01/01/2026'), s('abc')], // row 8
        [null, n(5)], // row 9
        [s('01/01/2026'), null], // row 10
        [s('01/01/2026'), { e: true }], // row 11
      ],
      /row 3: not a real calendar date/,
    );
    expect(e.errors.map((x) => x.row)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(e.message).toMatch(/row 7: Value: amount has more than 2 decimals/);
    expect(e.message).toMatch(/row 9: Date is empty/);
    expect(e.message).toMatch(/row 10: Value is empty/);
    expect(e.message).not.toMatch(/\b100\b/); // no amounts in messages
  });

  it('ignores fully empty rows but keeps real row numbers in errors', () => {
    const rows: C[][] = [HEADER, [], [null, null], [s('01/01/2026'), n(5)], [], [s('bad'), n(5)]];
    const e = failsWith(rows, /row 6/, { rowNumbers: [1, 2, 3, 4, 5, 6] });
    expect(e.errors).toHaveLength(1);
    expect(contributions(rows.slice(0, 5))).toHaveLength(1);
  });

  it('keeps duplicate date+amount rows and counts them', () => {
    const r = run([HEADER, [s('01/01/2026'), n(5)], [s('01/01/2026'), n(5)], [s('01/01/2026'), n(6)]]);
    expect(r.counts).toMatchObject({ rows: 3, duplicates: 1 });
    expect(parseBackup(r.json).counts.contributions).toBe(3);
  });

  it('header problems', () => {
    failsWith([[s('Day'), s('Value')], [s('01/01/2026'), n(5)]], /No "Date" column/);
    failsWith([[s('Date'), s('Amount')]], /No "Value" column/);
    failsWith([[s('Date'), s('Date'), s('Value')]], /Duplicate Date/);
    failsWith([], /empty/);
  });

  it('header match ignores case and spaces', () => {
    expect(contributions([[s(' date '), s('VALUE')], [s('01/01/2026'), n(5)]])).toHaveLength(1);
  });

  it('output equals what restore accepts and is deterministic', () => {
    const rows: C[][] = [HEADER, [s('01/01/2026'), n(5)], [s('01/01/2099'), n(7)]];
    const a = run(rows).json;
    expect(run(rows).json).toBe(a);
    const { backup } = parseBackup(a);
    expect(backup.settings.lastBackup).toBe(NOW);
    expect(backup.balances).toEqual([]);
  });

  it('broken files', () => {
    expect(() => convertXlsx(Buffer.from('not a zip at all, definitely not'), TODAY, NOW)).toThrow(ConvertError);
    expect(() => convertXlsx(makeZip({ 'a.txt': 'x' }), TODAY, NOW)).toThrow(/workbook/);
    expect(() => convertXlsx(buildXlsx({ rows: [HEADER] }), '2027-02-30', NOW)).toThrow(ConvertError);
  });
});

describe('decimalToScaled', () => {
  it('is exact', () => {
    expect(decimalToScaled('1234.56', 2)).toBe(123456n);
    expect(decimalToScaled('0.1', 2)).toBe(10n);
    expect(decimalToScaled('1E2', 2)).toBe(10000n);
    expect(decimalToScaled('1.5E-1', 2)).toBe(15n);
    expect(decimalToScaled('100.00', 2)).toBe(10000n);
    expect(() => decimalToScaled('1.234', 2)).toThrow();
    expect(() => decimalToScaled('abc', 2)).toThrow();
    expect(() => decimalToScaled('1E99', 2)).toThrow();
    expect(() => decimalToScaled('.', 2)).toThrow();
  });
});

describe('runCli', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mh-conv-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const io = () => {
    const out: string[] = [];
    const err: string[] = [];
    return { out, err, io: { log: (x: string) => out.push(x), error: (x: string) => err.push(x), now: () => new Date(NOW) } };
  };
  const good = join(dir, 'good.xlsx');
  const bad = join(dir, 'bad.xlsx');
  writeFileSync(good, buildXlsx({ rows: [HEADER, [s('01/01/2026'), n(12345)], [s('01/01/2030'), n(5)]] }));
  writeFileSync(bad, buildXlsx({ rows: [HEADER, [s('nope'), n(1)]] }));

  it('writes a valid backup and prints counts only', () => {
    const t = io();
    const outFile = join(dir, 'out-backup.json');
    expect(runCli([good, outFile, '--today', TODAY], t.io)).toBe(0);
    expect(parseBackup(readFileSync(outFile, 'utf8')).counts.contributions).toBe(2);
    expect(t.out.join('\n')).toBe('Wrote 2 contribution(s): 1 invested, 1 planned; 0 duplicate date+amount row(s) kept.');
    expect(t.out.join('')).not.toMatch(/12345/);
  });
  it('refuses to overwrite an existing output', () => {
    const t = io();
    const outFile = join(dir, 'exists-backup.json');
    writeFileSync(outFile, 'keep me');
    expect(runCli([good, outFile], t.io)).not.toBe(0);
    expect(readFileSync(outFile, 'utf8')).toBe('keep me');
  });
  it('refuses output equal to input, leaving the input intact', () => {
    const t = io();
    const before = readFileSync(good);
    expect(runCli([good, good], t.io)).not.toBe(0);
    expect(readFileSync(good).equals(before)).toBe(true);
    expect(runCli([good, join(dir, '.', 'good.xlsx')], t.io)).not.toBe(0);
  });
  it('invalid row: exit non-zero, report rows, write nothing', () => {
    const t = io();
    const outFile = join(dir, 'never-backup.json');
    expect(runCli([bad, outFile, '--today', TODAY], t.io)).toBe(1);
    expect(existsSync(outFile)).toBe(false);
    expect(t.err.join('\n')).toMatch(/row 2/);
  });
  it('refuses output names git would not ignore', () => {
    const t = io();
    for (const name of ['plain.json', 'Backup.json', 'my-backup.txt', 'backup']) {
      const f = join(dir, name);
      expect(runCli([good, f], t.io)).not.toBe(0);
      expect(existsSync(f)).toBe(false);
    }
    expect(t.err.join(' ')).toMatch(/backup/);
  });
  it('bad arguments and missing input', () => {
    const t = io();
    expect(runCli([good], t.io)).not.toBe(0);
    expect(runCli([good, join(dir, 'x-backup.json'), '--today'], t.io)).not.toBe(0);
    expect(runCli([good, join(dir, 'x-backup.json'), '--today', '2027-02-30'], t.io)).not.toBe(0);
    expect(runCli([good, join(dir, 'x-backup.json'), '--bogus'], t.io)).not.toBe(0);
    expect(runCli([join(dir, 'missing.xlsx'), join(dir, 'x-backup.json')], t.io)).not.toBe(0);
    expect(existsSync(join(dir, 'x-backup.json'))).toBe(false);
  });
});
