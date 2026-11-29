import { Router, type IRouter } from 'express';
import { UpdateProfileBody, RegistryLookupBody, ClassifyBody, EstimateBody } from '@workspace/api-zod';
import {
  determineCategory, estimateSales, registryLookup, monthlyBreakdown, leftoverWhy, reviewWarnings,
  REGISTRY_DEMO_FIRST, REGISTRY_DEMO_LAST, type FieldSourceInfo, type ProfileData,
} from '@workspace/core';
import { ah, HttpError, parse, requireAuth, uid } from '../lib/http';
import { activeConsent, getProfile, saveProfile } from '../services/profile';

const router: IRouter = Router();
router.use(['/profile', '/registry', '/classification', '/estimate'], requireAuth);

/** Profile plus everything the onboarding review needs, computed on the server. */
export function profileView(p: ProfileData) {
  const b = monthlyBreakdown(p);
  return {
    profile: p,
    classification: p.employees != null && p.annualRevenue != null ? determineCategory(p.employees, p.annualRevenue) : null,
    monthly: b,
    leftoverWhy: leftoverWhy(b),
    warnings: reviewWarnings(p, b),
  };
}

router.get('/profile', ah(async (req, res) => {
  res.json(profileView(await getProfile(uid(req))));
}));

router.put('/profile', ah(async (req, res) => {
  const body = parse(UpdateProfileBody.strict(), req.body);
  const { estimatedFields = [], ...updates } = body;
  if (updates.registrationDate && !/^\d{4}-\d{2}-\d{2}$/.test(updates.registrationDate)) {
    throw new HttpError(400, 'validation_error', 'registrationDate must be YYYY-MM-DD');
  }
  const userId = uid(req);
  const current = await getProfile(userId);
  // A changed registration number is no longer verified until looked up again.
  const patch: Partial<ProfileData> = { ...(updates as Partial<ProfileData>) };
  if (updates.registrationNumber !== undefined && updates.registrationNumber !== current.registrationNumber) patch.registryVerified = false;
  if (updates.isRegistered === false) { patch.registrationNumber = null; patch.registryVerified = false; }
  // Never move the saved step backwards (resume where the user left off).
  if (patch.onboardingStep != null && current.status === 'confirmed') delete patch.onboardingStep;
  const per: Record<string, FieldSourceInfo> = {};
  for (const f of estimatedFields) per[f] = { source: 'estimated' };
  const saved = await saveProfile(userId, patch, 'entered', { perFieldSource: per });
  res.json(profileView(saved));
}));

router.post('/registry/lookup', ah(async (req, res) => {
  const { registrationNumber } = parse(RegistryLookupBody, req.body);
  const userId = uid(req);
  // No lookup happens without the registry consent.
  if (!(await activeConsent(userId, 'registry'))) throw new HttpError(403, 'consent_required', 'Registry consent is required.');
  const rec = registryLookup(registrationNumber);
  if (!rec) {
    throw new HttpError(404, 'not_found', `No business found for this number in the demo registry (demo numbers: ${REGISTRY_DEMO_FIRST}–${REGISTRY_DEMO_LAST}).`);
  }
  const src: FieldSourceInfo = { source: 'registry_demo' };
  const saved = await saveProfile(userId, {
    isRegistered: true, registrationNumber: rec.registrationNumber, registryVerified: true,
    businessName: rec.businessName, businessType: rec.businessType, sector: rec.sector,
    capitalJod: rec.capitalJod, registrationDate: rec.registrationDate,
  }, 'registry_demo', {
    perFieldSource: { registrationNumber: { source: 'entered' }, isRegistered: { source: 'entered' }, businessName: src, businessType: src, sector: src, capitalJod: src, registrationDate: src },
  });
  res.json({ record: rec, demo: true, ...profileView(saved) });
}));

router.post('/classification', ah(async (req, res) => {
  const { employees, annualRevenue } = parse(ClassifyBody, req.body);
  res.json(determineCategory(employees, annualRevenue));
}));

router.post('/estimate', ah(async (req, res) => {
  const body = parse(EstimateBody, req.body);
  const r = estimateSales(body);
  res.json(r);
}));

export default router;
