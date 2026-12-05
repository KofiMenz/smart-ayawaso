import { Router } from 'express';
import { z } from 'zod';
import { Role, BillStatus, PaymentStatus } from '@prisma/client';
import { prisma, auth, allow, isAdmin, isRevenueStaff, audit, AuthRequest } from '../auth.js';

export const revenueRouter = Router();
const REVENUE = [Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN, Role.FINANCE, Role.REVENUE_OFFICER];

const canSeeAllAccounts = (role?: Role) => isAdmin(role) || role === Role.FINANCE || role === Role.REVENUE_OFFICER;

// ---------- Payer accounts ----------
revenueRouter.get('/accounts', auth, async (req: AuthRequest, res) => {
  const where = canSeeAllAccounts(req.user!.role) ? {} : { userId: req.user!.id };
  const rows = await prisma.payerAccount.findMany({ where, include: { _count: { select: { bills: true } } }, orderBy: { createdAt: 'desc' }, take: 100 });
  res.json(rows);
});
revenueRouter.get('/accounts/:id', auth, async (req: AuthRequest, res) => {
  const account = await prisma.payerAccount.findUnique({ where: { id: String(req.params.id) }, include: { bills: { orderBy: { createdAt: 'desc' } } } });
  if (!account) return res.status(404).json({ error: 'Account not found' });
  if (!canSeeAllAccounts(req.user!.role) && account.userId !== req.user!.id) return res.status(403).json({ error: 'Not your account' });
  res.json(account);
});
revenueRouter.patch('/accounts/:id', auth, async (req: AuthRequest, res) => {
  const account = await prisma.payerAccount.findUnique({ where: { id: String(req.params.id) } });
  if (!account) return res.status(404).json({ error: 'Account not found' });
  if (!canSeeAllAccounts(req.user!.role) && account.userId !== req.user!.id) return res.status(403).json({ error: 'Not your account' });
  const p = z.object({ phone: z.string().max(30).optional(), email: z.string().email().optional(), area: z.string().max(120).optional(), name: z.string().min(2).max(160).optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid account details', details: p.error.flatten() });
  const row = await prisma.payerAccount.update({ where: { id: account.id }, data: p.data });
  res.json(row);
});
revenueRouter.post('/accounts', auth, allow(...REVENUE, Role.ASSEMBLY_MEMBER), async (req: AuthRequest, res) => {
  const p = z.object({ accountNo: z.string().min(4), name: z.string().min(2), type: z.string().min(2), phone: z.string().optional(), email: z.string().email().optional(), area: z.string().optional(), userId: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid account details', details: p.error.flatten() });
  const row = await prisma.payerAccount.create({ data: p.data });
  await audit(req.user!.id, 'ACCOUNT_CREATED', 'PayerAccount', row.id);
  res.status(201).json(row);
});

// ---------- Bills ----------
revenueRouter.get('/bills', auth, async (req: AuthRequest, res) => {
  const accountId = req.query.accountId ? String(req.query.accountId) : undefined;
  const status = req.query.status ? String(req.query.status) as BillStatus : undefined;
  let allowed: string[] | null = null;
  if (!canSeeAllAccounts(req.user!.role)) {
    const mine = await prisma.payerAccount.findMany({ where: { userId: req.user!.id }, select: { id: true } });
    allowed = mine.map(m => m.id);
    if (accountId && !allowed.includes(accountId)) return res.json([]);
    if (allowed.length === 0) return res.json([]);
  }
  const where: Record<string, unknown> = { ...(status ? { status } : {}) };
  if (accountId && allowed) where.AND = [{ accountId }, { accountId: { in: allowed } }];
  else if (accountId) where.accountId = accountId;
  else if (allowed) where.accountId = { in: allowed };
  const rows = await prisma.bill.findMany({
    where,
    include: { account: { select: { accountNo: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 200
  });
  res.json(rows);
});
revenueRouter.get('/bills/:ref', auth, async (req: AuthRequest, res) => {
  const bill = await prisma.bill.findUnique({ where: { reference: String(req.params.ref).toUpperCase() }, include: { account: true } });
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  if (!canSeeAllAccounts(req.user!.role) && bill.account.userId !== req.user!.id) return res.status(403).json({ error: 'Not your bill' });
  res.json(bill);
});
revenueRouter.post('/bills', auth, allow(...REVENUE), async (req: AuthRequest, res) => {
  const p = z.object({ reference: z.string().min(4), accountId: z.string().min(1), category: z.string().min(2), description: z.string().optional(), amountPesewas: z.number().int().positive(), dueDate: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid bill details', details: p.error.flatten() });
  const row = await prisma.bill.create({ data: { ...p.data, reference: p.data.reference.toUpperCase(), dueDate: p.data.dueDate ? new Date(p.data.dueDate) : undefined } });
  await audit(req.user!.id, 'BILL_CREATED', 'Bill', row.id);
  res.status(201).json(row);
});

// Simulated mobile-money payment. NO real money moves — always returns a TEST receipt.
revenueRouter.post('/bills/:ref/pay', auth, async (req: AuthRequest, res) => {
  const p = z.object({ phone: z.string().regex(/^0\d{9}$/), network: z.enum(['MTN', 'Telecel', 'AT']) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid payment details — 10-digit phone starting with 0 and a valid network required' });
  const bill = await prisma.bill.findUnique({ where: { reference: String(req.params.ref).toUpperCase() }, include: { account: true } });
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  if (!canSeeAllAccounts(req.user!.role) && bill.account.userId !== req.user!.id) return res.status(403).json({ error: 'Not your bill' });
  if (bill.status === BillStatus.PAID) return res.status(409).json({ error: `Bill ${bill.reference} is already paid` });
  const reference = 'PAY-' + Date.now().toString(36).toUpperCase();
  const [txn] = await prisma.$transaction([
    prisma.revenueTransaction.create({
      data: {
        reference, payerName: bill.account.name, revenueCategory: bill.category,
        amountPesewas: bill.amountPesewas, status: PaymentStatus.PAID,
        provider: 'DEMO-' + p.data.network + '-MOMO', providerRef: 'TEST-' + reference,
        billId: bill.id, createdById: req.user!.id
      }
    }),
    prisma.bill.update({ where: { id: bill.id }, data: { status: BillStatus.PAID, paidAt: new Date() } })
  ]);
  await audit(req.user!.id, 'BILL_PAID_SIMULATED', 'Bill', bill.id, { reference });
  res.status(201).json({
    simulated: true, valid: false,
    receipt: { reference, billRef: bill.reference, category: bill.category, amountPesewas: bill.amountPesewas, currency: 'GHS', network: p.data.network, phone: p.data.phone, date: new Date().toISOString() },
    transaction: txn
  });
});

// ---------- Revenue transactions ----------
revenueRouter.get('/revenue/transactions', auth, allow(...REVENUE), async (req, res) => {
  const accountId = req.query.accountId ? String(req.query.accountId) : undefined;
  const rows = await prisma.revenueTransaction.findMany({
    where: accountId ? { bill: { accountId } } : {},
    orderBy: { createdAt: 'desc' }, take: 200,
    include: { bill: { select: { reference: true, account: { select: { accountNo: true, name: true } } } } }
  });
  res.json(rows);
});
revenueRouter.post('/revenue/transactions', auth, allow(...REVENUE), async (req: AuthRequest, res) => {
  const p = z.object({ reference: z.string().min(5), payerName: z.string().min(2), revenueCategory: z.string().min(2), amountPesewas: z.number().int().positive(), idempotencyKey: z.string().min(8) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid transaction details', details: p.error.flatten() });
  // This endpoint records a pending transaction only. It does NOT collect or confirm money.
  const row = await prisma.revenueTransaction.create({ data: { ...p.data, status: PaymentStatus.PENDING, createdById: req.user!.id } });
  await audit(req.user!.id, 'REVENUE_TRANSACTION_CREATED', 'RevenueTransaction', row.id);
  res.status(201).json(row);
});
