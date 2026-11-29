/* Product configuration constants. */

/**
 * Premium price in JOD per month. Leave as null until pricing is decided —
 * the upgrade screen then shows "Introductory pricing — coming soon".
 */
export const PREMIUM_PRICE_JOD: number | null = null;

/** The only card number the demo checkout accepts. Nothing is stored. */
export const DEMO_TEST_CARD = '4242424242424242';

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
