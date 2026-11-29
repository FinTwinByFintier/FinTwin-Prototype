/* Simulated ("Demo") data sources: commercial registry, open banking,
   JoFotara, POS and document extraction. Everything here is deterministic
   (seeded from the input) so a reviewer sees the same result every time.
   None of this is real data and the UI labels it "Demo". */

import { round } from './finance';
import type { BusinessType, Sector } from './types';

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── Commercial registry (demo) ─────────────────────────────── */

const REGISTRY_BUSINESSES: Array<[string, BusinessType, Sector]> = [
  ['Al Noor Trading Co.', 'LLC', 'Retail & Trade'],
  ['Jordan Fresh Foods LLC', 'LLC', 'Food & Hospitality'],
  ['Al Baraka Services', 'Sole Proprietorship', 'Services'],
  ['Amman Craft Studio', 'Partnership', 'Crafts & Trades'],
  ['Green Valley Enterprise', 'LLC', 'Agriculture'],
  ['Petra Supplies LLC', 'LLC', 'Retail & Trade'],
  ['Zarqa Industrial Workshop LLC', 'LLC', 'Small Manufacturing'],
  ['Al-Karak Agriculture Co. LLC', 'LLC', 'Agriculture'],
  ['Irbid Medical Equipment LLC', 'LLC', 'Professional Services'],
  ['Aqaba Port Logistics', 'LLC', 'Services'],
  ['Madaba Olive Press', 'Sole Proprietorship', 'Food & Hospitality'],
  ['Salt Heritage Textiles', 'Partnership', 'Crafts & Trades'],
  ['Dead Sea Cosmetics Lab', 'LLC', 'Small Manufacturing'],
  ['Jerash Guest House', 'Sole Proprietorship', 'Food & Hospitality'],
  ['Balqa Dairy Collective', 'Partnership', 'Agriculture'],
  ['Abdali Digital Agency', 'LLC', 'Professional Services'],
  ['Rainbow Street Café Co.', 'LLC', 'Food & Hospitality'],
  ['Marka Auto Parts Trading', 'Sole Proprietorship', 'Retail & Trade'],
  ['Sweifieh Boutique Atelier', 'Sole Proprietorship', 'Crafts & Trades'],
  ['Sahab Packaging Industries', 'LLC', 'Small Manufacturing'],
];

export const REGISTRY_DEMO_FIRST = 200001;
export const REGISTRY_DEMO_LAST = REGISTRY_DEMO_FIRST + REGISTRY_BUSINESSES.length - 1;

export interface RegistryRecord {
  registrationNumber: string;
  businessName: string;
  businessType: BusinessType;
  sector: Sector;
  capitalJod: number;
  registrationDate: string;
}

/** Demo registry: numbers 200001–200020 resolve; anything else is "not found". */
export function registryLookup(registrationNumber: string): RegistryRecord | null {
  const clean = registrationNumber.trim();
  if (!/^\d+$/.test(clean)) return null;
  const n = Number(clean);
  if (n < REGISTRY_DEMO_FIRST || n > REGISTRY_DEMO_LAST) return null;
  const [businessName, businessType, sector] = REGISTRY_BUSINESSES[n - REGISTRY_DEMO_FIRST];
  const r = rng(hashString(clean));
  const capitalJod = Math.round((1000 + r() * 99000) / 500) * 500;
  const year = 2012 + Math.floor(r() * 12);
  const month = 1 + Math.floor(r() * 12);
  const day = 1 + Math.floor(r() * 28);
  return {
    registrationNumber: clean,
    businessName, businessType, sector, capitalJod,
    registrationDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

/* ── Open banking (demo) ─────────────────────────────────────── */

export interface DemoBank { id: string; name: string; nameAr: string }

/** Fictional banks — no real bank names or logos are used for the demo. */
export const DEMO_BANKS: DemoBank[] = [
  { id: 'nakheel', name: 'Al-Nakheel Bank (Demo)', nameAr: 'بنك النخيل (تجريبي)' },
  { id: 'petra', name: 'Petra Commercial Bank (Demo)', nameAr: 'بنك البتراء التجاري (تجريبي)' },
  { id: 'wadi', name: 'Wadi Rum Bank (Demo)', nameAr: 'بنك وادي رم (تجريبي)' },
];

export interface DemoAccount {
  externalId: string;
  bankId: string;
  accountName: string;
  accountType: 'current' | 'savings' | 'business';
  ibanMasked: string;
  currency: 'JOD';
  balance: number;
}

export interface DemoTransaction {
  accountExternalId: string;
  date: string; // YYYY-MM-DD
  description: string;
  counterparty: string;
  amount: number; // always positive
  direction: 'in' | 'out';
  category: 'sales' | 'materials' | 'rent' | 'utilities' | 'salaries' | 'loan' | 'other';
}

export interface DemoLoan {
  accountExternalId: string;
  lender: string;
  originalAmount: number;
  remainingAmount: number;
  monthlyPayment: number;
  endDate: string;
}

const ACCOUNT_TYPES: Array<DemoAccount['accountType']> = ['current', 'business', 'savings'];

export function demoAccounts(bankId: string, userSeed: string): DemoAccount[] {
  const r = rng(hashString(`${bankId}:${userSeed}`));
  return ACCOUNT_TYPES.map((type, i) => {
    const last4 = String(1000 + Math.floor(r() * 9000));
    return {
      externalId: `${bankId}-${hashString(userSeed).toString(36)}-${i + 1}`,
      bankId,
      accountName: type,
      accountType: type,
      ibanMasked: `JO•• •••• •••• •••• ${last4}`,
      currency: 'JOD',
      balance: round(type === 'savings' ? 2000 + r() * 8000 : 1500 + r() * 12000),
    };
  });
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Six months of transactions for one account. `monthlySales` scales the
 * sales inflows (taken from the user's own entered sales when known).
 */
export function demoTransactions(acc: DemoAccount, monthlySales: number, today: Date = new Date()): { transactions: DemoTransaction[]; loan: DemoLoan | null } {
  const r = rng(hashString(acc.externalId));
  const tx: DemoTransaction[] = [];
  const share = acc.accountType === 'current' ? 0.7 : acc.accountType === 'business' ? 0.3 : 0;
  const sales = monthlySales > 0 ? monthlySales * share : (acc.accountType === 'savings' ? 0 : 2500 + r() * 4000);
  const hasLoan = acc.accountType === 'business';
  const loanPayment = hasLoan ? Math.round((150 + r() * 350) / 5) * 5 : 0;

  for (let m = 6; m >= 1; m--) {
    const base = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - m, 1));
    const day = (dd: number) => iso(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), dd)));
    if (acc.accountType === 'savings') {
      tx.push({ accountExternalId: acc.externalId, date: day(5), description: 'Transfer to savings', counterparty: 'Own account', amount: round(100 + r() * 300), direction: 'in', category: 'other' });
      if (r() > 0.6) tx.push({ accountExternalId: acc.externalId, date: day(20), description: 'Withdrawal', counterparty: 'Own account', amount: round(50 + r() * 200), direction: 'out', category: 'other' });
      continue;
    }
    const nSales = 4 + Math.floor(r() * 4);
    for (let k = 0; k < nSales; k++) {
      const amt = round((sales / nSales) * (0.8 + r() * 0.4));
      tx.push({ accountExternalId: acc.externalId, date: day(1 + Math.floor(r() * 27)), description: 'Customer payment', counterparty: `Customer ${1 + Math.floor(r() * 12)}`, amount: amt, direction: 'in', category: 'sales' });
    }
    tx.push({ accountExternalId: acc.externalId, date: day(3), description: 'Supplier payment', counterparty: `Supplier ${1 + Math.floor(r() * 5)}`, amount: round(sales * (0.25 + r() * 0.15)), direction: 'out', category: 'materials' });
    if (acc.accountType === 'current') {
      tx.push({ accountExternalId: acc.externalId, date: day(1), description: 'Shop rent', counterparty: 'Landlord', amount: round(250 + r() * 400), direction: 'out', category: 'rent' });
      tx.push({ accountExternalId: acc.externalId, date: day(10), description: 'Electricity & water', counterparty: 'Utility company', amount: round(60 + r() * 140), direction: 'out', category: 'utilities' });
    }
    if (hasLoan) {
      tx.push({ accountExternalId: acc.externalId, date: day(15), description: 'Loan installment', counterparty: 'Bank loan', amount: loanPayment, direction: 'out', category: 'loan' });
    }
  }
  tx.sort((a, b) => b.date.localeCompare(a.date));
  const loan: DemoLoan | null = hasLoan
    ? {
        accountExternalId: acc.externalId,
        lender: 'Demo bank loan',
        originalAmount: loanPayment * 36,
        remainingAmount: loanPayment * (12 + Math.floor(r() * 18)),
        monthlyPayment: loanPayment,
        endDate: iso(new Date(Date.UTC(today.getUTCFullYear() + 2, today.getUTCMonth(), 1))),
      }
    : null;
  return { transactions: tx, loan };
}

/* ── JoFotara e-invoices (demo) ──────────────────────────────── */

export interface DemoInvoice { date: string; invoiceNumber: string; customer: string; amount: number }

export function demoInvoices(userSeed: string, monthlySales: number, today: Date = new Date()): DemoInvoice[] {
  const r = rng(hashString(`jofotara:${userSeed}`));
  const target = monthlySales > 0 ? monthlySales : 3000 + r() * 5000;
  const out: DemoInvoice[] = [];
  let seq = 1000 + Math.floor(r() * 1000);
  for (let m = 6; m >= 1; m--) {
    const base = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - m, 1));
    const n = 5 + Math.floor(r() * 6);
    for (let k = 0; k < n; k++) {
      out.push({
        date: iso(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 1 + Math.floor(r() * 27)))),
        invoiceNumber: `INV-${seq++}`,
        customer: `Customer ${1 + Math.floor(r() * 15)}`,
        amount: round((target / n) * (0.85 + r() * 0.3), 3),
      });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** POS daily batches (demo): one settlement per week for 6 months. */
export function demoPosSales(userSeed: string, monthlySales: number, today: Date = new Date()) {
  const r = rng(hashString(`pos:${userSeed}`));
  const weekly = (monthlySales > 0 ? monthlySales * 0.4 : 1000 + r() * 1500) / 4.33;
  const out: Array<{ date: string; amount: number }> = [];
  for (let w = 26; w >= 1; w--) {
    const d = new Date(today.getTime() - w * 7 * 24 * 3600 * 1000);
    out.push({ date: iso(d), amount: round(weekly * (0.8 + r() * 0.4)) });
  }
  return out.reverse();
}

/** Monthly average of amounts over the distinct months present. */
export function monthlyAverage(items: Array<{ date: string; amount: number }>): number {
  const months = new Set(items.map((i) => i.date.slice(0, 7)));
  if (months.size === 0) return 0;
  return round(items.reduce((s, i) => s + i.amount, 0) / months.size, 3);
}

/* ── Document extraction (demo) ──────────────────────────────── */

export const DOCUMENT_TYPES = ['bank_statement', 'receipt', 'registration_certificate', 'financial_statement'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export interface ExtractionField {
  key: string;
  label: string; // i18n key
  value: string | number;
  confidence: number; // 0..1
  /** profile field this value can be applied to (null = informational / creates a record) */
  profileField: string | null;
  format: 'money' | 'text' | 'date' | 'percent';
}

export interface Extraction {
  documentType: DocumentType;
  documentDate: string;
  demo: true;
  fields: ExtractionField[];
}

export function guessDocumentType(filename: string): DocumentType {
  const f = filename.toLowerCase();
  if (/statement|kashf|كشف|bank/.test(f)) return 'bank_statement';
  if (/regist|سجل|certificate|cert/.test(f)) return 'registration_certificate';
  if (/financial|annual|balance|income|ميزان|مالية/.test(f)) return 'financial_statement';
  return 'receipt';
}

export function demoExtraction(
  docSeed: string,
  documentType: DocumentType,
  ctx: { monthlySales?: number | null; registrationNumber?: string | null },
  today: Date = new Date(),
): Extraction {
  const r = rng(hashString(docSeed));
  const conf = () => round(0.72 + r() * 0.25, 2);
  const sales = ctx.monthlySales && ctx.monthlySales > 0 ? ctx.monthlySales : 3000 + r() * 6000;
  const docDate = iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 28)));
  let fields: ExtractionField[] = [];
  switch (documentType) {
    case 'bank_statement': {
      const totalIn = round(sales * (0.9 + r() * 0.2));
      const totalOut = round(totalIn * (0.7 + r() * 0.25));
      fields = [
        { key: 'closingBalance', label: 'extraction.closingBalance', value: round(1500 + r() * 9000), confidence: conf(), profileField: 'cashAvailable', format: 'money' },
        { key: 'totalIn', label: 'extraction.totalIn', value: totalIn, confidence: conf(), profileField: 'monthlyRevenue', format: 'money' },
        { key: 'totalOut', label: 'extraction.totalOut', value: totalOut, confidence: conf(), profileField: null, format: 'money' },
        { key: 'recurringPayments', label: 'extraction.recurringPayments', value: round(Math.round((100 + r() * 300) / 5) * 5), confidence: conf(), profileField: 'loanPayments', format: 'money' },
      ];
      break;
    }
    case 'receipt':
      fields = [
        { key: 'merchant', label: 'extraction.merchant', value: ['Amman Wholesale Market', 'Zarqa Packaging Supplies', 'City Hardware Store', 'Fresh Produce Co.'][Math.floor(r() * 4)], confidence: conf(), profileField: null, format: 'text' },
        { key: 'amount', label: 'extraction.amount', value: round(20 + r() * 480, 3), confidence: conf(), profileField: null, format: 'money' },
        { key: 'receiptDate', label: 'extraction.date', value: docDate, confidence: conf(), profileField: null, format: 'date' },
      ];
      break;
    case 'registration_certificate': {
      const rec = registryLookup(ctx.registrationNumber ?? '') ?? null;
      fields = [
        { key: 'registrationNumber', label: 'extraction.registrationNumber', value: rec?.registrationNumber ?? String(300000 + Math.floor(r() * 99999)), confidence: conf(), profileField: 'registrationNumber', format: 'text' },
        { key: 'capital', label: 'extraction.capital', value: rec?.capitalJod ?? Math.round((1000 + r() * 49000) / 500) * 500, confidence: conf(), profileField: 'capitalJod', format: 'money' },
        { key: 'registrationDate', label: 'extraction.registrationDate', value: rec?.registrationDate ?? `${2014 + Math.floor(r() * 9)}-0${1 + Math.floor(r() * 9)}-1${Math.floor(r() * 9)}`, confidence: conf(), profileField: 'registrationDate', format: 'date' },
      ];
      break;
    }
    case 'financial_statement': {
      const annual = round(sales * 12 * (0.9 + r() * 0.2));
      fields = [
        { key: 'annualRevenue', label: 'extraction.annualRevenue', value: annual, confidence: conf(), profileField: 'annualRevenue', format: 'money' },
        { key: 'annualExpenses', label: 'extraction.annualExpenses', value: round(annual * (0.7 + r() * 0.2)), confidence: conf(), profileField: null, format: 'money' },
      ];
      break;
    }
  }
  return { documentType, documentDate: docDate, demo: true, fields };
}
