import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import type { Language } from '@workspace/core';

/* Shared PDF layout (report and receipts). Arabic is laid out right-to-left:
   each line is split into Arabic and non-Arabic runs, placed from the right
   edge, and fontkit shapes the Arabic glyphs. */

function fontDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'assets/fonts'),
    path.resolve(process.cwd(), 'artifacts/api-server/assets/fonts'),
    path.resolve(typeof __dirname !== 'undefined' ? __dirname : '.', '../assets/fonts'),
    path.resolve(typeof __dirname !== 'undefined' ? __dirname : '.', '../../assets/fonts'),
  ];
  const hit = candidates.find((c) => fs.existsSync(path.join(c, 'IBMPlexSansArabic-Regular.ttf')));
  if (!hit) throw new Error('Report fonts not found (assets/fonts)');
  return hit;
}

const AR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const AR_RUN = /([؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿][؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿\s.،؛:()\-–]*)/;

/** Split into runs of Arabic and non-Arabic text (logical order). */
function runs(text: string): string[] {
  return text.split(AR_RUN).filter((r) => r.length > 0);
}

export const fmtDate = (d: Date, lang: Language) =>
  d.toLocaleDateString(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

type Font = 'regular' | 'bold';

/** A4 document with the brand header band and reading-direction-aware text helpers. */
export function createPdf(lang: Language, title: string) {
  const rtl = lang === 'ar';
  const dir = fontDir();
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: title, Author: 'FinTwin' } });
  doc.registerFont('regular', path.join(dir, 'IBMPlexSansArabic-Regular.ttf'));
  doc.registerFont('bold', path.join(dir, 'IBMPlexSansArabic-Bold.ttf'));
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const left = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const right = left + width;

  const ensureSpace = (h: number) => {
    if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage();
  };

  /** Draw a single line of text aligned to the reading start. */
  const line = (text: string, opts: { font?: Font; size?: number; color?: string; x?: number; w?: number; align?: 'start' | 'end' } = {}) => {
    const size = opts.size ?? 10;
    doc.font(opts.font ?? 'regular').fontSize(size).fillColor(opts.color ?? '#111827');
    const x0 = opts.x ?? left;
    const w = opts.w ?? width;
    const y = doc.y;
    if (!rtl || !AR.test(text)) {
      const align = (opts.align === 'end') !== rtl ? 'right' : 'left';
      doc.text(text, x0, y, { width: w, align, lineBreak: false });
      doc.y = y + size * 1.45;
      return;
    }
    // Non-breaking spaces stop pdfkit's word wrapper from dropping the gaps.
    // In a right-to-left line, a left-to-right run's trailing space belongs on its left.
    const parts = runs(text)
      .map((r) => (AR.test(r) ? r : r.replace(/^(.*?)(\s+)$/, '$2$1')))
      .map((r) => (AR.test(r) ? r.replace(/[()]/g, (c) => (c === '(' ? ')' : '(')) : r))
      .map((r) => r.replace(/ /g, ' '));
    const widths = parts.map((r) => doc.widthOfString(r));
    const total = widths.reduce((s, v) => s + v, 0);
    let cursor = opts.align === 'end' ? x0 + total : x0 + w; // RTL: start at the right edge
    parts.forEach((r, i) => {
      cursor -= widths[i];
      doc.text(r, cursor, y, { lineBreak: false });
    });
    doc.y = y + size * 1.45;
  };

  /** Wrap long text into lines that fit, then draw each line. */
  const paragraph = (text: string, size = 9, color = '#374151') => {
    doc.font('regular').fontSize(size);
    const words = text.split(/\s+/);
    let cur = '';
    const out: string[] = [];
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (doc.widthOfString(next) > width && cur) { out.push(cur); cur = w; } else cur = next;
    }
    if (cur) out.push(cur);
    for (const l of out) { ensureSpace(size * 1.6); line(l, { size, color }); }
  };

  const heading = (text: string) => {
    ensureSpace(40);
    doc.moveDown(0.6);
    line(text, { font: 'bold', size: 13, color: '#1f2937' });
    doc.moveTo(left, doc.y).lineTo(right, doc.y).strokeColor('#E5E7EB').lineWidth(1).stroke();
    doc.y += 6;
  };

  /** Two-column row: label at the reading start, value at the reading end. */
  const row = (label: string, value: string, bold = false) => {
    ensureSpace(18);
    const y = doc.y;
    const half = width * 0.55;
    if (rtl) {
      line(label, { x: right - half, w: half, font: bold ? 'bold' : 'regular' });
      doc.y = y;
      line(value, { x: left, w: width - half - 10, align: 'end', font: bold ? 'bold' : 'regular' });
    } else {
      line(label, { x: left, w: half, font: bold ? 'bold' : 'regular' });
      doc.y = y;
      line(value, { x: left + half, w: width - half, align: 'end', font: bold ? 'bold' : 'regular' });
    }
  };

  // Header band
  doc.rect(0, 0, doc.page.width, 8).fill('#F5C518');
  doc.y = 50;

  const end = () => { doc.end(); return done; };
  return { doc, rtl, line, paragraph, heading, row, ensureSpace, end };
}
