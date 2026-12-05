import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient, Role, RecordStatus, PaymentStatus } from '@prisma/client';
import { z } from 'zod';

const app = express();
const prisma = new PrismaClient();
const port = Number(process.env.PORT || 4000);
const accessSecret = process.env.JWT_ACCESS_SECRET;
if (!accessSecret || accessSecret.length < 32) throw new Error('Set JWT_ACCESS_SECRET to a random secret of at least 32 characters.');

app.use(helmet());
app.use(cors({ origin: (process.env.CORS_ORIGIN || 'http://localhost:3000').split(','), credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

type AuthRequest = express.Request & { user?: { id: string; role: Role; email: string } };
const auth = (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try { req.user = jwt.verify(token, accessSecret!) as AuthRequest['user']; next(); }
  catch { return res.status(401).json({ error: 'Invalid or expired access token' }); }
};
const allow = (...roles: Role[]) => (req: AuthRequest, res: express.Response, next: express.NextFunction) =>
  req.user && roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Insufficient permission' });

app.get('/health', (_req, res) => res.json({ ok: true, service: 'SMART AYAWASO API', mode: 'starter' }));

app.post('/auth/register', async (req, res) => {
  const schema = z.object({ email: z.string().email(), fullName: z.string().min(2).max(120), password: z.string().min(12).max(128) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
  try {
    // Public self-registration is citizen-only. Staff accounts must be provisioned through an approved admin workflow.
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await prisma.user.create({ data: { ...parsed.data, passwordHash, role: Role.CITIZEN }, select: { id:true,email:true,fullName:true,role:true } });
    return res.status(201).json(user);
  } catch { return res.status(409).json({ error: 'An account with this email may already exist' }); }
});
app.post('/auth/login', async (req, res) => {
  const parsed = z.object({ email:z.string().email(), password:z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:'Invalid login details' });
  const user = await prisma.user.findUnique({ where:{email:parsed.data.email.toLowerCase()}, select:{id:true,email:true,fullName:true,passwordHash:true,role:true,active:true} });
  if (!user || !user.active || !(await bcrypt.compare(parsed.data.password,user.passwordHash))) return res.status(401).json({error:'Email or password is incorrect'});
  const token = jwt.sign({id:user.id,email:user.email,role:user.role}, accessSecret!, {expiresIn:'15m'});
  return res.json({ accessToken:token, user:{id:user.id,email:user.email,fullName:user.fullName,role:user.role}, tokenType:'Bearer', expiresIn:900 });
});

app.get('/businesses', auth, async (req, res) => {
  const q = String(req.query.q || '');
  const rows = await prisma.business.findMany({ where:q?{OR:[{name:{contains:q,mode:'insensitive'}},{area:{contains:q,mode:'insensitive'}},{businessNo:{contains:q,mode:'insensitive'}}]}:undefined, orderBy:{createdAt:'desc'}, take:100 });
  res.json(rows);
});
app.post('/businesses', auth, allow(Role.SUPER_ADMIN,Role.ASSEMBLY_ADMIN,Role.FINANCE,Role.REVENUE_OFFICER), async (req:AuthRequest,res) => {
  const p=z.object({businessNo:z.string().min(3),name:z.string().min(2),category:z.string().optional(),area:z.string().min(2),ownerName:z.string().optional(),phone:z.string().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Invalid business details',details:p.error.flatten()});
  const row=await prisma.business.create({data:p.data});
  await prisma.auditLog.create({data:{actorId:req.user!.id,action:'BUSINESS_CREATED',entityType:'Business',entityId:row.id}});
  res.status(201).json(row);
});
app.get('/issues', auth, async (_req,res) => res.json(await prisma.communityIssue.findMany({orderBy:{createdAt:'desc'},take:100})));
app.post('/issues', auth, async (req:AuthRequest,res) => {
  const p=z.object({title:z.string().min(4),description:z.string().max(2000).optional(),area:z.string().min(2),latitude:z.number().optional(),longitude:z.number().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Invalid issue details',details:p.error.flatten()});
  const row=await prisma.communityIssue.create({data:{...p.data,reference:'AF-'+Date.now(),reportedBy:req.user!.id}});
  await prisma.auditLog.create({data:{actorId:req.user!.id,action:'ISSUE_REPORTED',entityType:'CommunityIssue',entityId:row.id}});
  res.status(201).json(row);
});
app.patch('/issues/:id/status', auth, allow(Role.SUPER_ADMIN,Role.ASSEMBLY_ADMIN,Role.FIELD_OFFICER,Role.SANITATION_OFFICER), async (req:AuthRequest,res) => {
  const p=z.object({status:z.nativeEnum(RecordStatus)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Invalid status'});
  const row=await prisma.communityIssue.update({where:{id:req.params.id},data:{status:p.data.status}});
  await prisma.auditLog.create({data:{actorId:req.user!.id,action:'ISSUE_STATUS_CHANGED',entityType:'CommunityIssue',entityId:row.id,metadata:{status:p.data.status}}});
  res.json(row);
});
app.get('/revenue/transactions',auth,allow(Role.SUPER_ADMIN,Role.ASSEMBLY_ADMIN,Role.FINANCE,Role.REVENUE_OFFICER),async (_req,res)=>{
  res.json(await prisma.revenueTransaction.findMany({orderBy:{createdAt:'desc'},take:100}));
});
app.post('/revenue/transactions',auth,allow(Role.SUPER_ADMIN,Role.ASSEMBLY_ADMIN,Role.FINANCE,Role.REVENUE_OFFICER),async (req:AuthRequest,res)=>{
  const p=z.object({reference:z.string().min(5),payerName:z.string().min(2),revenueCategory:z.string().min(2),amountPesewas:z.number().int().positive(),idempotencyKey:z.string().min(8)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Invalid transaction details',details:p.error.flatten()});
  // This endpoint records a pending transaction only. It does NOT collect or confirm money.
  const row=await prisma.revenueTransaction.create({data:{...p.data,status:PaymentStatus.PENDING,createdById:req.user!.id}});
  await prisma.auditLog.create({data:{actorId:req.user!.id,action:'REVENUE_TRANSACTION_CREATED',entityType:'RevenueTransaction',entityId:row.id}});
  res.status(201).json(row);
});

app.use((err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
  console.error(err); res.status(500).json({error:'Unexpected server error'});
});
app.listen(port,()=>console.log(`SMART AYAWASO API listening on ${port}`));
