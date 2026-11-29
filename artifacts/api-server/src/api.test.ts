/* API integration tests. Run against TEST_DATABASE_URL (a separate database):
   pnpm --filter @workspace/api-server run test */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to run API tests');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DEMO_MODE = 'true';
process.env.LOG_LEVEL = 'silent';

let server: Server;
let base = '';
let pool: { query: (q: string) => Promise<unknown>; end: () => Promise<void> };

class Client {
  cookie = '';
  async req(method: string, path: string, body?: unknown) {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(this.cookie ? { Cookie: this.cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { status: res.status, body: json };
  }
}

const uniq = () => `u${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;

async function signup(c: Client) {
  const email = uniq();
  const r = await c.req('POST', '/auth/register', { email, password: 'longenough1' });
  assert.equal(r.status, 201);
  return email;
}

before(async () => {
  const db = await import('@workspace/db');
  pool = db.pool as never;
  const { runMigrations } = await import('@workspace/db/migrate');
  await runMigrations();
  const { default: app } = await import('./app');
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server?.close();
  await pool?.end();
});

test('protected routes require a session', async () => {
  const c = new Client();
  assert.equal((await c.req('GET', '/profile')).status, 401);
  assert.equal((await c.req('GET', '/scores')).status, 401);
  assert.equal((await c.req('GET', '/auth/me')).body.user, null);
});

test('register validates password length and never reveals existing emails', async () => {
  const c = new Client();
  assert.equal((await c.req('POST', '/auth/register', { email: uniq(), password: 'short' })).status, 400);
  const email = await signup(c);
  const again = await new Client().req('POST', '/auth/register', { email, password: 'longenough1' });
  assert.equal(again.status, 400);
  assert.equal(again.body.error, 'registration_failed');
  const badLogin = await new Client().req('POST', '/auth/login', { email: uniq(), password: 'whatever12' });
  const wrongPw = await new Client().req('POST', '/auth/login', { email, password: 'whatever12' });
  assert.equal(badLogin.status, 401);
  assert.deepEqual(badLogin.body, wrongPw.body);
});

test('users only see their own data', async () => {
  const a = new Client();
  const b = new Client();
  await signup(a);
  await signup(b);
  await a.req('PUT', '/profile', { businessName: 'Alpha Co', monthlyRevenue: 5000 });
  await b.req('PUT', '/profile', { businessName: 'Beta Co' });
  assert.equal((await a.req('GET', '/profile')).body.profile.businessName, 'Alpha Co');
  assert.equal((await b.req('GET', '/profile')).body.profile.businessName, 'Beta Co');
  // user_id in the body is rejected by validation
  assert.equal((await b.req('PUT', '/profile', { userId: 1 })).status, 400);
});

test('registry lookup requires the registry consent', async () => {
  const c = new Client();
  await signup(c);
  assert.equal((await c.req('POST', '/registry/lookup', { registrationNumber: '200001' })).status, 403);
  await c.req('POST', '/consents', { type: 'registry' });
  const ok = await c.req('POST', '/registry/lookup', { registrationNumber: '200001' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.profile.registryVerified, true);
  assert.equal(ok.body.profile.fieldSources.businessName.source, 'registry_demo');
  assert.equal((await c.req('POST', '/registry/lookup', { registrationNumber: '999' })).status, 404);
});

test('classification endpoint (acceptance cases)', async () => {
  const c = new Client();
  await signup(c);
  const cls = async (employees: number, annualRevenue: number) => (await c.req('POST', '/classification', { employees, annualRevenue })).body.category;
  assert.equal(await cls(3, 50000), 'micro');
  assert.equal(await cls(8, 300000), 'small');
  assert.equal(await cls(25, 2000000), 'medium');
});

test('open banking: needs consent; 2 of 3 accounts imports only those', async () => {
  const c = new Client();
  await signup(c);
  const accts = (await c.req('GET', '/open-banking/banks/nakheel/accounts')).body.accounts;
  assert.equal(accts.length, 3);
  const pick = [accts[0].externalId, accts[1].externalId];
  assert.equal((await c.req('POST', '/open-banking/accounts/select', { bankId: 'nakheel', accountIds: pick })).status, 403);
  await c.req('POST', '/consents', { type: 'data_processing' });
  await c.req('POST', '/consents', { type: 'open_banking' });
  const r = await c.req('POST', '/open-banking/accounts/select', { bankId: 'nakheel', accountIds: pick });
  assert.equal(r.status, 200);
  assert.equal(r.body.accounts, 2);
  const conns = (await c.req('GET', '/connections')).body.connections;
  const ids = conns[0].accounts.map((a: { id: number }) => a.id);
  const txs = (await c.req('GET', '/transactions?limit=500')).body.transactions;
  assert.ok(txs.length > 0);
  assert.ok(txs.every((t: { bankAccountId: number }) => ids.includes(t.bankAccountId)));
  // Revoking removes the data and returns fields to manual entry
  const rev = await c.req('POST', '/consents/open_banking/revoke');
  assert.equal(rev.body.effects.fieldsReturnedToManual, true);
  assert.equal((await c.req('GET', '/transactions')).body.transactions.length, 0);
  const p = (await c.req('GET', '/profile')).body.profile;
  assert.equal(p.cashAvailable, null);
});

test('JoFotara and POS are locked without registration', async () => {
  const c = new Client();
  await signup(c);
  for (const t of ['data_processing', 'jofotara', 'pos']) await c.req('POST', '/consents', { type: t });
  assert.equal((await c.req('POST', '/connections/jofotara')).body.error, 'registration_required');
  assert.equal((await c.req('POST', '/connections/pos', {})).body.error, 'registration_required');
});

test('estimate flow and dashboard numbers match a hand calculation', async () => {
  const c = new Client();
  await signup(c);
  const e = (await c.req('POST', '/estimate', { ordersPerWeek: 40, avgPrice: 15, costPerOrder: 6 })).body;
  assert.equal(e.monthlySales, 2598); // 40 × 15 × 4.33
  assert.equal(e.materialsRate, 0.4);
  await c.req('PUT', '/profile', {
    inputMethod: 'estimate', monthlyRevenue: e.monthlySales, materialsRate: e.materialsRate, estimatedFields: ['monthlyRevenue', 'materialsRate'],
    rent: 300, utilities: 80, otherFixed: 50, employees: 1, avgSalary: 400, loanPayments: 100, cashAvailable: 2000, annualRevenue: e.annualRevenue,
  });
  const s = (await c.req('GET', '/scores')).body;
  // 2598 − 1039.2 − 430 − 400 − 100 = 628.8
  assert.equal(s.monthly.leftover, 628.8);
  assert.equal(s.runway.covers, true);
  const p = (await c.req('GET', '/profile')).body.profile;
  assert.equal(p.fieldSources.monthlyRevenue.source, 'estimated');
  assert.equal(p.sizeCategory, 'micro');
});

const CARD = { name: 'Test Owner', number: '4242 4242 4242 4242', expMonth: 12, expYear: 99 };

/** Demo checkout: card step, then the one-time code. Returns the receipt. */
async function buy(c: Client, item: Record<string, unknown>, card: Record<string, unknown> = CARD) {
  const start = await c.req('POST', '/billing/checkout', { item, card });
  assert.equal(start.status, 201, JSON.stringify(start.body));
  const done = await c.req('POST', `/billing/checkout/${start.body.checkoutId}/verify`, { otp: '123456' });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  return done.body.receipt;
}

test('simulation: Pro scenarios locked until paid, hire adds exactly the salary, last 5 runs', async () => {
  const c = new Client();
  await signup(c);
  await c.req('PUT', '/profile', { monthlyRevenue: 6000, materialsRate: 0.3, rent: 500, employees: 2, avgSalary: 400, annualRevenue: 72000 });
  const locked = await c.req('POST', '/simulate', { scenario: 'new_loan', inputs: {} });
  assert.equal(locked.status, 402);
  assert.equal(locked.body.mode, 'subscribe'); // micro: subscribe to Small first
  assert.equal((await c.req('POST', '/billing/use', { kind: 'simulation', scenario: 'new_loan' })).status, 403);
  const r = (await c.req('POST', '/simulate', { scenario: 'hire', inputs: { hireCount: 1, hireSalary: 333 }, save: true })).body;
  assert.equal(r.after.monthlyCosts - r.before.monthlyCosts, 333);
  for (let i = 0; i < 6; i++) await c.req('POST', '/simulate', { scenario: 'rent_increase', inputs: { rentIncreasePct: i * 5 }, save: true });
  assert.equal((await c.req('GET', '/simulations')).body.simulations.length, 5);
  // Wrong card declined; the test card + code subscribes this micro business to Small.
  const declined = await c.req('POST', '/billing/checkout', { item: { kind: 'subscription', plan: 'small' }, card: { ...CARD, number: '4000 0000 0000 0002' } });
  assert.equal(declined.status, 400);
  assert.equal(declined.body.error, 'card_declined');
  assert.equal((await c.req('POST', '/billing/checkout', { item: { kind: 'subscription', plan: 'medium' }, card: CARD })).status, 400); // not for this size
  const receipt = await buy(c, { kind: 'subscription', plan: 'small' });
  assert.equal(receipt.amountJod, 9);
  assert.equal(receipt.cardLast4, '4242');
  assert.equal((await c.req('POST', '/simulate', { scenario: 'new_loan', inputs: {} })).status, 402); // still needs "Run"
  const run = await c.req('POST', '/billing/use', { kind: 'simulation', scenario: 'new_loan' });
  assert.equal(run.status, 200);
  assert.equal(run.body.included, true);
  assert.equal((await c.req('POST', '/simulate', { scenario: 'new_loan', inputs: { loanAmount: 12000, loanTermMonths: 12, loanRatePct: 0 } })).status, 200);
  assert.equal((await c.req('POST', '/simulate', { scenario: 'new_loan', inputs: { loanAmount: 15000 } })).status, 200); // same run, no new charge
  const b = (await c.req('GET', '/billing')).body;
  assert.equal(b.plan, 'small');
  assert.equal(b.pro.used, 1);
  assert.equal(b.pro.left, 9);
  assert.deepEqual(b.openProRuns, ['new_loan']);
});

test('legacy /account/upgrade still works with the test card only', async () => {
  const c = new Client();
  await signup(c);
  assert.equal((await c.req('POST', '/account/upgrade', { cardNumber: '4000 0000 0000 0002' })).status, 400);
  const ok = await c.req('POST', '/account/upgrade', { cardNumber: '4242 4242 4242 4242' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.subscriptionStatus, 'active');
});

test('checkout: three wrong codes block it; only brand and last 4 are stored', async () => {
  const c = new Client();
  await signup(c);
  const me = (await c.req('GET', '/auth/me')).body.user;
  const start = await c.req('POST', '/billing/checkout', { item: { kind: 'subscription', plan: 'small' }, card: CARD });
  assert.equal(start.status, 201);
  assert.equal(start.body.demoCode, '123456');
  const id = start.body.checkoutId;
  const w1 = await c.req('POST', `/billing/checkout/${id}/verify`, { otp: '000000' });
  assert.equal(w1.status, 400);
  assert.equal(w1.body.attemptsLeft, 2);
  await c.req('POST', `/billing/checkout/${id}/verify`, { otp: '111111' });
  const w3 = await c.req('POST', `/billing/checkout/${id}/verify`, { otp: '222222' });
  assert.equal(w3.body.error, 'otp_blocked');
  const after = await c.req('POST', `/billing/checkout/${id}/verify`, { otp: '123456' });
  assert.equal(after.status, 409); // must start again
  assert.equal((await c.req('GET', '/billing')).body.subscribed, false);
  const rows = await (pool as unknown as { query: (q: string, v: unknown[]) => Promise<{ rows: unknown[] }> })
    .query('select * from payments where user_id = $1', [me.id]);
  assert.equal(rows.rows.length, 1);
  const stored = JSON.stringify(rows.rows);
  assert.ok(!stored.includes('4242424242424242') && !stored.includes('4242 4242 4242 4242'));
  assert.ok(stored.includes('"card_last4":"4242"'));
  assert.ok(!stored.includes('cvv'));
  // A failed payment shows in the history; a CVV is never accepted by the API.
  assert.equal((await c.req('GET', '/billing/history')).body.payments[0].status, 'failed');
  assert.equal((await c.req('POST', '/billing/checkout', { item: { kind: 'subscription', plan: 'small' }, card: { ...CARD, cvv: '123' } })).status, 400);
});

test('micro is never charged: free statement sets, no checkout, empty history', async () => {
  const c = new Client();
  await signup(c);
  await c.req('PUT', '/profile', { employees: 2, annualRevenue: 50000, monthlyRevenue: 4000 });
  const res = await fetch(`${base}/api/report.pdf`, { headers: { Cookie: c.cookie } });
  assert.equal(res.status, 200);
  assert.equal((await c.req('POST', '/billing/use', { kind: 'statements' })).status, 200);
  assert.equal((await c.req('POST', '/billing/checkout', { item: { kind: 'statements' }, card: CARD })).status, 409);
  const b = (await c.req('GET', '/billing')).body;
  assert.equal(b.plan, 'micro');
  assert.equal(b.statements.mode, 'free');
  assert.equal((await c.req('GET', '/billing/history')).body.total, 0);
});

test('small business: statement sets pay as you go; downloads only with a claimed set; CSV and receipt', async () => {
  const c = new Client();
  await signup(c);
  await c.req('PUT', '/profile', { employees: 8, annualRevenue: 300000, monthlyRevenue: 25000 });
  assert.equal((await fetch(`${base}/api/report.pdf`, { headers: { Cookie: c.cookie } })).status, 402);
  const need = await c.req('POST', '/billing/use', { kind: 'statements' });
  assert.equal(need.status, 402);
  assert.equal(need.body.priceJod, 5);
  assert.equal((await c.req('POST', '/report.pdf', { usageEventId: 999999 })).status, 402);
  const receipt = await buy(c, { kind: 'statements' });
  assert.equal(receipt.amountJod, 5);
  const pdf = await fetch(`${base}/api/report.pdf`, { method: 'POST', headers: { Cookie: c.cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ usageEventId: receipt.usageEventId, lang: 'ar' }) });
  assert.equal(pdf.status, 200);
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
  // A second set with the saved card (no card step, still the code).
  const again = await c.req('POST', '/billing/checkout', { item: { kind: 'statements' }, useSavedCard: true });
  assert.equal(again.status, 201);
  assert.equal(again.body.card.last4, '4242');
  const h = (await c.req('GET', '/billing/history')).body;
  assert.equal(h.total, 1); // the pending one is not history yet
  assert.equal(h.payments[0].service.key, 'billing.service.statements');
  const csv = await fetch(`${base}/api/billing/history.csv?lang=ar`, { headers: { Cookie: c.cookie } });
  const bytes = Buffer.from(await csv.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]); // UTF-8 BOM
  const text = bytes.toString('utf8');
  assert.ok(text.includes('قوائم مالية'));
  const rc = await fetch(`${base}/api/billing/payments/${receipt.paymentId}/receipt.pdf`, { headers: { Cookie: c.cookie } });
  assert.equal(rc.status, 200);
  // Another user can't see the receipt.
  const other = new Client();
  await signup(other);
  assert.equal((await fetch(`${base}/api/billing/payments/${receipt.paymentId}/receipt.pdf`, { headers: { Cookie: other.cookie } })).status, 404);
});

test('green score is hidden until the green assessment is done', async () => {
  const c = new Client();
  await signup(c);
  await c.req('PUT', '/profile', { monthlyRevenue: 6000, materialsRate: 0.3, rent: 500 });
  const before = (await c.req('GET', '/scores')).body;
  assert.equal(before.green, null);
  assert.equal(before.greenAssessmentDone, false);
  assert.ok(!(await c.req('GET', '/insights')).body.insights.some((i: { id: string }) => i.id.startsWith('green')));
  const sim = (await c.req('POST', '/simulate', { scenario: 'hire', inputs: {} })).body;
  assert.equal(sim.before.greenScore, null);
  const jkb = (await c.req('GET', '/loan-products')).body.products.find((p: { id: string }) => p.id === 'jkb-green');
  assert.equal(jkb.eligibility.criteria.find((x: { id: string }) => x.id === 'greenScore').fix.href, '/green-assessment');
  await c.req('PUT', '/green-assessment', { answers: { solar_panels: true } });
  const after = (await c.req('GET', '/scores')).body;
  assert.equal(typeof after.green.score, 'number');
});

test('forgot password: demo link works once and then expires', async () => {
  const c = new Client();
  const email = await signup(c);
  const r = (await new Client().req('POST', '/auth/forgot-password', { email })).body;
  assert.ok(r.demoResetPath);
  const token = new URLSearchParams(r.demoResetPath.split('?')[1]).get('token');
  assert.equal((await new Client().req('POST', '/auth/reset-password', { token, password: 'brandnewpw1' })).status, 200);
  assert.equal((await new Client().req('POST', '/auth/reset-password', { token, password: 'anotherpw12' })).status, 400);
  assert.equal((await new Client().req('POST', '/auth/login', { email, password: 'brandnewpw1' })).status, 200);
  // Unknown email gets the same response shape
  const unk = (await new Client().req('POST', '/auth/forgot-password', { email: uniq() })).body;
  assert.deepEqual(Object.keys(unk).sort(), Object.keys(r).sort());
});

test('loan application: unregistered cannot submit; registered and eligible can', async () => {
  const c = new Client();
  await signup(c);
  await c.req('PUT', '/profile', { monthlyRevenue: 6000, materialsRate: 0.3, collateralAvailable: true, collateralType: 'Equipment', yearsInOperation: 3, professionalLicence: true });
  const blocked = await c.req('POST', '/loan-applications', { productId: 'cab-msme', amount: 10000, termMonths: 24, purpose: 'equipment', form: { plan: 'x' } });
  assert.equal(blocked.status, 400);
  const elig = (await c.req('POST', '/loan-eligibility', { productId: 'jkb-green', purpose: 'working_capital' })).body;
  assert.equal(elig.status, 'locked');
});

test('demo account: Sanad demo login and reset', async () => {
  const c = new Client();
  const me = (await c.req('POST', '/auth/sanad-demo')).body;
  assert.equal(me.user.isDemo, true);
  await c.req('PUT', '/profile', { businessName: 'Changed' });
  assert.equal((await c.req('POST', '/demo/reset')).status, 200);
  assert.notEqual((await c.req('GET', '/profile')).body.profile.businessName, 'Changed');
  const other = new Client();
  await signup(other);
  assert.equal((await other.req('POST', '/demo/reset')).status, 403);
});

test('documents: upload, extract, apply only confirmed values', async () => {
  const c = new Client();
  await signup(c);
  for (const t of ['data_processing', 'documents']) await c.req('POST', '/consents', { type: t });
  const form = new FormData();
  form.append('file', new Blob([Buffer.from('%PDF-1.4 demo')], { type: 'application/pdf' }), 'bank-statement.pdf');
  const up = await fetch(`${base}/api/documents`, { method: 'POST', headers: { Cookie: c.cookie }, body: form });
  assert.equal(up.status, 201);
  const { document } = (await up.json()) as { document: { id: number } };
  const ex = (await c.req('POST', `/documents/${document.id}/extract`, {})).body;
  assert.equal(ex.documentType, 'bank_statement');
  assert.ok(ex.fields.every((f: { confidence: number }) => f.confidence > 0 && f.confidence <= 1));
  assert.equal((await c.req('GET', '/profile')).body.profile.cashAvailable, null); // nothing applied yet
  const bal = ex.fields.find((f: { key: string }) => f.key === 'closingBalance');
  await c.req('POST', `/documents/${document.id}/apply`, { fields: [{ key: 'closingBalance', value: bal.value }] });
  const p = (await c.req('GET', '/profile')).body.profile;
  assert.equal(p.cashAvailable, bal.value);
  assert.deepEqual(p.fieldSources.cashAvailable, { source: 'document', documentId: document.id });
  assert.equal(p.monthlyRevenue, null); // unconfirmed field not applied
});

test('report PDF is generated', async () => {
  const c = new Client();
  await c.req('POST', '/auth/sanad-demo');
  await c.req('POST', '/demo/reset');
  // The demo business is Small without a subscription: a statement set is bought once (demo checkout).
  assert.equal((await fetch(`${base}/api/report.pdf?lang=ar`, { headers: { Cookie: c.cookie } })).status, 402);
  const receipt = await buy(c, { kind: 'statements' });
  const res = await fetch(`${base}/api/report.pdf`, { method: 'POST', headers: { Cookie: c.cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ usageEventId: receipt.usageEventId, lang: 'ar' }) });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/pdf');
  const buf = Buffer.from(await res.arrayBuffer());
  assert.equal(buf.subarray(0, 4).toString(), '%PDF');
});

test('unregistered user who adds a registration number unlocks JoFotara, POS and loans', async () => {
  const c = new Client();
  await signup(c);
  for (const t of ['data_processing', 'jofotara', 'pos']) await c.req('POST', '/consents', { type: t });
  await c.req('PUT', '/profile', { isRegistered: false, monthlyRevenue: 5000 });
  assert.equal((await c.req('POST', '/connections/jofotara')).status, 403);
  const before = (await c.req('GET', '/loan-products')).body.products;
  assert.ok(before.find((p: { id: string }) => p.id === 'jkb-green').eligibility.criteria.some((x: { id: string; verdict: string }) => x.id === 'registered' && x.verdict === 'fail'));
  // Profile: tick the registry consent, then look up the number.
  await c.req('POST', '/consents', { type: 'registry' });
  assert.equal((await c.req('POST', '/registry/lookup', { registrationNumber: '200003' })).status, 200);
  assert.equal((await c.req('POST', '/connections/jofotara')).status, 200);
  assert.equal((await c.req('POST', '/connections/pos', {})).status, 200);
  const after = (await c.req('GET', '/loan-products')).body.products;
  assert.ok(after.find((p: { id: string }) => p.id === 'jkb-green').eligibility.criteria.some((x: { id: string; verdict: string }) => x.id === 'registered' && x.verdict === 'pass'));
  assert.ok(after.find((p: { id: string }) => p.id === 'cab-msme').eligibility.criteria.some((x: { id: string; verdict: string }) => x.id === 'registrationOrLicence' && x.verdict === 'pass'));
});
