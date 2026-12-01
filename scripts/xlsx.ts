// Minimal read-only xlsx reader (node:zlib only). Not part of the app bundle.
import { inflateRawSync } from 'node:zlib';

const MAX_PART_BYTES = 100 * 1024 * 1024;

export class XlsxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'XlsxError';
  }
}

// ---------- zip ----------

export function readZip(buf: Buffer): Map<string, Buffer> {
  const minEocd = 22;
  if (buf.length < minEocd) throw new XlsxError('Not a valid xlsx (zip) file');
  let eocd = -1;
  for (let i = buf.length - minEocd; i >= Math.max(0, buf.length - minEocd - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new XlsxError('Not a valid xlsx (zip) file');
  const total = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (total === 0xffff || cdOffset === 0xffffffff) throw new XlsxError('Zip64 files are not supported');

  const parts = new Map<string, Buffer>();
  let p = cdOffset;
  for (let n = 0; n < total; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new XlsxError('Corrupt zip directory');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    if (flags & 1) throw new XlsxError('Encrypted xlsx files are not supported');
    if (size > MAX_PART_BYTES) throw new XlsxError('A part of the file is too large');
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new XlsxError('Corrupt zip entry');
    }
    const start = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
    if (start + compSize > buf.length) throw new XlsxError('Corrupt zip entry');
    const raw = buf.subarray(start, start + compSize);
    let data: Buffer;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) {
      try {
        data = inflateRawSync(raw, { maxOutputLength: MAX_PART_BYTES });
      } catch {
        throw new XlsxError('Corrupt compressed data in xlsx');
      }
    } else throw new XlsxError('Unsupported zip compression method');
    if (data.length !== size) throw new XlsxError('Corrupt zip entry size');
    parts.set(name, data);
  }
  return parts;
}

// ---------- xml helpers ----------

export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_m, e: string) => {
    switch (e) {
      case 'amp': return '&';
      case 'lt': return '<';
      case 'gt': return '>';
      case 'quot': return '"';
      case 'apos': return "'";
      default: {
        const cp = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      }
    }
  });
}

export function attrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out[m[1]!] = decodeXml(m[2] ?? m[3] ?? '');
  return out;
}

/** Concatenated text of all <t> elements, ignoring phonetic runs. */
function textOf(xml: string): string {
  const cleaned = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let out = '';
  const re = /<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned))) out += decodeXml(m[1] ?? '');
  return out;
}

// ---------- workbook ----------

export type Cell =
  | { kind: 'empty' }
  | { kind: 'text'; text: string }
  | { kind: 'number'; raw: string }
  | { kind: 'unsupported'; reason: string };

export interface SheetRow {
  /** 1-based sheet row number */
  row: number;
  /** 0-based column index -> cell */
  cells: Map<number, Cell>;
}

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function need(parts: Map<string, Buffer>, name: string): string {
  const b = parts.get(name);
  if (!b) throw new XlsxError(`Missing ${name} in xlsx`);
  return b.toString('utf8');
}

function resolveTarget(target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const out: string[] = ['xl'];
  for (const seg of target.split('/')) {
    if (seg === '..') out.pop();
    else if (seg !== '.' && seg !== '') out.push(seg);
  }
  return out.join('/');
}

export interface Sheet {
  rows: SheetRow[];
}

export function readFirstSheet(file: Buffer): Sheet {
  const parts = readZip(file);
  const workbook = need(parts, 'xl/workbook.xml');

  const pr = /<workbookPr\b([^>]*)>/.exec(workbook);
  if (pr) {
    const d = attrs(pr[1]!).date1904;
    if (d === '1' || d === 'true') throw new XlsxError('The 1904 date system is not supported');
  }

  const sheetTag = /<sheet\b([^>]*?)\/?>/.exec(workbook);
  if (!sheetTag) throw new XlsxError('Workbook has no sheets');
  const sheetAttrs = attrs(sheetTag[1]!);
  const rid = sheetAttrs['r:id'] ?? Object.entries(sheetAttrs).find(([k]) => k.endsWith(':id'))?.[1];
  if (!rid) throw new XlsxError('First sheet has no relationship id');

  const rels = need(parts, 'xl/_rels/workbook.xml.rels');
  let target: string | undefined;
  const relRe = /<Relationship\b([^>]*?)\/?>/g;
  let rm: RegExpExecArray | null;
  while ((rm = relRe.exec(rels))) {
    const a = attrs(rm[1]!);
    if (a.Id === rid) target = a.Target;
  }
  if (!target) throw new XlsxError('Could not resolve the first sheet');
  const sheetXml = need(parts, resolveTarget(target));

  const shared: string[] = [];
  const ssBuf = parts.get('xl/sharedStrings.xml');
  if (ssBuf) {
    const ss = ssBuf.toString('utf8');
    const siRe = /<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g;
    let m: RegExpExecArray | null;
    while ((m = siRe.exec(ss))) shared.push(textOf(m[1] ?? ''));
  }

  const rows: SheetRow[] = [];
  const rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
  let rowM: RegExpExecArray | null;
  let autoRow = 0;
  while ((rowM = rowRe.exec(sheetXml))) {
    autoRow++;
    const ra = attrs(rowM[1]!);
    const rowNum = ra.r !== undefined && /^\d+$/.test(ra.r) ? Number(ra.r) : autoRow;
    autoRow = rowNum;
    const cells = new Map<number, Cell>();
    const body = rowM[2] ?? '';
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm: RegExpExecArray | null;
    let autoCol = -1;
    while ((cm = cellRe.exec(body))) {
      const ca = attrs(cm[1]!);
      const refM = ca.r ? /^([A-Za-z]+)\d+$/.exec(ca.r) : null;
      const col = refM ? colIndex(refM[1]!) : autoCol + 1;
      autoCol = col;
      cells.set(col, parseCell(ca.t, cm[2] ?? '', shared));
    }
    rows.push({ row: rowNum, cells });
  }
  return { rows };
}

function parseCell(t: string | undefined, inner: string, shared: string[]): Cell {
  const v = /<v\b[^>]*?(?:\/>|>([\s\S]*?)<\/v>)/.exec(inner);
  const vText = v ? decodeXml(v[1] ?? '').trim() : '';
  switch (t) {
    case 's': {
      if (!/^\d+$/.test(vText)) return { kind: 'empty' };
      const s = shared[Number(vText)];
      if (s === undefined) return { kind: 'unsupported', reason: 'bad shared string reference' };
      return s.trim() === '' ? { kind: 'empty' } : { kind: 'text', text: s };
    }
    case 'inlineStr': {
      const s = textOf(inner);
      return s.trim() === '' ? { kind: 'empty' } : { kind: 'text', text: s };
    }
    case 'str':
      return vText === '' ? { kind: 'empty' } : { kind: 'text', text: vText };
    case undefined:
    case 'n':
      return vText === '' ? { kind: 'empty' } : { kind: 'number', raw: vText };
    case 'e':
      return { kind: 'unsupported', reason: 'cell contains an error value' };
    case 'b':
      return { kind: 'unsupported', reason: 'cell is a boolean' };
    default:
      return { kind: 'unsupported', reason: 'unsupported cell type' };
  }
}
