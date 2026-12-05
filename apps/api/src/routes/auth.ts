import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma, auth, allow, isAdmin, audit, signToken, AuthRequest } from '../auth.js';

export const authRouter = Router();

authRouter.post('/auth/register', async (req, res) => {
  const schema = z.object({ email: z.string().email(), fullName: z.string().min(2).max(120), password: z.string().min(12).max(128) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
  try {
    // Public self-registration is citizen-only and starts pending — an admin must activate the account before first sign-in.
    const { password, ...rest } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({ data: { ...rest, passwordHash, role: Role.CITIZEN, active: false }, select: { id: true, email: true, fullName: true, role: true } });
    return res.status(201).json({ ...user, pendingApproval: true });
  } catch { return res.status(409).json({ error: 'An account with this email may already exist' }); }
});

authRouter.post('/auth/login', async (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid login details' });
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() }, select: { id: true, email: true, fullName: true, passwordHash: true, role: true, active: true } });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect' });
  if (!user.active) return res.status(403).json({ error: 'Account pending approval — an Assembly admin must activate it before you can sign in' });
  const token = signToken(user);
  return res.json({ accessToken: token, user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role }, tokenType: 'Bearer', expiresIn: 900 });
});

authRouter.get('/auth/me', auth, async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { id: true, email: true, fullName: true, role: true, phone: true, area: true, active: true } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

authRouter.patch('/users/me', auth, async (req: AuthRequest, res) => {
  const schema = z.object({ fullName: z.string().min(2).max(120).optional(), phone: z.string().max(30).optional(), area: z.string().max(120).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid profile details', details: parsed.error.flatten() });
  const user = await prisma.user.update({ where: { id: req.user!.id }, data: parsed.data, select: { id: true, email: true, fullName: true, role: true, phone: true, area: true } });
  res.json(user);
});

authRouter.post('/auth/change-password', auth, async (req: AuthRequest, res) => {
  const schema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(12).max(128) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'New password must be at least 12 characters' });
  const row = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { passwordHash: true } });
  if (!row || !(await bcrypt.compare(parsed.data.currentPassword, row.passwordHash))) return res.status(401).json({ error: 'Current password is incorrect' });
  await prisma.user.update({ where: { id: req.user!.id }, data: { passwordHash: await bcrypt.hash(parsed.data.newPassword, 12) } });
  await audit(req.user!.id, 'PASSWORD_CHANGED', 'User', req.user!.id);
  res.json({ changed: true });
});

authRouter.get('/users', auth, allow(Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN), async (_req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, fullName: true, role: true, phone: true, area: true, active: true },
    orderBy: { fullName: 'asc' }, take: 200
  });
  res.json(users);
});

authRouter.post('/users', auth, allow(Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN), async (req: AuthRequest, res) => {
  const schema = z.object({
    email: z.string().email(),
    fullName: z.string().min(2).max(120),
    password: z.string().min(12).max(128),
    role: z.nativeEnum(Role),
    phone: z.string().max(30).optional(),
    area: z.string().max(120).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid user details', details: parsed.error.flatten() });
  if (isAdmin(parsed.data.role) && !isAdmin(req.user!.role)) return res.status(403).json({ error: 'Cannot create admin accounts' });
  try {
    const { password, ...rest } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({ data: { ...rest, passwordHash }, select: { id: true, email: true, fullName: true, role: true } });
    await audit(req.user!.id, 'USER_CREATED', 'User', user.id, { role: user.role });
    res.status(201).json(user);
  } catch { return res.status(409).json({ error: 'An account with this email may already exist' }); }
});

authRouter.patch('/users/:id', auth, allow(Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN), async (req: AuthRequest, res) => {
  const schema = z.object({ fullName: z.string().min(2).max(120).optional(), phone: z.string().max(30).optional(), area: z.string().max(120).optional(), active: z.boolean().optional(), role: z.nativeEnum(Role).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid user update', details: parsed.error.flatten() });
  if (parsed.data.role && isAdmin(parsed.data.role) && !isAdmin(req.user!.role)) return res.status(403).json({ error: 'Cannot grant admin role' });
  const user = await prisma.user.update({ where: { id: String(req.params.id) }, data: parsed.data, select: { id: true, email: true, fullName: true, role: true, active: true } });
  await audit(req.user!.id, 'USER_UPDATED', 'User', user.id);
  res.json(user);
});
