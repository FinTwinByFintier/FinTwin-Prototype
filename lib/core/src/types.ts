/* Shared FinTwin domain types — used by the API server (calculations) and
   the web app (display only; the web app never computes scores). */

export type Category = 'micro' | 'small' | 'medium';
export type InputMethod = 'know' | 'estimate';
export type RevenuePattern = 'steady' | 'seasonal' | 'irregular';
export type ProfileStatus = 'draft' | 'confirmed';
/** Subscription plan; follows the business size class (see billing.ts). */
export type Plan = 'micro' | 'small' | 'medium';
export type SubscriptionStatus = 'none' | 'active' | 'cancelled';
export type Language = 'en' | 'ar';

/** Where a profile value came from. */
export type FieldSource =
  | 'entered'
  | 'estimated'
  | 'registry_demo'
  | 'bank_demo'
  | 'jofotara_demo'
  | 'pos_demo'
  | 'document';

export interface FieldSourceInfo {
  source: FieldSource;
  documentId?: number;
}

export interface EstimateAnswers {
  ordersPerWeek?: number | null;
  avgPrice?: number | null;
  costPerOrder?: number | null;
}

export const SECTORS = [
  'Retail & Trade',
  'Food & Hospitality',
  'Small Manufacturing',
  'Services',
  'Professional Services',
  'Agriculture',
  'Crafts & Trades',
  'Other',
] as const;
export type Sector = (typeof SECTORS)[number];

export const BUSINESS_TYPES = ['LLC', 'Sole Proprietorship', 'Partnership', 'Other'] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export interface ProfileData {
  isRegistered: boolean | null;
  registrationNumber: string | null;
  registryVerified: boolean;
  professionalLicence: boolean | null;
  businessName: string | null;
  businessType: string | null;
  sector: string | null;
  capitalJod: number | null;
  registrationDate: string | null; // YYYY-MM-DD
  employees: number | null;
  annualRevenue: number | null;
  yearsInOperation: number | null;
  sizeCategory: Category | null;
  inputMethod: InputMethod | null;
  estimateAnswers: EstimateAnswers | null;
  monthlyRevenue: number | null;
  revenuePattern: RevenuePattern | null;
  lowMonthRevenue: number | null;
  materialsRate: number | null; // 0..1 share of sales
  rent: number | null;
  utilities: number | null;
  otherFixed: number | null;
  avgSalary: number | null;
  cashAvailable: number | null;
  loanPayments: number | null;
  otherIncome: number | null;
  collateralAvailable: boolean | null;
  collateralType: string | null;
  hasSolar: boolean | null;
  energyEfficiency: boolean | null;
  fieldSources: Record<string, FieldSourceInfo>;
  onboardingStep: number;
  status: ProfileStatus;
}

export const EMPTY_PROFILE: ProfileData = {
  isRegistered: null,
  registrationNumber: null,
  registryVerified: false,
  professionalLicence: null,
  businessName: null,
  businessType: null,
  sector: null,
  capitalJod: null,
  registrationDate: null,
  employees: null,
  annualRevenue: null,
  yearsInOperation: null,
  sizeCategory: null,
  inputMethod: null,
  estimateAnswers: null,
  monthlyRevenue: null,
  revenuePattern: null,
  lowMonthRevenue: null,
  materialsRate: null,
  rent: null,
  utilities: null,
  otherFixed: null,
  avgSalary: null,
  cashAvailable: null,
  loanPayments: null,
  otherIncome: null,
  collateralAvailable: null,
  collateralType: null,
  hasSolar: null,
  energyEfficiency: null,
  fieldSources: {},
  onboardingStep: 1,
  status: 'draft',
};

/** Facts about connected data that scores and eligibility depend on. */
export interface DataContext {
  openBankingConnected: boolean;
  jofotaraConnected: boolean;
  posConnected: boolean;
  documentsUploaded: number;
  /** Distinct calendar months covered by imported bank transactions. */
  bankTransactionMonths: number;
  bankStatementUploaded: boolean;
  financialStatementsUploaded: boolean;
  /** The green self-assessment form has been completed. Until then no green score is shown. */
  greenAssessmentDone: boolean;
}

export const EMPTY_DATA_CONTEXT: DataContext = {
  openBankingConnected: false,
  jofotaraConnected: false,
  posConnected: false,
  documentsUploaded: 0,
  bankTransactionMonths: 0,
  bankStatementUploaded: false,
  financialStatementsUploaded: false,
  greenAssessmentDone: false,
};

/** A translatable message: an i18n key plus interpolation params. */
export interface Msg {
  key: string;
  params?: Record<string, string | number>;
}

/** One input shown in a "Why?" explanation. */
export interface WhyInput {
  /** i18n key for the input label */
  labelKey: string;
  /** params for the label, e.g. { month: '2026-12' } */
  labelParams?: Record<string, string | number>;
  value: number | string | boolean | null;
  /** how to format the value */
  format?: 'money' | 'percent' | 'number' | 'text' | 'months' | 'years' | 'bool';
  source?: FieldSource | 'calculated' | 'connections';
}

/** "Why?" payload: the inputs used and the rule in plain language. */
export interface Why {
  inputs: WhyInput[];
  rule: Msg;
}
