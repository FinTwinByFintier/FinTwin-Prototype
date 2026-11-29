/* FinTwin API client. All calls go to the same-origin /api (Vite proxies it
   locally; Replit routes it by path). The session is an httpOnly cookie, so
   nothing auth-related is stored in the browser. The web app never computes
   scores — it only displays what these endpoints return. */

import type {
  ProfileData, ClassificationResult, MonthlyBreakdown, Why, ReviewWarning, ScoreResult, Runway, ProjectionMonth,
  DataContext, Insight, SimResult, ScenarioId, SimInputs, LoanProduct, EligibilityResult, ProductId, EstimateResult,
  RegistryRecord, DemoBank, DemoAccount, ExtractionField, DocumentType, ConsentType, Language, Plan,
} from '@workspace/core';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: 'same-origin', headers: {} };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(0, 'network_error', 'Network error');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'error', data.message ?? 'Request failed');
  return data as T;
}

const get = <T>(p: string) => request<T>('GET', p);
const post = <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {});
const put = <T>(p: string, b: unknown) => request<T>('PUT', p, b);
const del = <T>(p: string) => request<T>('DELETE', p);

/* ── Types returned by the API ── */
export interface User {
  id: number; email: string; name: string; language: Language; plan: Plan; tourCompleted: boolean; isDemo: boolean; createdAt: string;
}
export interface Me { user: User; onboarding: { step: number; status: 'draft' | 'confirmed' } }
export interface ProfileView {
  profile: ProfileData;
  classification: ClassificationResult | null;
  monthly: MonthlyBreakdown;
  leftoverWhy: Why;
  warnings: ReviewWarning[];
}
export interface ScoresView {
  profileStatus: 'draft' | 'confirmed';
  hasNumbers: boolean;
  credit: ScoreResult;
  green: ScoreResult;
  connectedSources: number;
  dataContext: DataContext;
  monthly: MonthlyBreakdown;
  leftoverWhy: Why;
  runway: Runway;
  projection: ProjectionMonth[];
  classification: ClassificationResult | null;
  existingLoans: number;
}
export interface Connection {
  id: number; source: 'open_banking' | 'jofotara' | 'pos'; status: string; provider: string | null; connectedAt: string;
  meta: Record<string, unknown>;
  accounts: Array<{ id: number; connectionId: number; bankName: string; accountType: string; ibanMasked: string; balance: number | null; currency: string }>;
}
export interface Transaction {
  id: number; source: string; date: string; description: string; counterparty: string; amount: number;
  direction: 'in' | 'out'; category: string; bankAccountId: number | null; documentId: number | null;
}
export interface ExistingLoan {
  id: number; source: string; lender: string; originalAmount: number | null; remainingAmount: number | null; monthlyPayment: number; endDate: string | null;
}
export interface DocumentMeta {
  id: number; filename: string; mimeType: string; sizeBytes: number; documentType: DocumentType | null;
  status: 'uploaded' | 'extracted' | 'applied' | 'failed'; extraction: { fields: ExtractionField[]; documentType: DocumentType; documentDate: string } | null;
  appliedFields: Array<{ key: string; value: string | number; profileField: string | null }> | null; createdAt: string;
}
export interface Consent { id: number; type: ConsentType; version: string; grantedAt: string; revokedAt: string | null }
export interface SimRun { id: number; scenario: ScenarioId; inputs: SimInputs; result: SimResult; createdAt: string }
export interface LoanApplication {
  id: number; productId: ProductId; reference: string; amount: number; termMonths: number; graceMonths: number; purpose: string;
  form: Record<string, string>; eligibility: EligibilityResult; status: string; createdAt: string; product: LoanProduct | null;
}

/* ── Auth ── */
export const api = {
  config: () => get<{ premiumPriceJod: number | null; demoMode: boolean }>('/config'),
  me: () => get<Me>('/auth/me'),
  register: (b: { email: string; password: string; name?: string; language?: Language }) => post<Me>('/auth/register', b),
  login: (b: { email: string; password: string }) => post<Me>('/auth/login', b),
  sanadDemo: () => post<Me>('/auth/sanad-demo'),
  logout: () => post<void>('/auth/logout'),
  forgotPassword: (email: string) => post<{ ok: true; demoResetPath: string | null; expiresInMinutes: number }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) => post<{ ok: true }>('/auth/reset-password', { token, password }),

  /* Profile & onboarding */
  profile: () => get<ProfileView>('/profile'),
  updateProfile: (b: Partial<ProfileData> & { estimatedFields?: string[] }) => put<ProfileView>('/profile', b),
  registryLookup: (registrationNumber: string) => post<ProfileView & { record: RegistryRecord; demo: true }>('/registry/lookup', { registrationNumber }),
  classify: (employees: number, annualRevenue: number) => post<ClassificationResult>('/classification', { employees, annualRevenue }),
  estimate: (b: { ordersPerWeek: number; avgPrice: number; costPerOrder: number }) => post<EstimateResult>('/estimate', b),

  /* Data sources */
  connections: () => get<{ connections: Connection[] }>('/connections'),
  disconnect: (id: number) => del<void>(`/connections/${id}`),
  banks: () => get<{ banks: DemoBank[]; demo: true }>('/open-banking/banks'),
  bankAccounts: (bankId: string) => get<{ accounts: DemoAccount[]; demo: true }>(`/open-banking/banks/${encodeURIComponent(bankId)}/accounts`),
  selectAccounts: (bankId: string, accountIds: string[]) =>
    post<{ accounts: number; transactions: number; loans: number; demo: true }>('/open-banking/accounts/select', { bankId, accountIds }),
  connectJofotara: () => post<{ invoices: number; monthlyAverage: number; demo: true }>('/connections/jofotara'),
  connectPos: (provider?: string) => post<{ settlements: number; demo: true }>('/connections/pos', { provider }),
  transactions: (source?: string, limit?: number) => {
    const q = new URLSearchParams();
    if (source && source !== 'all') q.set('source', source);
    if (limit) q.set('limit', String(limit));
    const s = q.toString();
    return get<{ transactions: Transaction[]; counts: Record<string, number> }>(`/transactions${s ? `?${s}` : ''}`);
  },
  existingLoans: () => get<{ loans: ExistingLoan[] }>('/existing-loans'),
  addExistingLoan: (b: { lender: string; monthlyPayment: number; remainingAmount?: number | null; endDate?: string | null }) =>
    post<{ loan: ExistingLoan }>('/existing-loans', b),
  deleteExistingLoan: (id: number) => del<void>(`/existing-loans/${id}`),
  documents: () => get<{ documents: DocumentMeta[] }>('/documents'),
  uploadDocument: (file: File, documentType?: DocumentType) => {
    const fd = new FormData();
    fd.append('file', file);
    if (documentType) fd.append('documentType', documentType);
    return request<{ document: DocumentMeta }>('POST', '/documents', fd);
  },
  extractDocument: (id: number, documentType?: DocumentType) =>
    post<{ documentId: number; documentType: DocumentType; documentDate: string; fields: ExtractionField[]; demo: true }>(`/documents/${id}/extract`, documentType ? { documentType } : {}),
  applyDocument: (id: number, fields: Array<{ key: string; value: string | number }>) => post<ProfileView>(`/documents/${id}/apply`, { fields }),
  deleteDocument: (id: number) => del<void>(`/documents/${id}`),
  documentFileUrl: (id: number) => `/api/documents/${id}/file`,

  /* Scores, insights, report */
  scores: () => get<ScoresView>('/scores'),
  insights: () => get<{ insights: Insight[] }>('/insights'),
  reportUrl: (lang: Language) => `/api/report.pdf?lang=${lang}`,
  greenAssessment: () => get<{ answers: Record<string, unknown> | null; updatedAt: string | null }>('/green-assessment'),
  saveGreenAssessment: (answers: Record<string, unknown>) => put<{ answers: Record<string, unknown>; scores: ScoresView }>('/green-assessment', { answers }),

  /* Simulation */
  simulate: (scenario: ScenarioId, inputs: SimInputs, save = false) => post<SimResult & { id: number | null }>('/simulate', { scenario, inputs, save }),
  simulations: () => get<{ simulations: SimRun[] }>('/simulations'),

  /* Loans */
  loanProducts: () => get<{ products: Array<LoanProduct & { eligibility: EligibilityResult }> }>('/loan-products'),
  eligibility: (b: { productId: ProductId; amount?: number | null; termMonths?: number | null; purpose?: string | null; formCompletion?: number }) =>
    post<EligibilityResult>('/loan-eligibility', b),
  loanApplications: () => get<{ applications: LoanApplication[] }>('/loan-applications'),
  applyForLoan: (b: { productId: ProductId; amount: number; termMonths: number; graceMonths?: number; purpose: string; form: Record<string, string> }) =>
    post<{ application: LoanApplication; demo: true }>('/loan-applications', b),

  /* Consents & account */
  consents: () => get<{ consents: Consent[] }>('/consents'),
  grantConsent: (type: ConsentType) => post<{ consent: Consent }>('/consents', { type }),
  revokeConsent: (type: ConsentType) => post<{ revoked: number; effects: Record<string, unknown> }>(`/consents/${type}/revoke`),
  updateAccount: (b: { name?: string; email?: string; language?: Language; tourCompleted?: boolean; currentPassword?: string; newPassword?: string }) =>
    put<{ user: User }>('/account', b),
  deleteAccount: () => del<void>('/account'),
  upgrade: (cardNumber: string) => post<{ user: User; demo: true }>('/account/upgrade', { cardNumber }),
  resetDemo: () => post<{ ok: true }>('/demo/reset'),
};

/** React Query keys — invalidate these after mutations. */
export const qk = {
  me: ['me'] as const,
  config: ['config'] as const,
  profile: ['profile'] as const,
  scores: ['scores'] as const,
  insights: ['insights'] as const,
  connections: ['connections'] as const,
  transactions: (source = 'all') => ['transactions', source] as const,
  existingLoans: ['existing-loans'] as const,
  documents: ['documents'] as const,
  consents: ['consents'] as const,
  simulations: ['simulations'] as const,
  loanProducts: ['loan-products'] as const,
  loanApplications: ['loan-applications'] as const,
  greenAssessment: ['green-assessment'] as const,
};

/** Everything derived from the profile — invalidate after any profile/data change. */
export const PROFILE_DERIVED_KEYS = [qk.profile, qk.scores, qk.insights, qk.loanProducts, qk.connections, ['transactions'], qk.existingLoans, qk.documents, qk.consents];
