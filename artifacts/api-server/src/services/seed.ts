import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import {
  db, users, businessProfiles, consents, connections, documents, simulations, loanApplications, existingLoans,
  transactions, bankAccounts, greenAssessments, passwordResets, payments, usageEvents,
} from '@workspace/db';
import { DEMO_EMAIL, registryLookup, demoAccounts, type ConsentType } from '@workspace/core';
import { grantConsent, saveProfile } from './profile';
import { connectJofotara, connectOpenBanking } from './sources';

/** Password for the shared, fictional demo account (documented in SETUP.md). */
export const DEMO_PASSWORD = 'FinTwinDemo2026';

/** Fictional demo business — every value is made up for demonstration. */
const DEMO_REGISTRATION = '200006'; // "Petra Supplies LLC" in the demo registry

async function seedProfile(userId: number) {
  for (const t of ['terms', 'privacy', 'data_processing', 'registry', 'open_banking', 'jofotara'] as ConsentType[]) {
    await grantConsent(userId, t);
  }
  const rec = registryLookup(DEMO_REGISTRATION)!;
  const reg = { source: 'registry_demo' as const };
  await saveProfile(userId, {
    isRegistered: true, registrationNumber: rec.registrationNumber, registryVerified: true,
    businessName: rec.businessName, businessType: rec.businessType, sector: rec.sector,
    capitalJod: rec.capitalJod, registrationDate: rec.registrationDate,
  }, 'registry_demo', { perFieldSource: { registrationNumber: { source: 'entered' }, isRegistered: { source: 'entered' }, businessName: reg, businessType: reg, sector: reg, capitalJod: reg, registrationDate: reg } });
  await saveProfile(userId, {
    employees: 6,
    annualRevenue: 144_000,
    inputMethod: 'know',
    monthlyRevenue: 12_000,
    revenuePattern: 'seasonal',
    lowMonthRevenue: 8_500,
    materialsRate: 0.45,
    rent: 900,
    utilities: 220,
    otherFixed: 300,
    avgSalary: 450,
    cashAvailable: 9_500,
    otherIncome: 0,
    collateralAvailable: true,
    collateralType: 'Equipment',
    professionalLicence: false,
  }, 'entered');
  // Open banking: 2 of the 3 demo accounts at one demo bank.
  const accs = demoAccounts('nakheel', `user-${userId}`);
  await connectOpenBanking(userId, 'nakheel', [accs[0].externalId, accs[1].externalId]);
  await connectJofotara(userId);
  await saveProfile(userId, { onboardingStep: 9, status: 'confirmed' });
}

export async function ensureDemoUser(): Promise<number> {
  const [existing] = await db.select().from(users).where(eq(users.email, DEMO_EMAIL));
  if (existing) return existing.id;
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const [u] = await db.insert(users).values({ email: DEMO_EMAIL, passwordHash, name: 'Demo Owner', isDemo: true }).onConflictDoNothing().returning();
  if (!u) {
    const [again] = await db.select().from(users).where(eq(users.email, DEMO_EMAIL));
    return again.id;
  }
  await seedProfile(u.id);
  // Small business, no subscription yet: shows the paid buttons and lets the checkout be tried.
  await db.update(users).set({ plan: 'small', subscriptionStatus: 'none' }).where(eq(users.id, u.id));
  return u.id;
}

/** Restore the demo account to its seed state. */
export async function resetDemoData(userId: number) {
  for (const t of [usageEvents, payments, loanApplications, simulations, documents, transactions, existingLoans, bankAccounts, connections, consents, greenAssessments, passwordResets, businessProfiles]) {
    await db.delete(t).where(eq(t.userId, userId));
  }
  await db.update(users).set({
    plan: 'small', subscriptionStatus: 'none', renewalDate: null, savedCardBrand: null, savedCardLast4: null, tourCompleted: false, name: 'Demo Owner',
  }).where(eq(users.id, userId));
  await seedProfile(userId);
}
