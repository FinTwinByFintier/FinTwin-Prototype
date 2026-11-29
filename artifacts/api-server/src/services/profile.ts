import { and, eq, inArray, sql, isNull } from 'drizzle-orm';
import {
  db, businessProfiles, connections, documents, transactions, existingLoans, consents, users, greenAssessments,
  type BusinessProfileRow,
} from '@workspace/db';
import {
  EMPTY_PROFILE, determineCategory, yearsSince, type ProfileData, type DataContext, type FieldSource,
  type FieldSourceInfo, type ConsentType, CONSENT_VERSIONS,
} from '@workspace/core';

export const PROFILE_FIELDS = [
  'isRegistered', 'registrationNumber', 'registryVerified', 'professionalLicence', 'businessName', 'businessType',
  'sector', 'capitalJod', 'registrationDate', 'employees', 'annualRevenue', 'yearsInOperation', 'sizeCategory',
  'inputMethod', 'estimateAnswers', 'monthlyRevenue', 'revenuePattern', 'lowMonthRevenue', 'materialsRate', 'rent',
  'utilities', 'otherFixed', 'avgSalary', 'cashAvailable', 'loanPayments', 'otherIncome', 'collateralAvailable',
  'collateralType', 'hasSolar', 'energyEfficiency', 'onboardingStep', 'status',
] as const satisfies readonly (keyof ProfileData)[];

/** Fields whose origin we track in field_sources. */
export const SOURCED_FIELDS = new Set<string>(PROFILE_FIELDS.filter((f) => !['onboardingStep', 'status', 'registryVerified', 'sizeCategory'].includes(f)));

export function rowToProfile(row: BusinessProfileRow | undefined): ProfileData {
  if (!row) return { ...EMPTY_PROFILE, fieldSources: {} };
  const p: Record<string, unknown> = { ...EMPTY_PROFILE };
  for (const f of PROFILE_FIELDS) p[f] = (row as Record<string, unknown>)[f] ?? (EMPTY_PROFILE as unknown as Record<string, unknown>)[f];
  p.fieldSources = (row.fieldSources as Record<string, FieldSourceInfo>) ?? {};
  return p as unknown as ProfileData;
}

export async function getProfileRow(userId: number) {
  const [row] = await db.select().from(businessProfiles).where(eq(businessProfiles.userId, userId));
  if (row) return row;
  const [created] = await db.insert(businessProfiles).values({ userId }).onConflictDoNothing().returning();
  if (created) return created;
  const [again] = await db.select().from(businessProfiles).where(eq(businessProfiles.userId, userId));
  return again;
}

export async function getProfile(userId: number): Promise<ProfileData> {
  return rowToProfile(await getProfileRow(userId));
}

/** Server-side derived values: years from registration date, size category. */
export function deriveFields(p: ProfileData): Partial<ProfileData> {
  const out: Partial<ProfileData> = {};
  if (p.registrationDate) out.yearsInOperation = yearsSince(p.registrationDate);
  if (p.employees != null && p.annualRevenue != null) out.sizeCategory = determineCategory(p.employees, p.annualRevenue).category;
  return out;
}

/**
 * Save profile changes. A field's source changes only when its value changes,
 * so confirming a registry-filled value keeps the "registry_demo" tag.
 */
export async function saveProfile(
  userId: number,
  updates: Partial<ProfileData>,
  source: FieldSource = 'entered',
  opts: { perFieldSource?: Record<string, FieldSourceInfo> } = {},
): Promise<ProfileData> {
  const current = await getProfile(userId);
  const fieldSources: Record<string, FieldSourceInfo> = { ...current.fieldSources };
  const next: ProfileData = { ...current };
  for (const [k, v] of Object.entries(updates)) {
    if (!(PROFILE_FIELDS as readonly string[]).includes(k)) continue;
    const before = (current as unknown as Record<string, unknown>)[k];
    (next as unknown as Record<string, unknown>)[k] = v;
    if (!SOURCED_FIELDS.has(k)) continue;
    const changed = JSON.stringify(before) !== JSON.stringify(v);
    if (v == null) delete fieldSources[k];
    else if (opts.perFieldSource?.[k]) fieldSources[k] = opts.perFieldSource[k];
    else if (changed || !fieldSources[k]) fieldSources[k] = { source };
  }
  Object.assign(next, deriveFields(next));
  if (next.registrationDate && fieldSources.registrationDate) fieldSources.yearsInOperation = { source: fieldSources.registrationDate.source };
  next.fieldSources = fieldSources;

  const values: Record<string, unknown> = {};
  for (const f of PROFILE_FIELDS) values[f] = (next as unknown as Record<string, unknown>)[f];
  values.fieldSources = fieldSources;
  await getProfileRow(userId);
  await db.update(businessProfiles).set(values as Partial<BusinessProfileRow>).where(eq(businessProfiles.userId, userId));
  return next;
}

const PROTECTED_SOURCES: FieldSource[] = ['entered', 'estimated', 'document'];

/**
 * Pre-fill values from a connected source, without overwriting anything the
 * user typed, estimated or confirmed from a document.
 */
export async function suggestProfileValues(userId: number, values: Partial<ProfileData>, source: FieldSource) {
  const p = await getProfile(userId);
  const apply: Partial<ProfileData> = {};
  const per: Record<string, FieldSourceInfo> = {};
  for (const [k, v] of Object.entries(values)) {
    const cur = (p as unknown as Record<string, unknown>)[k];
    const curSrc = p.fieldSources[k]?.source;
    if (cur == null || (curSrc && !PROTECTED_SOURCES.includes(curSrc))) {
      (apply as Record<string, unknown>)[k] = v;
      per[k] = { source };
    }
  }
  if (Object.keys(apply).length) await saveProfile(userId, apply, source, { perFieldSource: per });
}

/** Clear every value that came from the given source (returns it to manual entry). */
export async function clearFieldsFromSource(userId: number, source: FieldSource, documentId?: number) {
  const p = await getProfile(userId);
  const clear: Partial<ProfileData> = {};
  for (const [k, info] of Object.entries(p.fieldSources)) {
    if (info.source !== source) continue;
    if (documentId != null && info.documentId !== documentId) continue;
    (clear as Record<string, unknown>)[k] = null;
  }
  if (Object.keys(clear).length) await saveProfile(userId, clear);
}

export async function dataContext(userId: number): Promise<DataContext> {
  const conns = await db.select({ source: connections.source }).from(connections).where(eq(connections.userId, userId));
  const docs = await db.select({ documentType: documents.documentType, status: documents.status }).from(documents).where(eq(documents.userId, userId));
  const [{ months }] = await db
    .select({ months: sql<number>`count(distinct to_char(${transactions.date}::date, 'YYYY-MM'))::int` })
    .from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.source, 'bank_demo')));
  const [green] = await db.select({ id: greenAssessments.id }).from(greenAssessments).where(eq(greenAssessments.userId, userId));
  const has = (s: string) => conns.some((c) => c.source === s);
  const reviewed = (t: string) => docs.some((d) => d.documentType === t && (d.status === 'extracted' || d.status === 'applied'));
  return {
    openBankingConnected: has('open_banking'),
    jofotaraConnected: has('jofotara'),
    posConnected: has('pos'),
    documentsUploaded: docs.length,
    bankTransactionMonths: months ?? 0,
    bankStatementUploaded: reviewed('bank_statement'),
    financialStatementsUploaded: reviewed('financial_statement'),
    greenAssessmentDone: !!green,
  };
}

/** Sum of existing-loan installments → profile loan payments (source of the largest contributor). */
export async function syncLoanPayments(userId: number) {
  const loans = await db.select().from(existingLoans).where(eq(existingLoans.userId, userId));
  const bank = loans.filter((l) => l.source === 'bank_demo').reduce((s, l) => s + Number(l.monthlyPayment), 0);
  if (bank > 0) await suggestProfileValues(userId, { loanPayments: Math.round(bank * 1000) / 1000 }, 'bank_demo');
}

export async function activeConsent(userId: number, type: ConsentType) {
  const [c] = await db.select().from(consents)
    .where(and(eq(consents.userId, userId), eq(consents.type, type), isNull(consents.revokedAt)));
  return c ?? null;
}

export async function grantConsent(userId: number, type: ConsentType) {
  const existing = await activeConsent(userId, type);
  if (existing) return existing;
  const [c] = await db.insert(consents).values({ userId, type, version: CONSENT_VERSIONS[type] }).returning();
  return c;
}

export async function getUser(userId: number) {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  return u ?? null;
}

export function publicUser(u: typeof users.$inferSelect) {
  return {
    id: u.id, email: u.email, name: u.name, language: u.language, plan: u.plan, subscriptionStatus: u.subscriptionStatus,
    renewalDate: u.renewalDate, tourCompleted: u.tourCompleted, isDemo: u.isDemo, createdAt: u.createdAt,
  };
}

export { inArray };
