/**
 * Investor Discovery Platform — sample data (future-vision demo).
 *
 * Every profile below is FICTIONAL sample data for demonstration only.
 * It does NOT describe real businesses, real people, real investors or
 * real investment recommendations, and it makes no claims about real
 * institutions, certifications or ratings.
 *
 * Text shown to users is stored as { en, ar }; sector, classification and
 * city are keys translated through the `investor.*` i18n namespace.
 *
 * Future backend replacement:
 *   GET /api/v1/investor-discovery/profiles → replace MOCK_PROFILES.
 */

import { formatMoney, formatNumber } from "@/lib/format";

export type Localized = { en: string; ar: string };

/** Pick the string for the current UI language. */
export const loc = (v: Localized, lang: string | undefined): string =>
  lang?.startsWith("ar") ? v.ar : v.en;

export type ProfileType = "enterprise" | "individual";
export type SectorKey =
  | "retail"
  | "food"
  | "manufacturing"
  | "services"
  | "professional"
  | "agriculture"
  | "crafts"
  | "other";
export type ClassificationKey = "micro" | "small" | "medium";
export type CityKey = "amman" | "irbid" | "zarqa" | "aqaba" | "madaba" | "salt" | "karak" | "jerash";

export interface InvestorProfile {
  id: string;
  type: ProfileType;
  /** Fictional business / person name (kept in English). */
  name: string;
  sector: SectorKey;
  classification: ClassificationKey;
  city: CityKey;
  description: Localized;
  fundingGoal: Localized;
  fundingMin: number; // JOD
  fundingMax: number; // JOD
  fintwinScore: number;         // 0-100
  financialHealthScore: number; // 0-100
  greenScore: number;           // 0-100
  growthReadinessScore: number; // 0-100
  ranking: number;              // computed by computeRanking()
  verified: boolean;
  yearsOperating: number;
  lastUpdated: string; // YYYY-MM
  sustainabilityHighlights: Localized[];
  investmentHighlights: Localized[];
}

/** "250,000 – 500,000 JOD" / "250,000 – 500,000 أ.د" */
export function formatFundingRange(p: Pick<InvestorProfile, "fundingMin" | "fundingMax">): string {
  return `${formatNumber(p.fundingMin)} – ${formatMoney(p.fundingMax)}`;
}

/** Ranking formula: FT×0.40 + FH×0.30 + Green×0.20 + Growth×0.10 */
export function computeRanking(p: Omit<InvestorProfile, "ranking">): number {
  return (
    p.fintwinScore * 0.4 +
    p.financialHealthScore * 0.3 +
    p.greenScore * 0.2 +
    p.growthReadinessScore * 0.1
  );
}

export type StandoutReason =
  | { key: "green" | "financial" | "growth" | "topRanked" | "verified" | "solid" }
  | { key: "trackRecord"; count: number };

/** "Why this profile stands out" — derived from the sample scores only (no AI). Render via t(`investor.standout.${key}`). */
export function generateStandoutReasons(p: InvestorProfile): StandoutReason[] {
  const reasons: StandoutReason[] = [];
  if (p.greenScore >= 80)           reasons.push({ key: "green" });
  if (p.financialHealthScore >= 80) reasons.push({ key: "financial" });
  if (p.growthReadinessScore >= 80) reasons.push({ key: "growth" });
  if (p.fintwinScore >= 85)         reasons.push({ key: "topRanked" });
  if (p.verified)                   reasons.push({ key: "verified" });
  if (p.yearsOperating >= 5)        reasons.push({ key: "trackRecord", count: p.yearsOperating });
  return reasons.length > 0 ? reasons : [{ key: "solid" }];
}

// ─── Raw sample profiles (ranking injected below) ─────────────────────────────

const RAW: Omit<InvestorProfile, "ranking">[] = [
  // ── Enterprises ─────────────────────────────────────────────────────────────
  {
    id: "ent-01",
    type: "enterprise",
    name: "Jordan Green Energy Solutions",
    sector: "services",
    classification: "medium",
    city: "amman",
    description: {
      en: "A clean-energy integrator offering solar installation, energy audits and efficiency consulting for commercial and industrial clients across Jordan.",
      ar: "شركة متخصصة في حلول الطاقة النظيفة تقدم تركيب أنظمة الطاقة الشمسية وتدقيق استهلاك الطاقة واستشارات الكفاءة للعملاء التجاريين والصناعيين في أنحاء الأردن.",
    },
    fundingGoal: { en: "Growth capital", ar: "تمويل للنمو" },
    fundingMin: 250000,
    fundingMax: 500000,
    fintwinScore: 90,
    financialHealthScore: 88,
    greenScore: 85,
    growthReadinessScore: 82,
    verified: true,
    yearsOperating: 8,
    lastUpdated: "2026-07",
    sustainabilityHighlights: [
      { en: "Solar systems installed for 140+ commercial clients", ar: "تركيب أنظمة طاقة شمسية لأكثر من 140 عميلًا تجاريًا" },
      { en: "Documented environmental management practices", ar: "ممارسات موثقة لإدارة الأثر البيئي" },
      { en: "Vehicle fleet fully converted to hybrids", ar: "تحويل أسطول المركبات بالكامل إلى مركبات هجينة" },
    ],
    investmentHighlights: [
      { en: "Revenue grew 38% a year for three years in a row", ar: "نمو الإيرادات بنسبة 38% سنويًا لثلاث سنوات متتالية" },
      { en: "Multi-year service contracts with large clients", ar: "عقود خدمة متعددة السنوات مع عملاء كبار" },
      { en: "Scalable service model with a low added cost per new client", ar: "نموذج خدمة قابل للتوسع بتكلفة إضافية منخفضة لكل عميل جديد" },
    ],
  },
  {
    id: "ent-02",
    type: "enterprise",
    name: "Petra Digital Solutions",
    sector: "professional",
    classification: "small",
    city: "amman",
    description: {
      en: "A boutique software house specialising in ERP integrations, e-commerce platforms and digital transformation projects for Jordanian SMEs.",
      ar: "شركة برمجيات متخصصة في ربط أنظمة تخطيط موارد المؤسسات ومنصات التجارة الإلكترونية ومشاريع التحول الرقمي للمنشآت الصغيرة والمتوسطة في الأردن.",
    },
    fundingGoal: { en: "Equity investment", ar: "استثمار مقابل حصة في الملكية" },
    fundingMin: 100000,
    fundingMax: 250000,
    fintwinScore: 87,
    financialHealthScore: 84,
    greenScore: 72,
    growthReadinessScore: 90,
    verified: true,
    yearsOperating: 6,
    lastUpdated: "2026-07",
    sustainabilityHighlights: [
      { en: "Paperless office since 2023", ar: "مكتب بلا ورق منذ عام 2023" },
      { en: "Fully remote-capable team — low commuting footprint", ar: "فريق قادر على العمل عن بُعد بالكامل، ما يقلل أثر التنقل" },
      { en: "Hosting with a provider that uses renewable energy", ar: "استضافة لدى مزود يعتمد على الطاقة المتجددة" },
    ],
    investmentHighlights: [
      { en: "Recurring revenue from 60+ subscription clients", ar: "إيرادات متكررة من أكثر من 60 عميلًا باشتراك" },
      { en: "In-house ERP connector product", ar: "منتج داخلي لربط أنظمة تخطيط موارد المؤسسات" },
      { en: "Shortlisted for a regional digital-inclusion programme", ar: "ضمن القائمة القصيرة لبرنامج إقليمي للشمول الرقمي" },
    ],
  },
  {
    id: "ent-03",
    type: "enterprise",
    name: "Sama Technology Park",
    sector: "services",
    classification: "medium",
    city: "amman",
    description: {
      en: "A co-working space and technology incubator offering affordable workspace, mentoring and early-stage support to tech startups.",
      ar: "مساحة عمل مشتركة وحاضنة تقنية توفر مكاتب بأسعار مناسبة وإرشادًا ودعمًا للشركات التقنية الناشئة في مراحلها الأولى.",
    },
    fundingGoal: { en: "Expansion capital", ar: "تمويل للتوسع" },
    fundingMin: 300000,
    fundingMax: 600000,
    fintwinScore: 85,
    financialHealthScore: 82,
    greenScore: 78,
    growthReadinessScore: 88,
    verified: true,
    yearsOperating: 5,
    lastUpdated: "2026-06",
    sustainabilityHighlights: [
      { en: "Energy-efficient building fit-out", ar: "تجهيز المبنى وفق معايير كفاءة الطاقة" },
      { en: "Solar canopy covering 40% of electricity needs", ar: "مظلات شمسية تغطي 40% من احتياجات الكهرباء" },
      { en: "No single-use plastics policy", ar: "سياسة لمنع البلاستيك أحادي الاستخدام" },
    ],
    investmentHighlights: [
      { en: "95% occupancy since early 2025", ar: "نسبة إشغال 95% منذ بداية عام 2025" },
      { en: "Startups from its programmes have raised over 2,000,000 JOD in total", ar: "جمعت الشركات الناشئة من برامجها أكثر من 2,000,000 أ.د" },
      { en: "Partnership agreements with two international accelerators", ar: "اتفاقيات شراكة مع مسرّعتي أعمال دوليتين" },
    ],
  },
  {
    id: "ent-04",
    type: "enterprise",
    name: "Al-Noor Organic Farms",
    sector: "agriculture",
    classification: "micro",
    city: "madaba",
    description: {
      en: "An organic produce cooperative supplying supermarkets and hotels in Amman with locally grown vegetables and herbs.",
      ar: "جمعية تعاونية للمنتجات العضوية تزوّد المتاجر الكبرى والفنادق في عمّان بالخضار والأعشاب المزروعة محليًا.",
    },
    fundingGoal: { en: "Working capital", ar: "رأس مال عامل" },
    fundingMin: 30000,
    fundingMax: 80000,
    fintwinScore: 82,
    financialHealthScore: 78,
    greenScore: 91,
    growthReadinessScore: 75,
    verified: true,
    yearsOperating: 9,
    lastUpdated: "2026-07",
    sustainabilityHighlights: [
      { en: "Organic farming practices", ar: "ممارسات زراعة عضوية" },
      { en: "Rain-fed irrigation supported by solar water pumps", ar: "ري بمياه الأمطار مدعوم بمضخات مياه تعمل بالطاقة الشمسية" },
      { en: "No synthetic pesticides used", ar: "لا تُستخدم مبيدات صناعية" },
    ],
    investmentHighlights: [
      { en: "Long-term supply contracts with two hotel groups", ar: "عقود توريد طويلة الأجل مع مجموعتين فندقيتين" },
      { en: "Direct-to-consumer subscription box launched in 2026", ar: "إطلاق صندوق اشتراك يصل مباشرة إلى المستهلك في عام 2026" },
      { en: "Surplus production exported to Gulf markets", ar: "تصدير فائض الإنتاج إلى أسواق الخليج" },
    ],
  },
  {
    id: "ent-05",
    type: "enterprise",
    name: "Yaqeen Financial Advisory",
    sector: "professional",
    classification: "medium",
    city: "amman",
    description: {
      en: "A financial advisory and restructuring firm helping mid-sized Jordanian companies with funding preparation, compliance and strategic planning.",
      ar: "شركة استشارات مالية وإعادة هيكلة تساعد الشركات الأردنية المتوسطة في التحضير للتمويل والامتثال والتخطيط الاستراتيجي.",
    },
    fundingGoal: { en: "Equity partnership", ar: "شراكة في رأس المال" },
    fundingMin: 150000,
    fundingMax: 350000,
    fintwinScore: 84,
    financialHealthScore: 86,
    greenScore: 68,
    growthReadinessScore: 79,
    verified: true,
    yearsOperating: 11,
    lastUpdated: "2026-05",
    sustainabilityHighlights: [
      { en: "Environmental, social and governance reporting in all client work", ar: "إعداد تقارير بيئية واجتماعية وحوكمة في جميع أعمال العملاء" },
      { en: "Green-finance advisory unit launched in 2025", ar: "إطلاق وحدة استشارات للتمويل الأخضر في عام 2025" },
    ],
    investmentHighlights: [
      { en: "Advised on transactions worth over 180,000,000 JOD", ar: "قدمت استشارات في صفقات تتجاوز قيمتها 180,000,000 أ.د" },
      { en: "Ongoing engagements with two large companies", ar: "تعاقدات مستمرة مع شركتين كبيرتين" },
      { en: "Planning regional expansion", ar: "تخطط للتوسع إقليميًا" },
    ],
  },
  {
    id: "ent-06",
    type: "enterprise",
    name: "Al-Baraka Bakeries Network",
    sector: "food",
    classification: "small",
    city: "irbid",
    description: {
      en: "A regional bakery chain with eight outlets in northern Jordan, known for artisan bread and pastries made with locally sourced grain.",
      ar: "سلسلة مخابز إقليمية تضم ثمانية فروع في شمال الأردن، تشتهر بالخبز والمعجنات الحرفية المصنوعة من حبوب محلية.",
    },
    fundingGoal: { en: "Franchise expansion capital", ar: "تمويل التوسع عبر الامتياز التجاري" },
    fundingMin: 80000,
    fundingMax: 180000,
    fintwinScore: 80,
    financialHealthScore: 79,
    greenScore: 76,
    growthReadinessScore: 78,
    verified: true,
    yearsOperating: 7,
    lastUpdated: "2026-06",
    sustainabilityHighlights: [
      { en: "Wood-fired ovens using sustainably sourced fuel", ar: "أفران حطب تستخدم وقودًا من مصادر مستدامة" },
      { en: "Food-waste composting programme", ar: "برنامج لتحويل بقايا الطعام إلى سماد" },
      { en: "Local grain sourcing cuts supply-chain transport by 60%", ar: "شراء الحبوب محليًا يقلل النقل في سلسلة التوريد بنسبة 60%" },
    ],
    investmentHighlights: [
      { en: "Revenue at existing outlets grows about 15% a year", ar: "نمو إيرادات الفروع القائمة بنحو 15% سنويًا" },
      { en: "Franchise model tested in three cities", ar: "نموذج امتياز مجرّب في ثلاث مدن" },
      { en: "Own-brand product line entering two supermarket chains", ar: "خط منتجات بعلامة خاصة يدخل سلسلتين من المتاجر الكبرى" },
    ],
  },
  {
    id: "ent-07",
    type: "enterprise",
    name: "Al-Madina Supermarket Group",
    sector: "retail",
    classification: "small",
    city: "amman",
    description: {
      en: "A five-branch supermarket group in West Amman offering everyday groceries with a focus on Jordanian produce and competitive prices.",
      ar: "مجموعة متاجر تضم خمسة فروع في غرب عمّان، تقدم المواد الغذائية اليومية مع التركيز على المنتجات الأردنية والأسعار المنافسة.",
    },
    fundingGoal: { en: "New branch financing", ar: "تمويل فرع جديد" },
    fundingMin: 120000,
    fundingMax: 280000,
    fintwinScore: 78,
    financialHealthScore: 81,
    greenScore: 65,
    growthReadinessScore: 76,
    verified: true,
    yearsOperating: 12,
    lastUpdated: "2026-07",
    sustainabilityHighlights: [
      { en: "LED lighting in all branches", ar: "إضاءة LED في جميع الفروع" },
      { en: "Preference for local Jordanian suppliers", ar: "أولوية للموردين المحليين في الأردن" },
      { en: "Phasing out plastic carrier bags", ar: "التخلص التدريجي من الأكياس البلاستيكية" },
    ],
    investmentHighlights: [
      { en: "Loyal customer base built over 12 years", ar: "قاعدة عملاء وفية بُنيت على مدى 12 عامًا" },
      { en: "Tested method for choosing new branch locations", ar: "منهجية مجرّبة لاختيار مواقع الفروع الجديدة" },
      { en: "Own-brand product line with a 22% higher margin", ar: "خط منتجات بعلامة خاصة بهامش ربح أعلى بنسبة 22%" },
    ],
  },
  {
    id: "ent-08",
    type: "enterprise",
    name: "Crafts of Wadi Rum",
    sector: "crafts",
    classification: "micro",
    city: "aqaba",
    description: {
      en: "A cooperative of Bedouin artisans producing hand-woven textiles, ceramics and silver jewellery for tourism and export markets.",
      ar: "جمعية تعاونية لحرفيين من البادية تنتج المنسوجات اليدوية والخزف والمجوهرات الفضية لأسواق السياحة والتصدير.",
    },
    fundingGoal: { en: "Working capital & export development", ar: "رأس مال عامل وتطوير التصدير" },
    fundingMin: 25000,
    fundingMax: 60000,
    fintwinScore: 76,
    financialHealthScore: 72,
    greenScore: 83,
    growthReadinessScore: 70,
    verified: true,
    yearsOperating: 14,
    lastUpdated: "2026-05",
    sustainabilityHighlights: [
      { en: "All materials sourced locally — no imported synthetic inputs", ar: "جميع المواد من مصادر محلية دون مدخلات صناعية مستوردة" },
      { en: "Cooperative structure based on fair-trade principles", ar: "هيكل تعاوني قائم على مبادئ التجارة العادلة" },
      { en: "Solar-powered workshop lighting", ar: "إضاءة الورشة بالطاقة الشمسية" },
    ],
    investmentHighlights: [
      { en: "Products stocked in four international design boutiques", ar: "منتجات معروضة في أربعة متاجر تصميم دولية" },
      { en: "Heritage-craft recognition application in progress", ar: "طلب اعتراف بالحرفة التراثية قيد الإجراء" },
      { en: "Online sales up 45% since 2024", ar: "ارتفاع المبيعات عبر الإنترنت بنسبة 45% منذ عام 2024" },
    ],
  },
  {
    id: "ent-09",
    type: "enterprise",
    name: "Al-Rasheed Textile Workshop",
    sector: "manufacturing",
    classification: "small",
    city: "zarqa",
    description: {
      en: "A garment maker supplying own-label clothing to retailers in Jordan and the Gulf, specialising in sustainable cotton blends.",
      ar: "مصنع ملابس يورّد ملابس بعلامات خاصة لتجار التجزئة في الأردن والخليج، ومتخصص في أقمشة القطن المستدامة.",
    },
    fundingGoal: { en: "Equipment upgrade financing", ar: "تمويل تحديث المعدات" },
    fundingMin: 70000,
    fundingMax: 150000,
    fintwinScore: 73,
    financialHealthScore: 75,
    greenScore: 70,
    growthReadinessScore: 73,
    verified: false,
    yearsOperating: 6,
    lastUpdated: "2026-04",
    sustainabilityHighlights: [
      { en: "Organic-cotton fabric sourcing", ar: "شراء أقمشة من القطن العضوي" },
      { en: "Water recycling system in the dyeing line", ar: "نظام لإعادة تدوير المياه في خط الصباغة" },
    ],
    investmentHighlights: [
      { en: "Export orders growing — new Gulf distributor signed", ar: "نمو طلبات التصدير وتوقيع عقد مع موزع جديد في الخليج" },
      { en: "Machine upgrade would triple output capacity", ar: "تحديث الآلات قد يرفع الطاقة الإنتاجية إلى ثلاثة أضعاف" },
      { en: "Existing contracts give 18 months of revenue visibility", ar: "العقود الحالية توفر رؤية واضحة للإيرادات لمدة 18 شهرًا" },
    ],
  },
  {
    id: "ent-10",
    type: "enterprise",
    name: "Tayyibat Kitchen",
    sector: "food",
    classification: "micro",
    city: "irbid",
    description: {
      en: "A home-style catering business delivering traditional Jordanian meals to offices and events across Irbid governorate.",
      ar: "مشروع تموين يقدم وجبات أردنية تقليدية بطابع منزلي للمكاتب والمناسبات في محافظة إربد.",
    },
    fundingGoal: { en: "Commercial kitchen fit-out", ar: "تجهيز مطبخ تجاري" },
    fundingMin: 20000,
    fundingMax: 45000,
    fintwinScore: 68,
    financialHealthScore: 65,
    greenScore: 72,
    growthReadinessScore: 71,
    verified: false,
    yearsOperating: 3,
    lastUpdated: "2026-06",
    sustainabilityHighlights: [
      { en: "Plant-based menu options available", ar: "خيارات نباتية متوفرة في القائمة" },
      { en: "Compostable packaging — no plastic", ar: "تغليف قابل للتحلل دون بلاستيك" },
    ],
    investmentHighlights: [
      { en: "Corporate contract pipeline worth 45,000 JOD a year", ar: "عقود شركات محتملة بقيمة 45,000 أ.د سنويًا" },
      { en: "Strong social-media following with organic growth", ar: "متابعة قوية على وسائل التواصل الاجتماعي ونمو طبيعي" },
    ],
  },
  {
    id: "ent-11",
    type: "enterprise",
    name: "Hejaz Transport & Logistics",
    sector: "services",
    classification: "small",
    city: "zarqa",
    description: {
      en: "A last-mile freight and logistics company serving industrial zones in Zarqa and Amman with a fleet of light commercial vehicles.",
      ar: "شركة نقل وخدمات لوجستية للتوصيل النهائي تخدم المناطق الصناعية في الزرقاء وعمّان بأسطول من المركبات التجارية الخفيفة.",
    },
    fundingGoal: { en: "Fleet electrification", ar: "تحويل الأسطول إلى مركبات كهربائية" },
    fundingMin: 90000,
    fundingMax: 200000,
    fintwinScore: 65,
    financialHealthScore: 68,
    greenScore: 58,
    growthReadinessScore: 66,
    verified: false,
    yearsOperating: 4,
    lastUpdated: "2026-03",
    sustainabilityHighlights: [
      { en: "Switching two diesel vans to electric this quarter", ar: "تحويل مركبتين تعملان بالديزل إلى الكهرباء هذا الربع" },
      { en: "Route-planning software cutting fuel use by 12%", ar: "برنامج لتخطيط المسارات يقلل استهلاك الوقود بنسبة 12%" },
    ],
    investmentHighlights: [
      { en: "Contracts with three large industrial tenants", ar: "عقود مع ثلاثة مستأجرين صناعيين كبار" },
      { en: "An electric fleet could open access to green-financing products", ar: "قد يتيح الأسطول الكهربائي الوصول إلى منتجات التمويل الأخضر" },
    ],
  },
  {
    id: "ent-12",
    type: "enterprise",
    name: "Jordan Ceramics & Tiles",
    sector: "manufacturing",
    classification: "small",
    city: "salt",
    description: {
      en: "A traditional ceramics workshop producing decorative tiles and tableware inspired by local geometric patterns, sold at home and abroad.",
      ar: "ورشة خزف تقليدية تنتج بلاطًا زخرفيًا وأدوات مائدة مستوحاة من الأنماط الهندسية المحلية، وتبيعها محليًا وللتصدير.",
    },
    fundingGoal: { en: "Production scale-up", ar: "توسيع الإنتاج" },
    fundingMin: 55000,
    fundingMax: 120000,
    fintwinScore: 63,
    financialHealthScore: 60,
    greenScore: 63,
    growthReadinessScore: 65,
    verified: false,
    yearsOperating: 10,
    lastUpdated: "2026-02",
    sustainabilityHighlights: [
      { en: "Kiln fuel switched from diesel to LPG — lower emissions", ar: "تحويل وقود الأفران من الديزل إلى الغاز المسال لتقليل الانبعاثات" },
      { en: "Clay sourced only from local quarries", ar: "الطين من محاجر محلية فقط" },
    ],
    investmentHighlights: [
      { en: "Export enquiries from European interior-design firms", ar: "استفسارات تصدير من شركات تصميم داخلي أوروبية" },
      { en: "Brand repositioning under way for the premium market", ar: "إعادة تموضع العلامة التجارية نحو السوق الراقية" },
    ],
  },

  // ── Individual entrepreneurs ────────────────────────────────────────────────
  {
    id: "ind-01",
    type: "individual",
    name: "Layla Al-Mansour",
    sector: "professional",
    classification: "micro",
    city: "amman",
    description: {
      en: "An independent management consultant specialising in organisational change and digital strategy for public-sector and non-profit clients.",
      ar: "مستشارة إدارية مستقلة متخصصة في التغيير المؤسسي والاستراتيجية الرقمية لعملاء من القطاع العام والمنظمات غير الربحية.",
    },
    fundingGoal: { en: "Practice expansion", ar: "توسيع النشاط المهني" },
    fundingMin: 15000,
    fundingMax: 40000,
    fintwinScore: 83,
    financialHealthScore: 80,
    greenScore: 73,
    growthReadinessScore: 85,
    verified: true,
    yearsOperating: 7,
    lastUpdated: "2026-07",
    sustainabilityHighlights: [
      { en: "Offsets the carbon from all business travel", ar: "تعويض انبعاثات الكربون الناتجة عن جميع رحلات العمل" },
      { en: "Paperless workflows with all clients", ar: "إجراءات عمل بلا ورق مع جميع العملاء" },
    ],
    investmentHighlights: [
      { en: "Ongoing advisory work with two international organisations", ar: "أعمال استشارية مستمرة مع منظمتين دوليتين" },
      { en: "Regularly publishes articles on management practice", ar: "تنشر بانتظام مقالات في الممارسات الإدارية" },
      { en: "First client signed in a new regional market", ar: "توقيع أول عميل في سوق إقليمي جديد" },
    ],
  },
  {
    id: "ind-02",
    type: "individual",
    name: "Khalid Bani Hani",
    sector: "agriculture",
    classification: "micro",
    city: "karak",
    description: {
      en: "A third-generation farmer using precision-agriculture methods in the southern highlands, growing heritage wheat and olive varieties for export.",
      ar: "مزارع من الجيل الثالث يستخدم أساليب الزراعة الدقيقة في المرتفعات الجنوبية، ويزرع أصنافًا تراثية من القمح والزيتون للتصدير.",
    },
    fundingGoal: { en: "Irrigation upgrade", ar: "تحديث نظام الري" },
    fundingMin: 18000,
    fundingMax: 50000,
    fintwinScore: 73,
    financialHealthScore: 70,
    greenScore: 86,
    growthReadinessScore: 72,
    verified: true,
    yearsOperating: 15,
    lastUpdated: "2026-06",
    sustainabilityHighlights: [
      { en: "Drip irrigation uses 55% less water than traditional methods", ar: "الري بالتنقيط يستهلك مياهًا أقل بنسبة 55% من الطرق التقليدية" },
      { en: "No synthetic fertilisers — biological pest control", ar: "دون أسمدة صناعية مع مكافحة حيوية للآفات" },
      { en: "Soil carbon measured every year", ar: "قياس كربون التربة سنويًا" },
    ],
    investmentHighlights: [
      { en: "Supply agreement with an olive-oil exporter", ar: "اتفاقية توريد مع شركة لتصدير زيت الزيتون" },
      { en: "Heritage wheat variety attracting premium buyers", ar: "صنف القمح التراثي يجذب مشترين بأسعار أعلى" },
      { en: "Used as a sustainable-farming demonstration site", ar: "تُستخدم المزرعة موقعًا لعرض الزراعة المستدامة" },
    ],
  },
  {
    id: "ind-03",
    type: "individual",
    name: "Nour Al-Dabbas",
    sector: "crafts",
    classification: "micro",
    city: "jerash",
    description: {
      en: "A jewellery designer and silversmith whose handmade collections blend Nabataean motifs with modern design, sold online and through galleries.",
      ar: "مصممة مجوهرات وصائغة فضة تمزج مجموعاتها اليدوية بين الزخارف النبطية والتصميم الحديث، وتُباع عبر الإنترنت ومن خلال المعارض.",
    },
    fundingGoal: { en: "Studio expansion & export development", ar: "توسيع المشغل وتطوير التصدير" },
    fundingMin: 12000,
    fundingMax: 30000,
    fintwinScore: 71,
    financialHealthScore: 68,
    greenScore: 80,
    growthReadinessScore: 76,
    verified: false,
    yearsOperating: 4,
    lastUpdated: "2026-05",
    sustainabilityHighlights: [
      { en: "Uses recycled silver", ar: "استخدام الفضة المعاد تدويرها" },
      { en: "Studio powered by rooftop solar panels", ar: "المشغل يعمل بألواح شمسية على السطح" },
      { en: "Packaging made from recycled newspaper", ar: "تغليف مصنوع من ورق صحف معاد تدويره" },
    ],
    investmentHighlights: [
      { en: "Featured in three international lifestyle magazines", ar: "ظهرت أعمالها في ثلاث مجلات دولية لأسلوب الحياة" },
      { en: "Online store revenue doubled year-on-year", ar: "تضاعفت إيرادات المتجر الإلكتروني مقارنة بالعام السابق" },
      { en: "Gallery partnership in a regional design hub under discussion", ar: "شراكة مع معرض في مركز تصميم إقليمي قيد النقاش" },
    ],
  },
  {
    id: "ind-04",
    type: "individual",
    name: "Tariq Shammout",
    sector: "food",
    classification: "micro",
    city: "aqaba",
    description: {
      en: "A chef running a waterfront seafood restaurant in Aqaba that combines responsibly sourced fish with traditional Gulf and Levantine recipes.",
      ar: "طاهٍ يدير مطعمًا للمأكولات البحرية على الواجهة البحرية في العقبة، يجمع بين أسماك من مصادر مسؤولة ووصفات خليجية وشامية تقليدية.",
    },
    fundingGoal: { en: "Venue expansion", ar: "توسيع المطعم" },
    fundingMin: 35000,
    fundingMax: 80000,
    fintwinScore: 70,
    financialHealthScore: 72,
    greenScore: 75,
    growthReadinessScore: 73,
    verified: true,
    yearsOperating: 5,
    lastUpdated: "2026-06",
    sustainabilityHighlights: [
      { en: "Seafood bought from responsible local fishers", ar: "شراء المأكولات البحرية من صيادين محليين يتبعون ممارسات مسؤولة" },
      { en: "Food-waste partnership with a local composting cooperative", ar: "شراكة مع جمعية محلية لتحويل بقايا الطعام إلى سماد" },
      { en: "Menus printed on seed paper", ar: "قوائم طعام مطبوعة على ورق يحتوي على بذور" },
    ],
    investmentHighlights: [
      { en: "Consistently high diner reviews", ar: "تقييمات مرتفعة باستمرار من الزبائن" },
      { en: "Hotel partnership guaranteeing bookings three nights a week", ar: "شراكة مع فندق تضمن حجوزات ثلاث ليالٍ أسبوعيًا" },
      { en: "Catering contract for local business events", ar: "عقد تموين لفعاليات أعمال محلية" },
    ],
  },
  {
    id: "ind-05",
    type: "individual",
    name: "Rima Al-Khatib",
    sector: "retail",
    classification: "micro",
    city: "irbid",
    description: {
      en: "A fashion entrepreneur selling ethically and locally made clothing and accessories through a boutique and a growing social-commerce channel.",
      ar: "رائدة أعمال في مجال الأزياء تبيع ملابس وإكسسوارات مصنوعة محليًا وبشكل أخلاقي عبر متجر صغير وقناة بيع متنامية على وسائل التواصل الاجتماعي.",
    },
    fundingGoal: { en: "Inventory & brand development", ar: "المخزون وتطوير العلامة التجارية" },
    fundingMin: 10000,
    fundingMax: 25000,
    fintwinScore: 67,
    financialHealthScore: 63,
    greenScore: 78,
    growthReadinessScore: 73,
    verified: false,
    yearsOperating: 3,
    lastUpdated: "2026-05",
    sustainabilityHighlights: [
      { en: "All products made locally in Jordan", ar: "جميع المنتجات مصنوعة محليًا في الأردن" },
      { en: "No fast-fashion sourcing", ar: "لا شراء من مصادر الأزياء السريعة" },
      { en: "Reusable or compostable packaging only", ar: "تغليف قابل لإعادة الاستخدام أو التحلل فقط" },
    ],
    investmentHighlights: [
      { en: "Online community of 42,000 engaged followers", ar: "مجتمع إلكتروني من 42,000 متابع متفاعل" },
      { en: "Monthly revenue growth of 8% for 12 months in a row", ar: "نمو الإيرادات الشهرية بنسبة 8% لمدة 12 شهرًا متتاليًا" },
      { en: "Exclusive collaboration with three local designers", ar: "تعاون حصري مع ثلاثة مصممين محليين" },
    ],
  },
  {
    id: "ind-06",
    type: "individual",
    name: "Basem Obeidat",
    sector: "manufacturing",
    classification: "micro",
    city: "zarqa",
    description: {
      en: "A precision-engineering specialist making custom metal parts for the automotive aftermarket and light industry.",
      ar: "مختص في الهندسة الدقيقة يصنع قطعًا معدنية حسب الطلب لسوق قطع غيار السيارات والصناعات الخفيفة.",
    },
    fundingGoal: { en: "CNC machine purchase", ar: "شراء آلة تشغيل رقمي (CNC)" },
    fundingMin: 22000,
    fundingMax: 55000,
    fintwinScore: 65,
    financialHealthScore: 66,
    greenScore: 60,
    growthReadinessScore: 68,
    verified: false,
    yearsOperating: 6,
    lastUpdated: "2026-04",
    sustainabilityHighlights: [
      { en: "All metal offcuts recycled", ar: "إعادة تدوير جميع بقايا المعادن" },
      { en: "Closed-loop coolant recycling", ar: "إعادة تدوير سائل التبريد في دورة مغلقة" },
    ],
    investmentHighlights: [
      { en: "Only local supplier for two automotive distributors", ar: "المورد المحلي الوحيد لموزعَين لقطع السيارات" },
      { en: "A new CNC machine would allow more precise parts and open export", ar: "آلة CNC جديدة تتيح قطعًا أدق وتفتح باب التصدير" },
    ],
  },
  {
    id: "ind-07",
    type: "individual",
    name: "Hana Al-Zoubi",
    sector: "services",
    classification: "micro",
    city: "amman",
    description: {
      en: "A UX/UI designer and digital-product strategist building mobile apps for healthcare and education clients.",
      ar: "مصممة تجربة وواجهة مستخدم ومخططة للمنتجات الرقمية تبني تطبيقات للهواتف لعملاء في قطاعي الصحة والتعليم.",
    },
    fundingGoal: { en: "Team expansion", ar: "توسيع الفريق" },
    fundingMin: 20000,
    fundingMax: 45000,
    fintwinScore: 73,
    financialHealthScore: 69,
    greenScore: 71,
    growthReadinessScore: 80,
    verified: true,
    yearsOperating: 5,
    lastUpdated: "2026-07",
    sustainabilityHighlights: [
      { en: "Remote-first studio — no daily commute", ar: "استوديو يعتمد العمل عن بُعد دون تنقل يومي" },
      { en: "Three of five clients are social-impact organisations", ar: "ثلاثة من كل خمسة عملاء منظمات ذات أثر اجتماعي" },
    ],
    investmentHighlights: [
      { en: "Apps used by 120,000 active users", ar: "تطبيقات يستخدمها 120,000 مستخدم نشط" },
      { en: "Pilot project with a healthcare provider in progress", ar: "مشروع تجريبي مع مقدم رعاية صحية قيد التنفيذ" },
      { en: "Received a startup-support grant in 2025", ar: "حصلت على منحة لدعم المشاريع الناشئة في عام 2025" },
    ],
  },
  {
    id: "ind-08",
    type: "individual",
    name: "Faris Al-Aqrabawi",
    sector: "professional",
    classification: "micro",
    city: "madaba",
    description: {
      en: "A heritage-tourism consultant and content creator producing itineraries, short documentaries and digital guides for international visitors to Jordan.",
      ar: "مستشار في السياحة التراثية وصانع محتوى يعدّ برامج رحلات وأفلامًا وثائقية قصيرة وأدلة رقمية للزوار الدوليين إلى الأردن.",
    },
    fundingGoal: { en: "Content production & international marketing", ar: "إنتاج المحتوى والتسويق الدولي" },
    fundingMin: 14000,
    fundingMax: 35000,
    fintwinScore: 60,
    financialHealthScore: 58,
    greenScore: 77,
    growthReadinessScore: 69,
    verified: false,
    yearsOperating: 4,
    lastUpdated: "2026-03",
    sustainabilityHighlights: [
      { en: "Itineraries designed for low-impact travel", ar: "برامج رحلات مصممة لتقليل الأثر البيئي للسفر" },
      { en: "Income shared with local guide communities", ar: "مشاركة العائدات مع مجتمعات الأدلاء المحليين" },
      { en: "Carbon offset included in every itinerary", ar: "تعويض الكربون مشمول في كل برنامج رحلة" },
    ],
    investmentHighlights: [
      { en: "Content reaches 500,000 views a month", ar: "يصل المحتوى إلى 500,000 مشاهدة شهريًا" },
      { en: "Partnership talks with a tourism organisation", ar: "محادثات شراكة مع جهة سياحية" },
      { en: "Documentary shortlisted for a regional broadcast", ar: "فيلم وثائقي ضمن القائمة القصيرة للبث الإقليمي" },
    ],
  },
];

// Inject computed ranking into every profile
export const MOCK_PROFILES: InvestorProfile[] = RAW.map((p) => ({
  ...p,
  ranking: Math.round(computeRanking(p) * 10) / 10,
})).sort((a, b) => b.ranking - a.ranking);

export const TOP_10 = MOCK_PROFILES.slice(0, 10);

export const ALL_SECTORS: SectorKey[] = [
  "retail",
  "food",
  "manufacturing",
  "services",
  "professional",
  "agriculture",
  "crafts",
  "other",
];

export const ALL_CITIES: CityKey[] = [...new Set(MOCK_PROFILES.map((p) => p.city))].sort();
export const ALL_CLASSIFICATIONS: ClassificationKey[] = ["micro", "small", "medium"];
