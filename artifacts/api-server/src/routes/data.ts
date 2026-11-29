import { Router, type IRouter } from 'express';
import multer from 'multer';
import { and, desc, eq } from 'drizzle-orm';
import { db, connections, bankAccounts, transactions, existingLoans, documents } from '@workspace/db';
import {
  SelectBankAccountsBody, ConnectPosBody, CreateExistingLoanBody, ExtractDocumentBody, ApplyDocumentBody,
} from '@workspace/api-zod';
import {
  DEMO_BANKS, MAX_UPLOAD_BYTES, ALLOWED_UPLOAD_TYPES, DOCUMENT_TYPES, demoExtraction, guessDocumentType,
  type DocumentType, type Extraction, type ProfileData,
} from '@workspace/core';
import { ah, HttpError, intParam, parse, requireAuth, uid } from '../lib/http';
import { activeConsent, clearFieldsFromSource, getProfile, saveProfile, syncLoanPayments } from '../services/profile';
import { connectJofotara, connectOpenBanking, connectPos, disconnect, listDemoAccounts } from '../services/sources';
import { profileView } from './profile';

const router: IRouter = Router();
router.use(['/connections', '/open-banking', '/transactions', '/existing-loans', '/documents'], requireAuth);

async function requireConsent(userId: number, type: 'open_banking' | 'jofotara' | 'pos' | 'documents') {
  if (!(await activeConsent(userId, 'data_processing'))) throw new HttpError(403, 'consent_required', 'Data sharing consent is required.');
  if (!(await activeConsent(userId, type))) throw new HttpError(403, 'source_consent_required', `Consent for ${type} is required.`);
}

/* ── Connections ── */
router.get('/connections', ah(async (req, res) => {
  const userId = uid(req);
  const conns = await db.select().from(connections).where(eq(connections.userId, userId)).orderBy(desc(connections.connectedAt));
  const accounts = await db.select({
    id: bankAccounts.id, connectionId: bankAccounts.connectionId, bankName: bankAccounts.bankName, accountType: bankAccounts.accountType,
    ibanMasked: bankAccounts.ibanMasked, balance: bankAccounts.balance, currency: bankAccounts.currency,
  }).from(bankAccounts).where(eq(bankAccounts.userId, userId));
  res.json({ connections: conns.map((c) => ({ ...c, accounts: accounts.filter((a) => a.connectionId === c.id) })) });
}));

router.delete('/connections/:id', ah(async (req, res) => {
  await disconnect(uid(req), intParam(req.params.id));
  res.status(204).end();
}));

router.get('/open-banking/banks', (_req, res) => {
  res.json({ banks: DEMO_BANKS, demo: true });
});

router.get('/open-banking/banks/:bankId/accounts', ah(async (req, res) => {
  const accounts = listDemoAccounts(uid(req), String(req.params.bankId));
  res.json({ accounts, demo: true });
}));

router.post('/open-banking/accounts/select', ah(async (req, res) => {
  const body = parse(SelectBankAccountsBody, req.body);
  const userId = uid(req);
  await requireConsent(userId, 'open_banking');
  const r = await connectOpenBanking(userId, body.bankId, body.accountIds);
  res.json({ ...r, demo: true });
}));

router.post('/connections/jofotara', ah(async (req, res) => {
  const userId = uid(req);
  await requireConsent(userId, 'jofotara');
  res.json({ ...(await connectJofotara(userId)), demo: true });
}));

router.post('/connections/pos', ah(async (req, res) => {
  const body = parse(ConnectPosBody, req.body ?? {});
  const userId = uid(req);
  await requireConsent(userId, 'pos');
  res.json({ ...(await connectPos(userId, body.provider)), demo: true });
}));

/* ── Transactions ── */
router.get('/transactions', ah(async (req, res) => {
  const userId = uid(req);
  const source = typeof req.query.source === 'string' ? req.query.source : undefined;
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
  const where = source && source !== 'all'
    ? and(eq(transactions.userId, userId), eq(transactions.source, source))
    : eq(transactions.userId, userId);
  const rows = await db.select({
    id: transactions.id, source: transactions.source, date: transactions.date, description: transactions.description,
    counterparty: transactions.counterparty, amount: transactions.amount, direction: transactions.direction,
    category: transactions.category, bankAccountId: transactions.bankAccountId, documentId: transactions.documentId,
  }).from(transactions).where(where).orderBy(desc(transactions.date), desc(transactions.id)).limit(limit);
  const all = await db.select({ source: transactions.source }).from(transactions).where(eq(transactions.userId, userId));
  const counts: Record<string, number> = { all: all.length };
  for (const r of all) counts[r.source] = (counts[r.source] ?? 0) + 1;
  res.json({ transactions: rows, counts });
}));

/* ── Existing loans ── */
router.get('/existing-loans', ah(async (req, res) => {
  const rows = await db.select().from(existingLoans).where(eq(existingLoans.userId, uid(req))).orderBy(desc(existingLoans.createdAt));
  res.json({ loans: rows });
}));

router.post('/existing-loans', ah(async (req, res) => {
  const body = parse(CreateExistingLoanBody, req.body);
  const userId = uid(req);
  const [row] = await db.insert(existingLoans).values({
    userId, source: 'entered', lender: body.lender, monthlyPayment: body.monthlyPayment,
    remainingAmount: body.remainingAmount ?? null, endDate: body.endDate ?? null,
  }).returning();
  res.status(201).json({ loan: row });
}));

router.delete('/existing-loans/:id', ah(async (req, res) => {
  const userId = uid(req);
  await db.delete(existingLoans).where(and(eq(existingLoans.id, intParam(req.params.id)), eq(existingLoans.userId, userId)));
  await syncLoanPayments(userId);
  res.status(204).end();
}));

/* ── Documents ── */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_UPLOAD_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new HttpError(400, 'unsupported_type', 'Only PDF, JPG or PNG files are accepted.'));
  },
});

const docMeta = {
  id: documents.id, filename: documents.filename, mimeType: documents.mimeType, sizeBytes: documents.sizeBytes,
  documentType: documents.documentType, status: documents.status, extraction: documents.extraction,
  appliedFields: documents.appliedFields, createdAt: documents.createdAt,
};

router.get('/documents', ah(async (req, res) => {
  const rows = await db.select(docMeta).from(documents).where(eq(documents.userId, uid(req))).orderBy(desc(documents.createdAt));
  res.json({ documents: rows });
}));

router.post('/documents', (req, res, next) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') return next(new HttpError(400, 'file_too_large', 'Files must be 5 MB or smaller.'));
    if (err) return next(err);
    next();
  });
}, ah(async (req, res) => {
  const userId = uid(req);
  await requireConsent(userId, 'documents');
  const file = req.file;
  if (!file) throw new HttpError(400, 'file_required', 'Choose a file to upload.');
  const requested = typeof req.body?.documentType === 'string' && (DOCUMENT_TYPES as readonly string[]).includes(req.body.documentType)
    ? (req.body.documentType as DocumentType) : null;
  const [row] = await db.insert(documents).values({
    userId, filename: file.originalname.slice(0, 200), mimeType: file.mimetype, sizeBytes: file.size, data: file.buffer,
    documentType: requested ?? guessDocumentType(file.originalname),
  }).returning(docMeta);
  res.status(201).json({ document: row });
}));

router.get('/documents/:id/file', ah(async (req, res) => {
  const [row] = await db.select().from(documents).where(and(eq(documents.id, intParam(req.params.id)), eq(documents.userId, uid(req))));
  if (!row) throw new HttpError(404, 'not_found');
  res.setHeader('Content-Type', row.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(row.filename)}"`);
  res.send(row.data);
}));

router.post('/documents/:id/extract', ah(async (req, res) => {
  const body = parse(ExtractDocumentBody, req.body ?? {});
  const userId = uid(req);
  const id = intParam(req.params.id);
  const [row] = await db.select(docMeta).from(documents).where(and(eq(documents.id, id), eq(documents.userId, userId)));
  if (!row) throw new HttpError(404, 'not_found');
  const p = await getProfile(userId);
  const type = (body.documentType ?? row.documentType ?? 'receipt') as DocumentType;
  // Demo extraction — our model will replace this.
  const extraction = demoExtraction(`${userId}:${row.id}:${row.filename}:${row.sizeBytes}`, type, {
    monthlySales: p.monthlyRevenue, registrationNumber: p.registrationNumber,
  });
  await db.update(documents).set({ extraction, documentType: type, status: row.status === 'applied' ? 'applied' : 'extracted' })
    .where(and(eq(documents.id, id), eq(documents.userId, userId)));
  res.json({ documentId: id, documentType: extraction.documentType, documentDate: extraction.documentDate, fields: extraction.fields, demo: true });
}));

router.post('/documents/:id/apply', ah(async (req, res) => {
  const body = parse(ApplyDocumentBody, req.body);
  const userId = uid(req);
  const id = intParam(req.params.id);
  const [row] = await db.select(docMeta).from(documents).where(and(eq(documents.id, id), eq(documents.userId, userId)));
  if (!row || !row.extraction) throw new HttpError(400, 'not_extracted', 'Extract the document first.');
  const extraction = row.extraction as Extraction;
  const updates: Partial<ProfileData> = {};
  const per: Record<string, { source: 'document'; documentId: number }> = {};
  const applied: Array<{ key: string; value: string | number; profileField: string | null }> = [];
  for (const f of body.fields) {
    const def = extraction.fields.find((x) => x.key === f.key);
    if (!def) continue;
    let value: string | number = f.value;
    if (def.format === 'money' || def.format === 'percent') {
      value = Number(String(f.value).replace(/,/g, ''));
      if (!Number.isFinite(value) || value < 0) throw new HttpError(400, 'validation_error', `${f.key} must be a positive number`);
    }
    applied.push({ key: f.key, value, profileField: def.profileField });
    if (def.profileField) {
      (updates as Record<string, unknown>)[def.profileField] = def.profileField === 'registrationNumber' ? String(value).replace(/\D/g, '') : value;
      per[def.profileField] = { source: 'document', documentId: id };
    }
  }
  // A registration certificate also marks the business as registered.
  if (updates.registrationNumber) { updates.isRegistered = true; per.isRegistered = { source: 'document', documentId: id }; }
  if (Object.keys(updates).length) await saveProfile(userId, updates, 'document', { perFieldSource: per });
  // A receipt becomes a transaction linked to the file.
  if (extraction.documentType === 'receipt') {
    const get = (k: string) => applied.find((a) => a.key === k)?.value;
    const amount = Number(get('amount'));
    if (Number.isFinite(amount) && amount > 0) {
      await db.delete(transactions).where(and(eq(transactions.userId, userId), eq(transactions.documentId, id)));
      await db.insert(transactions).values({
        userId, documentId: id, source: 'document', date: String(get('receiptDate') ?? extraction.documentDate).slice(0, 10),
        description: 'Receipt', counterparty: String(get('merchant') ?? ''), amount, direction: 'out', category: 'materials',
      });
    }
  }
  await db.update(documents).set({ status: 'applied', appliedFields: applied }).where(and(eq(documents.id, id), eq(documents.userId, userId)));
  res.json({ applied, ...profileView(await getProfile(userId)) });
}));

router.delete('/documents/:id', ah(async (req, res) => {
  const userId = uid(req);
  const id = intParam(req.params.id);
  await db.delete(documents).where(and(eq(documents.id, id), eq(documents.userId, userId)));
  await clearFieldsFromSource(userId, 'document', id);
  res.status(204).end();
}));

export default router;
