import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ingestPolicyDocument, MAX_POLICY_CHARS, MAX_TEXT_BYTES, validatePolicyUpload } from './documentService.js';

/** Standard CRC32 for building minimal valid .docx fixtures in memory. */
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc ^= data[i]!;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildMinimalDocx(text: string): Uint8Array {
  const files: Record<string, string> = {
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml':
      `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
  };
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nb = enc.encode(name);
    const db = enc.encode(content);
    const crc = crc32(db);
    const local = new Uint8Array(30 + nb.length + db.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, db.length, true);
    lv.setUint32(22, db.length, true);
    lv.setUint16(26, nb.length, true);
    local.set(nb, 30);
    local.set(db, 30 + nb.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nb.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, db.length, true);
    cv.setUint32(24, db.length, true);
    cv.setUint16(28, nb.length, true);
    cv.setUint32(42, offset, true);
    central.set(nb, 46);
    centralParts.push(central);
    offset += local.length;
  }
  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, centralParts.length, true);
  ev.setUint16(10, centralParts.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + eocd.length);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

describe('documentService', () => {
  it('ingests a digital .pdf locally with zero AI calls', async () => {
    const pdf = await readFile(fileURLToPath(new URL('../../fixtures/skas-2026/policy.pdf', import.meta.url)));
    const res = await ingestPolicyDocument({ name: 'policy.pdf', bytes: pdf });
    if (!res.ok) throw new Error(res.error);
    expect(res.data.format).toBe('pdf');
    expect(res.data.pages).toHaveLength(2);
    expect(res.data.visionPages).toEqual([]);
    expect(res.data.skippedVisionPages).toEqual([]);
    expect(res.data.calls).toEqual([]);
  });

  it('ingests a .docx locally with zero AI calls', async () => {
    const docx = buildMinimalDocx('1. Households earning RM5,000 or below qualify for cash aid under this programme.');
    const res = await ingestPolicyDocument({ name: 'policy.docx', bytes: docx });
    if (!res.ok) throw new Error(res.error);
    expect(res.data.format).toBe('docx');
    expect(res.data.pages[0]).toContain('1. Households earning RM5,000 or below qualify');
    expect(res.data.visionPages).toEqual([]);
    expect(res.data.skippedVisionPages).toEqual([]);
    expect(res.data.calls).toEqual([]);
  });

  it('ingests a .txt file, normalizes CRLF, and splits on form-feed page breaks', async () => {
    const txt = '\uFEFF1. Eligibility covers households earning RM5,000 or below.\r\n\f2. Claimants must acknowledge via app.\r\n';
    const res = await ingestPolicyDocument({ name: 'policy.txt', bytes: new TextEncoder().encode(txt) });
    if (!res.ok) throw new Error(res.error);
    expect(res.data.format).toBe('txt');
    expect(res.data.pages).toEqual([
      '1. Eligibility covers households earning RM5,000 or below.',
      '2. Claimants must acknowledge via app.',
    ]);
  });

  it('ingests a .md file preserving Markdown headings and pipe tables', async () => {
    const md = '# SKAS 2026\n\n1. Eligibility criteria:\n\n| Category | Income |\n| --- | --- |\n| Household | <= RM5,000 |\n';
    const res = await ingestPolicyDocument({ name: 'GUIDELINES.MD', bytes: new TextEncoder().encode(md) });
    if (!res.ok) throw new Error(res.error);
    expect(res.data.format).toBe('md');
    expect(res.data.pages).toHaveLength(1);
    expect(res.data.pages[0]).toContain('| Household | <= RM5,000 |');
  });

  it('rejects unsupported extensions, bad magic bytes, oversized files, invalid UTF-8, null bytes, and empty text', () => {
    expect(validatePolicyUpload('people.csv', new TextEncoder().encode('name,income\nAli,3000\n'))).toMatchObject({
      ok: false,
      kind: 'unsupported_file',
    });
    expect(validatePolicyUpload('noext', new TextEncoder().encode('some text'))).toMatchObject({
      ok: false,
      kind: 'unsupported_file',
    });
    expect(validatePolicyUpload('fake.pdf', new TextEncoder().encode('not a pdf'))).toMatchObject({
      ok: false,
      kind: 'not_pdf',
    });
    expect(validatePolicyUpload('fake.docx', new TextEncoder().encode('not a zip'))).toMatchObject({
      ok: false,
      kind: 'invalid_docx',
    });
    expect(validatePolicyUpload('bad.txt', new Uint8Array([0xff, 0xfe, 0x80, 0x81]))).toMatchObject({
      ok: false,
      kind: 'invalid_text',
    });
    expect(validatePolicyUpload('null.txt', new Uint8Array([65, 66, 0, 67, 68]))).toMatchObject({
      ok: false,
      kind: 'invalid_text',
    });
    expect(validatePolicyUpload('short.md', new TextEncoder().encode('Too short'))).toMatchObject({
      ok: false,
      kind: 'empty_document',
    });
    expect(MAX_TEXT_BYTES).toBe(4 * 1024 * 1024);
    const bigTxt = new Uint8Array(MAX_TEXT_BYTES + 1).fill(0x41);
    expect(validatePolicyUpload('huge.txt', bigTxt)).toEqual({
      ok: false,
      error: 'This text file is too large. The limit is 4 MB.',
      kind: 'too_large',
    });
  });
});

describe('extracted text limit', () => {
  it('refuses a document with more than 300,000 characters of text before it is read', async () => {
    expect(MAX_POLICY_CHARS).toBe(300_000);
    const res = await ingestPolicyDocument({ name: 'long.txt', bytes: new TextEncoder().encode('a'.repeat(MAX_POLICY_CHARS + 1)) });
    expect(res).toEqual({
      ok: false,
      error: 'This document has too much text to read. The limit is 300,000 characters, far more than a policy needs. Upload the policy on its own.',
      kind: 'too_large',
    });
  });

  it('reads a document of exactly 300,000 characters', async () => {
    const res = await ingestPolicyDocument({ name: 'long.txt', bytes: new TextEncoder().encode('a'.repeat(MAX_POLICY_CHARS)) });
    expect(res.ok).toBe(true);
  });
});
