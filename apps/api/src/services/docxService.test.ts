import { splitClauses } from '@civic/core';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { extractDocxText, hasZipSignature, htmlToMarkdown, MAX_DOCX_BYTES, MAX_DOCX_UNZIPPED_BYTES } from './docxService.js';

/** Standard IEEE 802.3 CRC32 for building minimal in-memory stored ZIP (.docx) fixtures. */
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc ^= data[i]!;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Builds a valid uncompressed ZIP archive from UTF-8 file entries. */
function buildStoredZip(files: Record<string, string>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBytes = encoder.encode(name);
    const dataBytes = encoder.encode(content);
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // stored (no compression)
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(dataBytes, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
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

  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

/** Creates a valid minimal OOXML .docx archive containing the provided word/document.xml body content. */
function makeDocx(bodyXml: string): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style>
</w:styles>`;

  const numbering = `<?xml version="1.0" encoding="UTF-8"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="2">
    <w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num>
</w:numbering>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`;

  return buildStoredZip({
    '[Content_Types].xml': contentTypes,
    '_rels/.rels': rootRels,
    'word/_rels/document.xml.rels': docRels,
    'word/styles.xml': styles,
    'word/numbering.xml': numbering,
    'word/document.xml': documentXml,
  });
}

/** Builds the same .docx as makeDocx, compressed the way Word saves it (DEFLATE) instead of stored. */
async function makeDeflatedDocx(bodyXml: string): Promise<Uint8Array> {
  const stored = await JSZip.loadAsync(makeDocx(bodyXml));
  return stored.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

describe('docxService', () => {
  it('converts a real .docx with headings, numbered/unordered lists, and a table into structured Markdown', async () => {
    const docx = makeDocx(`
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Garis Panduan Bantuan Tunai 2026</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Bahagian A: Kelayakan &amp; Syarat</w:t></w:r></w:p>
      <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Warganegara Malaysia yang menetap di Sarawak.</w:t></w:r></w:p>
      <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Pendapatan kasar isi rumah &lt;= RM5,000 sebulan.</w:t></w:r></w:p>
      <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr><w:r><w:t>Salinan MyKad pemohon</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Jadual 1: Kadar Bantuan</w:t></w:r></w:p>
      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Kategori</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Had Pendapatan</w:t></w:r></w:p></w:tc>
          <w:tc><w:r><w:t>Kadar</w:t></w:r></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Isi Rumah</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>RM5,000</w:t></w:r></w:p><w:p><w:r><w:t>atau kurang</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>RM1,100</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `);

    expect(hasZipSignature(docx)).toBe(true);
    const res = await extractDocxText(docx);
    if (!res.ok) throw new Error(res.error);
    const md = res.data.pages[0]!;

    expect(md).toContain('# Garis Panduan Bantuan Tunai 2026');
    expect(md).toContain('## Bahagian A: Kelayakan & Syarat');
    expect(md).toContain('1. Warganegara Malaysia yang menetap di Sarawak.');
    expect(md).toContain('2. Pendapatan kasar isi rumah <= RM5,000 sebulan.');
    expect(md).toContain('- Salinan MyKad pemohon');
    expect(md).toContain('| Kategori | Had Pendapatan | Kadar |');
    expect(md).toContain('| --- | --- | --- |');
    expect(md).toContain('| Isi Rumah | RM5,000 atau kurang | RM1,100 |');

    // Verify clean integration with @civic/core splitClauses
    const clauses = splitClauses(res.data.pages);
    expect(clauses.some((c) => c.id === '1')).toBe(true);
    expect(clauses.some((c) => c.id === '2')).toBe(true);
    expect(clauses.some((c) => c.id === 'Jadual 1' && c.text.includes('| Isi Rumah | RM5,000 atau kurang | RM1,100 |'))).toBe(true);
  });

  it('decodes HTML entities and normalizes multi-line cells cleanly in htmlToMarkdown', () => {
    const md = htmlToMarkdown(
      '<h1>Title &amp; Scope</h1><p>&quot;Aid&quot; &#39;2026&#39;&nbsp;&#8212; &lt;RM5,000&gt;</p>' +
      '<table><tr><th>Col A</th><th>Col B</th></tr><tr><td>Line 1<br/>Line 2</td><td>A | B</td></tr></table>',
    );
    expect(md).toContain('# Title & Scope');
    expect(md).toContain('"Aid" \'2026\' — <RM5,000>');
    expect(md).toContain('| Line 1 Line 2 | A \\| B |');
  });

  it('rejects a non-ZIP file with invalid_docx', async () => {
    const res = await extractDocxText(new TextEncoder().encode('Not a docx archive at all'));
    expect(res).toMatchObject({ ok: false, kind: 'invalid_docx' });
  });

  it('rejects a corrupt ZIP archive with invalid_docx', async () => {
    const badZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff, 0xff, 0x00, 0x00]);
    const res = await extractDocxText(badZip);
    expect(res).toMatchObject({ ok: false, kind: 'invalid_docx' });
  });

  it('rejects a .docx larger than 4 MB with too_large', async () => {
    expect(MAX_DOCX_BYTES).toBe(4 * 1024 * 1024);
    const big = new Uint8Array(MAX_DOCX_BYTES + 1);
    big.set([0x50, 0x4b, 0x03, 0x04]);
    const res = await extractDocxText(big);
    expect(res).toEqual({ ok: false, error: 'This document is too large. The limit is 4 MB.', kind: 'too_large' });
  });

  it('reads a compressed .docx the way Word saves it', async () => {
    const docx = await makeDeflatedDocx('<w:p><w:r><w:t>Warganegara Malaysia yang menetap di Sarawak layak memohon bantuan ini.</w:t></w:r></w:p>');
    const res = await extractDocxText(docx);
    expect(res.ok && res.data.pages[0]).toContain('Warganegara Malaysia yang menetap di Sarawak');
  });

  it('refuses a small .docx that unzips to more than 40 MB (a zip bomb) before reading it', async () => {
    expect(MAX_DOCX_UNZIPPED_BYTES).toBe(40 * 1024 * 1024);
    const bomb = await makeDeflatedDocx(`<w:p><w:r><w:t>${'a'.repeat(MAX_DOCX_UNZIPPED_BYTES)}</w:t></w:r></w:p>`);
    expect(bomb.byteLength).toBeLessThan(MAX_DOCX_BYTES);
    const res = await extractDocxText(bomb);
    expect(res).toEqual({
      ok: false,
      error: 'This Word document unpacks to too much data to read. Upload the policy on its own, or save it as a PDF.',
      kind: 'too_large',
    });
  }, 30_000);

  it('rejects an empty or near-empty .docx with empty_document', async () => {
    const emptyDocx = makeDocx('<w:p><w:r><w:t>Short text</w:t></w:r></w:p>');
    const res = await extractDocxText(emptyDocx);
    expect(res).toMatchObject({ ok: false, kind: 'empty_document' });
  });
});
