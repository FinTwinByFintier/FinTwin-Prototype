import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db, connections, documents } from '@workspace/db';
import {
  translate, buildInsights, monthlyBreakdown, runway, profileScores, determineCategory, fmtNumber, tMsg, type Language,
} from '@workspace/core';
import { dataContext, getProfile, getUser } from './profile';

/* Server-side PDF report in the user's language, built only from saved data
   and backend calculations. Arabic is laid out right-to-left: each line is
   split into Arabic and non-Arabic runs, placed from the right edge, and
   fontkit shapes the Arabic glyphs. */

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

const L = {
  en: {
    title: 'FinTwin financial report', generated: 'Generated', business: 'Business', name: 'Business name', type: 'Business type',
    sector: 'Sector', category: 'Size category', registration: 'Commercial registration', notRegistered: 'Not registered',
    years: 'Years in operation', monthly: 'Your monthly numbers', sales: 'Monthly sales', materials: 'Cost of materials',
    fixed: 'Fixed monthly costs', salaries: 'Salaries', loans: 'Monthly loan installments', leftover: 'Left over each month',
    cashLasts: 'Months your cash lasts', covers: 'Your cash covers your costs', cash: 'Money available now', scores: 'Scores',
    credit: 'Credit readiness score', green: 'Green score', insights: 'Insights', sources: 'Connected data', none: 'None',
    disclaimer: 'This report is generated from the information you provided and from simulated (Demo) data sources. It is not financial advice and is not an official credit report.',
    demo: 'Demo', months: 'months', jod: 'JOD', ofHundred: '/ 100', documents: 'Documents',
    src: { open_banking: 'Open banking (Demo)', jofotara: 'JoFotara (Demo)', pos: 'POS terminal (Demo)' },
  },
  ar: {
    title: 'تقرير FinTwin المالي', generated: 'تاريخ الإصدار', business: 'النشاط', name: 'اسم النشاط', type: 'نوع النشاط',
    sector: 'القطاع', category: 'فئة الحجم', registration: 'السجل التجاري', notRegistered: 'غير مسجل',
    years: 'سنوات العمل', monthly: 'أرقامك الشهرية', sales: 'المبيعات الشهرية', materials: 'تكلفة المواد',
    fixed: 'المصاريف الشهرية الثابتة', salaries: 'الرواتب', loans: 'أقساط القروض الشهرية', leftover: 'المتبقي كل شهر',
    cashLasts: 'عدد الأشهر التي يكفيها نقدك', covers: 'نقدك يغطي مصاريفك', cash: 'المبلغ المتوفر الآن', scores: 'المؤشرات',
    credit: 'مؤشر الجاهزية الائتمانية', green: 'المؤشر الأخضر', insights: 'ملاحظات', sources: 'البيانات المربوطة', none: 'لا يوجد',
    disclaimer: 'هذا التقرير مبني على المعلومات التي قدمتها وعلى مصادر بيانات تجريبية. وهو ليس نصيحة مالية وليس تقريرًا ائتمانيًا رسميًا.',
    demo: 'تجريبي', months: 'أشهر', jod: 'أ.د', ofHundred: '/ 100', documents: 'المستندات',
    src: { open_banking: 'الخدمات المصرفية المفتوحة (تجريبي)', jofotara: 'جوفوترا (تجريبي)', pos: 'جهاز نقاط البيع (تجريبي)' },
  },
} as const;

const AR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const AR_RUN = /([؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿][؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿\s.،؛:()\-–]*)/;

/** Split into runs of Arabic and non-Arabic text (logical order). */
function runs(text: string): string[] {
  return text.split(AR_RUN).filter((r) => r.length > 0);
}

const fmtDate = (d: Date, lang: Language) =>
  d.toLocaleDateString(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export async function buildReportPdf(userId: number, lang: Language): Promise<Buffer> {
  const user = await getUser(userId);
  const p = await getProfile(userId);
  const d = await dataContext(userId);
  const b = monthlyBreakdown(p);
  const rw = runway(p.cashAvailable, b.leftover);
  const { credit, green } = profileScores(p, d, b.leftover);
  const insights = p.monthlyRevenue != null ? buildInsights(p, d) : [];
  const conns = await db.select().from(connections).where(eq(connections.userId, userId));
  const docs = await db.select({ id: documents.id }).from(documents).where(eq(documents.userId, userId));
  const t = L[lang];
  const rtl = lang === 'ar';
  const money = (n: number) => `${fmtNumber(Math.round(n), 0)} ${t.jod}`;

  const dir = fontDir();
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: t.title, Author: 'FinTwin' } });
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
  const line = (text: string, opts: { font?: 'regular' | 'bold'; size?: number; color?: string; x?: number; w?: number; align?: 'start' | 'end' } = {}) => {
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
      .map((r) => r.replace(/ /g, '\u00A0'));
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
  line(t.title, { font: 'bold', size: 20 });
  line(`${t.generated}: ${fmtDate(new Date(), lang)}`, { size: 9, color: '#6B7280' });
  if (user?.isDemo) line(`[${t.demo}]`, { size: 9, color: '#B45309' });

  heading(t.business);
  row(t.name, p.businessName ?? '—');
  row(t.type, p.businessType ?? '—');
  row(t.sector, p.sector ?? '—');
  if (p.employees != null && p.annualRevenue != null) {
    const c = determineCategory(p.employees, p.annualRevenue).category;
    row(t.category, translate(lang, `classification.${c}`));
  }
  row(t.registration, p.isRegistered && p.registrationNumber ? p.registrationNumber : t.notRegistered);
  if (p.yearsInOperation != null) row(t.years, fmtNumber(p.yearsInOperation));

  heading(t.monthly);
  row(t.sales, money(b.sales));
  row(t.materials, money(b.materials));
  row(t.fixed, money(b.fixedCosts));
  row(t.salaries, money(b.salaries));
  row(t.loans, money(b.loanPayments));
  row(t.leftover, money(b.leftover), true);
  row(t.cash, money(p.cashAvailable ?? 0));
  row(t.cashLasts, rw.covers ? t.covers : `${fmtNumber(Math.floor(rw.months ?? 0), 0)} ${t.months}`);

  heading(t.scores);
  row(t.credit, `${credit.score} ${t.ofHundred}`, true);
  for (const c of credit.components) row(`  ${translate(lang, `score.credit.${c.id}`)}`, `${fmtNumber(c.score)}`);
  row(t.green, `${green.score} ${t.ofHundred}`, true);
  for (const c of green.components) if (c.contribution) row(`  ${translate(lang, `score.green.${c.id}`)}`, fmtNumber(c.contribution));

  heading(t.sources);
  if (conns.length === 0 && docs.length === 0) line(t.none);
  const bullet = rtl ? '' : '• ';
  for (const c of conns) line(`${bullet}${t.src[c.source as keyof typeof t.src] ?? c.source}`);
  if (docs.length) line(`${bullet}${t.documents}: ${docs.length}`);

  if (insights.length) {
    heading(t.insights);
    for (const i of insights) {
      ensureSpace(36);
      line(tMsg(lang, i.title), { font: 'bold', size: 10 });
      paragraph(tMsg(lang, i.body));
      doc.y += 4;
    }
  }

  doc.moveDown(1);
  paragraph(t.disclaimer, 8, '#6B7280');
  doc.end();
  return done;
}
