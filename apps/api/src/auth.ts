import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient, Role } from '@prisma/client';

export const prisma = new PrismaClient();
const accessSecret = process.env.JWT_ACCESS_SECRET!;

export type AuthRequest = Request & { user?: { id: string; role: Role; email: string } };

export const auth = (req: AuthRequest, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try { req.user = jwt.verify(token, accessSecret) as AuthRequest['user']; next(); }
  catch { return res.status(401).json({ error: 'Invalid or expired access token' }); }
};

export const allow = (...roles: Role[]) => (req: AuthRequest, res: Response, next: NextFunction) =>
  req.user && roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Insufficient permission' });

const ADMIN_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN];
const REVENUE_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN, Role.FINANCE, Role.REVENUE_OFFICER];
export const isAdmin = (role?: Role) => !!role && ADMIN_ROLES.includes(role);
export const isRevenueStaff = (role?: Role) => !!role && REVENUE_ROLES.includes(role);

export const audit = (actorId: string | undefined, action: string, entityType: string, entityId?: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType, entityId, metadata: metadata as object | undefined } }).catch(() => {});

export const signToken = (user: { id: string; email: string; role: Role }) =>
  jwt.sign({ id: user.id, email: user.email, role: user.role }, accessSecret, { expiresIn: '15m' });
