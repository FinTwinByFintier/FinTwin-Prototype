import { eq } from 'drizzle-orm';
import { db, connections, documents } from '@workspace/db';
import {
  translate, buildInsights, monthlyBreakdown, runway, profileScores, determineCategory, fmtNumber, tMsg, type Language,
} from '@workspace/core';
import { dataContext, getProfile, getUser } from './profile';
import { createPdf, fmtDate } from './pdf';

/* Server-side PDF report (one "financial statement set") in the user's language,
   built only from saved data and backend calculations. */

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
    greenMissing: 'Complete the green assessment', greenIndicative: 'Indicative score based on your answers. It is not a certified environmental assessment.',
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
    greenMissing: 'أكمل التقييم الأخضر', greenIndicative: 'مؤشر استرشادي مبني على إجاباتك، وليس تقييمًا بيئيًا معتمدًا.',
    src: { open_banking: 'الخدمات المصرفية المفتوحة (تجريبي)', jofotara: 'جوفوترا (تجريبي)', pos: 'جهاز نقاط البيع (تجريبي)' },
  },
} as const;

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

  const { doc, line, paragraph, heading, row, ensureSpace, end } = createPdf(lang, t.title);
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
  if (d.greenAssessmentDone) {
    row(t.green, `${green.score} ${t.ofHundred}`, true);
    for (const c of green.components) if (c.contribution) row(`  ${translate(lang, `score.green.${c.id}`)}`, fmtNumber(c.contribution));
    paragraph(t.greenIndicative, 8, '#6B7280');
  } else {
    row(t.green, t.greenMissing, true);
  }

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
  return end();
}
