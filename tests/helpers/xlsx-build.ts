import { deflateRawSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function makeZip(files: Record<string, string>, deflate = true): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text, 'utf8');
    const comp = deflate ? deflateRawSync(data) : data;
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(deflate ? 8 : 0, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    locals.push(lh, nameBuf, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(deflate ? 8 : 0, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

/** Cell spec: s = string, n = raw number text, null = empty cell. */
export type C = { s: string } | { n: string } | { e: true } | null;
export const s = (v: string): C => ({ s: v });
export const n = (v: string | number): C => ({ n: String(v) });

function esc(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function colName(i: number): string {
  return String.fromCharCode(65 + i);
}

export interface BuildOptions {
  /** rows of cells; use `skipRows` to leave gaps in row numbers */
  rows: C[][];
  /** shared strings (default) or inline strings */
  inline?: boolean;
  date1904?: boolean;
  /** sheet file name under xl/worksheets, default sheet1.xml */
  sheetFile?: string;
  /** extra first <sheet> that is not the one we want is NOT created: only one sheet by default */
  secondSheet?: boolean;
  /** rows with explicit sheet row number */
  rowNumbers?: number[];
}

export function buildXlsx(o: BuildOptions): Buffer {
  const shared: string[] = [];
  const sheetFile = o.sheetFile ?? 'sheet1.xml';
  const rowsXml = o.rows
    .map((cells, ri) => {
      const rn = o.rowNumbers ? o.rowNumbers[ri]! : ri + 1;
      const cs = cells
        .map((c, ci) => {
          const ref = `${colName(ci)}${rn}`;
          if (c === null) return `<c r="${ref}" s="1"/>`;
          if ('n' in c) return `<c r="${ref}"><v>${c.n}</v></c>`;
          if ('e' in c) return `<c r="${ref}" t="e"><v>#N/A</v></c>`;
          if (o.inline) return `<c r="${ref}" t="inlineStr"><is><t>${esc(c.s)}</t></is></c>`;
          shared.push(c.s);
          return `<c r="${ref}" t="s"><v>${shared.length - 1}</v></c>`;
        })
        .join('');
      return cells.length === 0 ? `<row r="${rn}"/>` : `<row r="${rn}">${cs}</row>`;
    })
    .join('');
  const sheetXml = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="2" width="10"/></cols><sheetData>${rowsXml}</sheetData></worksheet>`;
  const files: Record<string, string> = {
    '[Content_Types].xml': '<?xml version="1.0"?><Types/>',
    'xl/workbook.xml': `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr${o.date1904 ? ' date1904="1"' : ''}/><sheets><sheet name="Data" sheetId="1" r:id="rId7"/>${o.secondSheet ? '<sheet name="Other" sheetId="2" r:id="rId8"/>' : ''}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0"?><Relationships><Relationship Id="rId8" Type="x" Target="worksheets/other.xml"/><Relationship Id="rId7" Type="x" Target="worksheets/${sheetFile}"/></Relationships>`,
    [`xl/worksheets/${sheetFile}`]: sheetXml,
  };
  if (o.secondSheet) {
    files['xl/worksheets/other.xml'] = `<worksheet><sheetData><row r="1"><c r="A1"><v>999</v></c></row></sheetData></worksheet>`;
  }
  if (!o.inline) {
    files['xl/sharedStrings.xml'] = `<?xml version="1.0"?><sst>${shared.map((t) => `<si><t>${esc(t)}</t></si>`).join('')}</sst>`;
  }
  return makeZip(files);
}

export const HEADER: C[] = [s('Date'), s('Value')];
