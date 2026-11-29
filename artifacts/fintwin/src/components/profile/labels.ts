/* Translation keys for stored enum-like values (sector, business type,
   consent type). Unknown values fall back to the raw stored text. */
import type { TFunction } from 'i18next';

const SECTOR_SLUGS: Record<string, string> = {
  'Retail & Trade': 'retail',
  'Food & Hospitality': 'food',
  'Small Manufacturing': 'manufacturing',
  Services: 'services',
  'Professional Services': 'professional',
  Agriculture: 'agriculture',
  'Crafts & Trades': 'crafts',
  Other: 'other',
};

const TYPE_SLUGS: Record<string, string> = {
  LLC: 'llc',
  'Sole Proprietorship': 'sole',
  Partnership: 'partnership',
  Other: 'other',
};

export function sectorLabel(t: TFunction, sector: string | null | undefined): string {
  if (!sector) return '';
  const slug = SECTOR_SLUGS[sector];
  return slug ? t(`prof.sector.${slug}`) : sector;
}

export function businessTypeLabel(t: TFunction, type: string | null | undefined): string {
  if (!type) return '';
  const slug = TYPE_SLUGS[type];
  return slug ? t(`prof.type.${slug}`) : type;
}

export function consentLabel(t: TFunction, type: string): string {
  return t(`prof.consents.type.${type}`, { defaultValue: type });
}

/** Consents that are acceptance records, not data-sharing permissions. */
export const NON_REVOCABLE_CONSENTS = new Set(['terms', 'privacy']);
