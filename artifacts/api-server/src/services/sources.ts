import { and, eq } from 'drizzle-orm';
import { db, connections, bankAccounts, transactions, existingLoans, documents } from '@workspace/db';
import {
  DEMO_BANKS, demoAccounts, demoTransactions, demoInvoices, demoPosSales, monthlyAverage, round, type FieldSource,
} from '@workspace/core';
import { clearFieldsFromSource, getProfile, suggestProfileValues, syncLoanPayments } from './profile';
import { HttpError } from '../lib/http';

export const SOURCE_FIELD_TAG: Record<string, FieldSource> = {
  open_banking: 'bank_demo',
  jofotara: 'jofotara_demo',
  pos: 'pos_demo',
};

const seedFor = (userId: number) => `user-${userId}`;

export function listDemoAccounts(userId: number, bankId: string) {
  if (!DEMO_BANKS.some((b) => b.id === bankId)) throw new HttpError(404, 'unknown_bank');
  return demoAccounts(bankId, seedFor(userId));
}

/** Import 6 months of transactions and any loans — for the selected accounts only. */
export async function connectOpenBanking(userId: number, bankId: string, accountIds: string[], today = new Date()) {
  const bank = DEMO_BANKS.find((b) => b.id === bankId);
  if (!bank) throw new HttpError(404, 'unknown_bank');
  const all = demoAccounts(bankId, seedFor(userId));
  const picked = all.filter((a) => accountIds.includes(a.externalId));
  if (picked.length === 0) throw new HttpError(400, 'no_accounts_selected');
  const profile = await getProfile(userId);
  const monthlySales = profile.monthlyRevenue ?? (profile.annualRevenue ? profile.annualRevenue / 12 : 0);

  return db.transaction(async (tx) => {
    // Reconnecting the same bank replaces its previous import.
    await tx.delete(connections).where(and(eq(connections.userId, userId), eq(connections.source, 'open_banking'), eq(connections.provider, bankId)));
    const [conn] = await tx.insert(connections).values({ userId, source: 'open_banking', provider: bankId, meta: { bankName: bank.name, accounts: picked.length } }).returning();
    let txCount = 0;
    let loanCount = 0;
    for (const acc of picked) {
      const [row] = await tx.insert(bankAccounts).values({
        userId, connectionId: conn.id, externalId: acc.externalId, bankId, bankName: bank.name,
        accountType: acc.accountType, ibanMasked: acc.ibanMasked, currency: acc.currency, balance: acc.balance,
      }).returning();
      const { transactions: txs, loan } = demoTransactions(acc, monthlySales, today);
      if (txs.length) {
        await tx.insert(transactions).values(txs.map((t) => ({
          userId, connectionId: conn.id, bankAccountId: row.id, source: 'bank_demo', date: t.date,
          description: t.description, counterparty: t.counterparty, amount: t.amount, direction: t.direction, category: t.category,
        })));
        txCount += txs.length;
      }
      if (loan) {
        await tx.insert(existingLoans).values({
          userId, connectionId: conn.id, bankAccountId: row.id, source: 'bank_demo', lender: `${bank.name} — ${loan.lender}`,
          originalAmount: loan.originalAmount, remainingAmount: loan.remainingAmount, monthlyPayment: loan.monthlyPayment, endDate: loan.endDate,
        });
        loanCount++;
      }
    }
    return { connection: conn, accounts: picked.length, transactions: txCount, loans: loanCount };
  }).then(async (r) => {
    await prefillFromBank(userId);
    return r;
  });
}

/** Pre-fill money available now, sales and loan installments from imported bank data. */
async function prefillFromBank(userId: number) {
  const accs = await db.select().from(bankAccounts).where(eq(bankAccounts.userId, userId));
  const cash = accs.reduce((s, a) => s + Number(a.balance ?? 0), 0);
  const sales = await db.select({ date: transactions.date, amount: transactions.amount }).from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.source, 'bank_demo'), eq(transactions.category, 'sales')));
  const avgSales = monthlyAverage(sales.map((s) => ({ date: s.date, amount: Number(s.amount) })));
  const values: Record<string, number> = {};
  if (cash > 0) values.cashAvailable = round(cash, 3);
  if (avgSales > 0) values.monthlyRevenue = round(avgSales, 3);
  await suggestProfileValues(userId, values, 'bank_demo');
  await syncLoanPayments(userId);
}

export async function connectJofotara(userId: number, today = new Date()) {
  const profile = await getProfile(userId);
  if (!profile.isRegistered || !profile.registrationNumber) throw new HttpError(403, 'registration_required', 'JoFotara needs a registered business.');
  const monthlySales = profile.monthlyRevenue ?? (profile.annualRevenue ? profile.annualRevenue / 12 : 0);
  const invoices = demoInvoices(seedFor(userId), monthlySales, today);
  await db.delete(connections).where(and(eq(connections.userId, userId), eq(connections.source, 'jofotara')));
  const [conn] = await db.insert(connections).values({ userId, source: 'jofotara', provider: 'jofotara', meta: { invoices: invoices.length } }).returning();
  await db.insert(transactions).values(invoices.map((i) => ({
    userId, connectionId: conn.id, source: 'jofotara_demo', date: i.date, description: `E-invoice ${i.invoiceNumber}`,
    counterparty: i.customer, amount: i.amount, direction: 'in', category: 'sales',
  })));
  const avg = monthlyAverage(invoices);
  await suggestProfileValues(userId, { monthlyRevenue: avg }, 'jofotara_demo');
  return { connection: conn, invoices: invoices.length, monthlyAverage: avg };
}

export async function connectPos(userId: number, provider: string | undefined, today = new Date()) {
  const profile = await getProfile(userId);
  if (!profile.isRegistered || !profile.registrationNumber) throw new HttpError(403, 'registration_required', 'POS needs a registered business.');
  const monthlySales = profile.monthlyRevenue ?? (profile.annualRevenue ? profile.annualRevenue / 12 : 0);
  const batches = demoPosSales(seedFor(userId), monthlySales, today);
  await db.delete(connections).where(and(eq(connections.userId, userId), eq(connections.source, 'pos')));
  const [conn] = await db.insert(connections).values({ userId, source: 'pos', provider: provider || 'demo', meta: { batches: batches.length } }).returning();
  await db.insert(transactions).values(batches.map((b) => ({
    userId, connectionId: conn.id, source: 'pos_demo', date: b.date, description: 'POS card sales settlement',
    counterparty: 'POS terminal', amount: b.amount, direction: 'in', category: 'sales',
  })));
  return { connection: conn, settlements: batches.length };
}

/** Remove a connection and everything imported through it; fields return to manual entry. */
export async function disconnect(userId: number, connectionId: number) {
  const [conn] = await db.select().from(connections).where(and(eq(connections.id, connectionId), eq(connections.userId, userId)));
  if (!conn) throw new HttpError(404, 'not_found');
  await db.delete(connections).where(and(eq(connections.id, connectionId), eq(connections.userId, userId)));
  const remaining = await db.select().from(connections).where(and(eq(connections.userId, userId), eq(connections.source, conn.source)));
  if (remaining.length === 0) await clearFieldsFromSource(userId, SOURCE_FIELD_TAG[conn.source]);
  else if (conn.source === 'open_banking') await prefillFromBank(userId);
  return conn;
}

export async function disconnectSource(userId: number, source: 'open_banking' | 'jofotara' | 'pos') {
  const conns = await db.select().from(connections).where(and(eq(connections.userId, userId), eq(connections.source, source)));
  for (const c of conns) await db.delete(connections).where(eq(connections.id, c.id));
  await clearFieldsFromSource(userId, SOURCE_FIELD_TAG[source]);
  return conns.length;
}

export async function removeAllDocuments(userId: number) {
  await db.delete(documents).where(eq(documents.userId, userId));
  await clearFieldsFromSource(userId, 'document');
}
