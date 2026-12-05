import { Router } from 'express';
import { z } from 'zod';
import { Role, RecordStatus } from '@prisma/client';
import { prisma, auth, allow, isAdmin, audit, AuthRequest } from '../auth.js';

export const coreRouter = Router();
const STAFF = [Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN, Role.FINANCE, Role.REVENUE_OFFICER];

// ---------- Businesses ----------
coreRouter.get('/businesses', auth, async (req, res) => {
  const q = String(req.query.q || '');
  const rows = await prisma.business.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { area: { contains: q, mode: 'insensitive' } }, { businessNo: { contains: q, mode: 'insensitive' } }] } : undefined,
    orderBy: { createdAt: 'desc' }, take: 100
  });
  res.json(rows);
});
coreRouter.post('/businesses', auth, allow(...STAFF), async (req: AuthRequest, res) => {
  const p = z.object({ businessNo: z.string().min(3), name: z.string().min(2), category: z.string().optional(), area: z.string().min(2), ownerName: z.string().optional(), phone: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid business details', details: p.error.flatten() });
  const row = await prisma.business.create({ data: p.data });
  await audit(req.user!.id, 'BUSINESS_CREATED', 'Business', row.id);
  res.status(201).json(row);
});
coreRouter.patch('/businesses/:id/status', auth, allow(...STAFF), async (req: AuthRequest, res) => {
  const p = z.object({ status: z.nativeEnum(RecordStatus) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid status' });
  const row = await prisma.business.update({ where: { id: String(req.params.id) }, data: { status: p.data.status } });
  await audit(req.user!.id, 'BUSINESS_STATUS_CHANGED', 'Business', row.id, { status: p.data.status });
  res.json(row);
});

// ---------- Community issues ----------
coreRouter.get('/issues', auth, async (req, res) => {
  const status = req.query.status ? String(req.query.status) : undefined;
  const assignee = req.query.assignee ? String(req.query.assignee) : undefined;
  const rows = await prisma.communityIssue.findMany({
    where: {
      ...(status ? { status: status as RecordStatus } : {}),
      ...(assignee ? { assignedTo: { contains: assignee, mode: 'insensitive' } } : {})
    },
    orderBy: { createdAt: 'desc' }, take: 200,
    include: { assignments: { include: { officer: { select: { id: true, fullName: true } } } } }
  });
  res.json(rows);
});
coreRouter.post('/issues', auth, async (req: AuthRequest, res) => {
  const p = z.object({
    title: z.string().min(4), description: z.string().max(2000).optional(), area: z.string().min(2),
    latitude: z.number().optional(), longitude: z.number().optional(), photoUrl: z.string().max(2000).optional()
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid issue details', details: p.error.flatten() });
  const row = await prisma.communityIssue.create({ data: { ...p.data, reference: 'AF-' + Date.now().toString(36).toUpperCase(), reportedBy: req.user!.id } });
  await audit(req.user!.id, 'ISSUE_REPORTED', 'CommunityIssue', row.id);
  res.status(201).json(row);
});
coreRouter.patch('/issues/:id/status', auth, allow(Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN, Role.FIELD_OFFICER, Role.SANITATION_OFFICER), async (req: AuthRequest, res) => {
  const p = z.object({ status: z.nativeEnum(RecordStatus) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid status' });
  const row = await prisma.communityIssue.update({ where: { id: String(req.params.id) }, data: { status: p.data.status } });
  await audit(req.user!.id, 'ISSUE_STATUS_CHANGED', 'CommunityIssue', row.id, { status: p.data.status });
  res.json(row);
});
coreRouter.post('/issues/:id/assign', auth, allow(Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN), async (req: AuthRequest, res) => {
  const p = z.object({ officerId: z.string().min(1) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'officerId is required' });
  const issue = await prisma.communityIssue.findUnique({ where: { id: String(req.params.id) } });
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  const officer = await prisma.user.findUnique({ where: { id: p.data.officerId } });
  if (!officer || officer.role !== Role.FIELD_OFFICER) return res.status(400).json({ error: 'Assignee must be a field officer' });
  const [assignment] = await prisma.$transaction([
    prisma.assignment.create({ data: { issueId: issue.id, officerId: officer.id, assignedById: req.user!.id } }),
    prisma.communityIssue.update({ where: { id: issue.id }, data: { status: RecordStatus.ASSIGNED, assignedTo: officer.fullName } }),
    prisma.notification.create({
      data: {
        userId: officer.id,
        title: 'New task assigned',
        body: `You have been assigned "${issue.title}" in ${issue.area}.`
      }
    })
  ]);
  await audit(req.user!.id, 'ISSUE_ASSIGNED', 'CommunityIssue', issue.id, { officerId: officer.id });
  res.status(201).json(assignment);
});

// ---------- Field officers ----------
coreRouter.get('/officers', auth, allow(Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN, Role.FIELD_OFFICER, Role.SANITATION_OFFICER, Role.FINANCE, Role.REVENUE_OFFICER), async (_req, res) => {
  const officers = await prisma.user.findMany({
    where: { role: Role.FIELD_OFFICER, active: true },
    select: {
      id: true, fullName: true, phone: true, area: true,
      _count: { select: { officerTasks: { where: { issue: { status: { notIn: [RecordStatus.RESOLVED, RecordStatus.CLOSED] } } } }, notifications: { where: { read: false } } } }
    },
    orderBy: { fullName: 'asc' }
  });
  res.json(officers.map(o => ({ id: o.id, name: o.fullName, phone: o.phone, area: o.area, openTasks: o._count.officerTasks, unread: o._count.notifications })));
});

// ---------- Notifications ----------
coreRouter.get('/notifications', auth, async (req: AuthRequest, res) => {
  const rows = await prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, take: 100 });
  res.json(rows);
});
coreRouter.post('/notifications/:id/read', auth, async (req: AuthRequest, res) => {
  const row = await prisma.notification.updateMany({ where: { id: String(req.params.id), userId: req.user!.id }, data: { read: true } });
  res.json({ updated: row.count });
});
coreRouter.post('/notifications/read-all', auth, async (req: AuthRequest, res) => {
  const row = await prisma.notification.updateMany({ where: { userId: req.user!.id, read: false }, data: { read: true } });
  res.json({ updated: row.count });
});
