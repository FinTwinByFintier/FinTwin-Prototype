import {
  pgTable, serial, integer, text, boolean, numeric, timestamp, jsonb, date, customType, index, uniqueIndex, varchar, json,
} from 'drizzle-orm/pg-core';

/* Money columns use numeric(14,3). Every table has created_at / updated_at. */
const money = (name: string) => numeric(name, { precision: 14, scale: 3, mode: 'number' });
const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
};
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });
const userRef = () => integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' });

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull().default(''),
  language: text('language').notNull().default('en'),
  plan: text('plan').notNull().default('free'),
  tourCompleted: boolean('tour_completed').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  ...timestamps,
}, (t) => [uniqueIndex('users_email_idx').on(t.email)]);

/** express-session store (connect-pg-simple layout). */
export const sessions = pgTable('session', {
  sid: varchar('sid').primaryKey(),
  sess: json('sess').notNull(),
  expire: timestamp('expire', { precision: 6 }).notNull(),
}, (t) => [index('IDX_session_expire').on(t.expire)]);

export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  ...timestamps,
}, (t) => [uniqueIndex('password_resets_token_idx').on(t.tokenHash)]);

export const businessProfiles = pgTable('business_profiles', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  isRegistered: boolean('is_registered'),
  registrationNumber: text('registration_number'),
  registryVerified: boolean('registry_verified').notNull().default(false),
  professionalLicence: boolean('professional_licence'),
  businessName: text('business_name'),
  businessType: text('business_type'),
  sector: text('sector'),
  capitalJod: money('capital_jod'),
  registrationDate: date('registration_date', { mode: 'string' }),
  employees: integer('employees'),
  annualRevenue: money('annual_revenue'),
  yearsInOperation: numeric('years_in_operation', { precision: 5, scale: 1, mode: 'number' }),
  sizeCategory: text('size_category'),
  inputMethod: text('input_method'),
  estimateAnswers: jsonb('estimate_answers'),
  monthlyRevenue: money('monthly_revenue'),
  revenuePattern: text('revenue_pattern'),
  lowMonthRevenue: money('low_month_revenue'),
  materialsRate: numeric('materials_rate', { precision: 7, scale: 4, mode: 'number' }),
  rent: money('rent'),
  utilities: money('utilities'),
  otherFixed: money('other_fixed'),
  avgSalary: money('avg_salary'),
  cashAvailable: money('cash_available'),
  loanPayments: money('loan_payments'),
  otherIncome: money('other_income'),
  collateralAvailable: boolean('collateral_available'),
  collateralType: text('collateral_type'),
  hasSolar: boolean('has_solar'),
  energyEfficiency: boolean('energy_efficiency'),
  fieldSources: jsonb('field_sources').notNull().default({}),
  onboardingStep: integer('onboarding_step').notNull().default(1),
  status: text('status').notNull().default('draft'),
  ...timestamps,
}, (t) => [uniqueIndex('business_profiles_user_idx').on(t.userId)]);

export const consents = pgTable('consents', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  type: text('type').notNull(),
  version: text('version').notNull(),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  ...timestamps,
}, (t) => [index('consents_user_idx').on(t.userId)]);

export const connections = pgTable('connections', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  source: text('source').notNull(), // open_banking | jofotara | pos
  status: text('status').notNull().default('connected'),
  provider: text('provider'), // bank id / POS provider
  connectedAt: timestamp('connected_at', { withTimezone: true }).notNull().defaultNow(),
  meta: jsonb('meta').notNull().default({}),
  ...timestamps,
}, (t) => [index('connections_user_idx').on(t.userId)]);

export const bankAccounts = pgTable('bank_accounts', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  connectionId: integer('connection_id').notNull().references(() => connections.id, { onDelete: 'cascade' }),
  externalId: text('external_id').notNull(),
  bankId: text('bank_id').notNull(),
  bankName: text('bank_name').notNull(),
  accountType: text('account_type').notNull(),
  ibanMasked: text('iban_masked').notNull(),
  currency: text('currency').notNull().default('JOD'),
  balance: money('balance'),
  ...timestamps,
}, (t) => [index('bank_accounts_user_idx').on(t.userId)]);

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  connectionId: integer('connection_id').references(() => connections.id, { onDelete: 'cascade' }),
  bankAccountId: integer('bank_account_id').references(() => bankAccounts.id, { onDelete: 'cascade' }),
  documentId: integer('document_id').references(() => documents.id, { onDelete: 'cascade' }),
  source: text('source').notNull(), // bank_demo | jofotara_demo | pos_demo | document
  date: date('date', { mode: 'string' }).notNull(),
  description: text('description').notNull().default(''),
  counterparty: text('counterparty').notNull().default(''),
  amount: money('amount').notNull(),
  direction: text('direction').notNull(), // in | out
  category: text('category').notNull().default('other'),
  ...timestamps,
}, (t) => [index('transactions_user_idx').on(t.userId, t.date)]);

export const existingLoans = pgTable('existing_loans', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  connectionId: integer('connection_id').references(() => connections.id, { onDelete: 'cascade' }),
  bankAccountId: integer('bank_account_id').references(() => bankAccounts.id, { onDelete: 'cascade' }),
  source: text('source').notNull(), // bank_demo | entered
  lender: text('lender').notNull(),
  originalAmount: money('original_amount'),
  remainingAmount: money('remaining_amount'),
  monthlyPayment: money('monthly_payment').notNull(),
  endDate: date('end_date', { mode: 'string' }),
  ...timestamps,
}, (t) => [index('existing_loans_user_idx').on(t.userId)]);

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  documentType: text('document_type'),
  status: text('status').notNull().default('uploaded'), // uploaded | extracted | applied | failed
  extraction: jsonb('extraction'),
  appliedFields: jsonb('applied_fields'),
  ...timestamps,
}, (t) => [index('documents_user_idx').on(t.userId)]);

export const simulations = pgTable('simulations', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  scenario: text('scenario').notNull(),
  inputs: jsonb('inputs').notNull(),
  result: jsonb('result').notNull(),
  ...timestamps,
}, (t) => [index('simulations_user_idx').on(t.userId, t.createdAt)]);

export const loanApplications = pgTable('loan_applications', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  productId: text('product_id').notNull(),
  reference: text('reference').notNull(),
  amount: money('amount').notNull(),
  termMonths: integer('term_months').notNull(),
  graceMonths: integer('grace_months').notNull().default(0),
  purpose: text('purpose').notNull(),
  form: jsonb('form').notNull().default({}),
  eligibility: jsonb('eligibility').notNull(),
  status: text('status').notNull().default('submitted_demo'),
  ...timestamps,
}, (t) => [index('loan_applications_user_idx').on(t.userId)]);

/** Green self-assessment answers (Green Assessment page). */
export const greenAssessments = pgTable('green_assessments', {
  id: serial('id').primaryKey(),
  userId: userRef(),
  answers: jsonb('answers').notNull(),
  ...timestamps,
}, (t) => [uniqueIndex('green_assessments_user_idx').on(t.userId)]);

export type User = typeof users.$inferSelect;
export type BusinessProfileRow = typeof businessProfiles.$inferSelect;
export type ConnectionRow = typeof connections.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
