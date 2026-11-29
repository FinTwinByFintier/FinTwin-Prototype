import { DEMO_BANKS } from '@workspace/core';
import i18n from '@/i18n';

/* Demo data from the server (transactions, lenders, banks) is stored in
   English. This maps the known demo phrases to the current language. */

const PHRASES: Record<string, string> = {
  'Customer payment': 'demoText.customerPayment',
  'Supplier payment': 'demoText.supplierPayment',
  'Shop rent': 'demoText.shopRent',
  'Electricity & water': 'demoText.utilities',
  'Loan installment': 'demoText.loanInstallment',
  'Transfer to savings': 'demoText.transferToSavings',
  'Withdrawal': 'demoText.withdrawal',
  'POS card sales settlement': 'demoText.posSettlement',
  'Receipt': 'demoText.receipt',
  'Landlord': 'demoText.landlord',
  'Utility company': 'demoText.utilityCompany',
  'Bank loan': 'demoText.bankLoan',
  'Own account': 'demoText.ownAccount',
  'POS terminal': 'demoText.posTerminal',
  'Demo bank loan': 'demoText.demoBankLoan',
};

export function localizeDemoText(text: string | null | undefined): string {
  if (!text) return '';
  if (i18n.language !== 'ar') return text;
  let out = text;
  for (const b of DEMO_BANKS) out = out.replace(b.name, b.nameAr);
  const exact = PHRASES[out];
  if (exact) return i18n.t(exact);
  let m = out.match(/^Customer (\d+)$/);
  if (m) return i18n.t('demoText.customerN', { n: m[1] });
  m = out.match(/^Supplier (\d+)$/);
  if (m) return i18n.t('demoText.supplierN', { n: m[1] });
  m = out.match(/^E-invoice (.+)$/);
  if (m) return i18n.t('demoText.eInvoice', { ref: m[1] });
  for (const [en, key] of Object.entries(PHRASES)) out = out.replace(en, i18n.t(key));
  return out;
}
