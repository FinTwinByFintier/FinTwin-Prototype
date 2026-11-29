/* Product configuration constants. */

/* ── Pricing (JOD). Every price on the site comes from here, via GET /api/config. ── */

export type PlanId = 'micro' | 'small' | 'medium';
export const PLAN_IDS: PlanId[] = ['micro', 'small', 'medium'];

export interface PlanConfig {
  /** Monthly subscription price. */
  monthlyJod: number;
  /** Price per set of financial statements ("Export report") beyond what is included. */
  statementSetJod: number;
  /** Price per Pro simulation beyond what is included. */
  extraSimulationJod: number;
  /**
   * Included each month. TEMPORARY values until the team confirms them.
   * `null` = unlimited and free (Micro: statement sets).
   */
  includedProSimulations: number;
  includedStatementSets: number | null;
  /** Whether the four Pro scenarios are available on this plan. */
  proScenarios: boolean;
}

export const PLANS: Record<PlanId, PlanConfig> = {
  micro: { monthlyJod: 0, statementSetJod: 0, extraSimulationJod: 0, includedProSimulations: 0, includedStatementSets: null, proScenarios: false },
  small: { monthlyJod: 9, statementSetJod: 5, extraSimulationJod: 3, includedProSimulations: 10, includedStatementSets: 1, proScenarios: true },
  medium: { monthlyJod: 25, statementSetJod: 5, extraSimulationJod: 3, includedProSimulations: 30, includedStatementSets: 2, proScenarios: true },
};

/** Bank monitoring, charged to banks per MSME per month. Config only — no business-facing screen. */
export const BANK_MONITORING_JOD_PER_MSME_MONTH = 5;

/**
 * One Pro simulation = one press of "Run" on a Pro scenario. The sliders of that
 * scenario then stay live for this many minutes without another charge.
 * TEMPORARY rule until the team confirms it.
 */
export const PRO_SIMULATION_WINDOW_MINUTES = 60;

/** A paid or included statement set can be downloaded again for this long. */
export const STATEMENT_SET_DOWNLOAD_HOURS = 24;

/** Subscription period length (demo renewals). */
export const SUBSCRIPTION_PERIOD_MONTHS = 1;

/* ── Demo checkout. No real payment is taken; only brand + last 4 are ever stored. ── */

/** The only card number the demo checkout accepts. */
export const DEMO_TEST_CARD = '4242424242424242';
/** Fixed one-time code for the demo 3-D Secure step (shown on screen). */
export const DEMO_OTP = '123456';
/** Last two digits of the demo phone number the code is "sent" to. */
export const DEMO_PHONE_LAST2 = '12';
export const OTP_MAX_ATTEMPTS = 3;
export const OTP_RESEND_SECONDS = 60;
/** A started checkout must be verified within this time. */
export const CHECKOUT_TTL_MINUTES = 15;

/** Current version strings for stored consents. */
export const CONSENT_VERSIONS = {
  terms: '2026-11-placeholder',
  privacy: '2026-11-placeholder',
  data_processing: '1.0',
  registry: '1.0',
  open_banking: '1.0',
  jofotara: '1.0',
  pos: '1.0',
  documents: '1.0',
} as const;
export type ConsentType = keyof typeof CONSENT_VERSIONS;
export const CONSENT_TYPES = Object.keys(CONSENT_VERSIONS) as ConsentType[];

export const DEMO_EMAIL = 'demo@fintwin.app';
export const PASSWORD_RESET_TTL_MINUTES = 30;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/** Companies Control Department public website (link only). */
export const CCD_URL = 'https://www.ccd.gov.jo';
