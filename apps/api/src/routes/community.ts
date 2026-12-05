import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma, auth, allow, audit, AuthRequest } from '../auth.js';

export const communityRouter = Router();
const STAFF: Role[] = [Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN, Role.SANITATION_OFFICER, Role.ASSEMBLY_MEMBER];

// ---------- Announcements ----------
communityRouter.get('/announcements', auth, async (_req, res) => {
  res.json(await prisma.announcement.findMany({ where: { published: true }, orderBy: { createdAt: 'desc' }, take: 100 }));
});
communityRouter.post('/announcements', auth, allow(...STAFF), async (req: AuthRequest, res) => {
  const p = z.object({ title: z.string().min(4), body: z.string().min(4), category: z.string().optional(), eventDate: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid announcement', details: p.error.flatten() });
  const row = await prisma.announcement.create({ data: p.data });
  await audit(req.user!.id, 'ANNOUNCEMENT_CREATED', 'Announcement', row.id);
  res.status(201).json(row);
});

// ---------- Polls ----------
communityRouter.get('/polls/active', auth, async (req: AuthRequest, res) => {
  const poll = await prisma.poll.findFirst({
    where: { active: true },
    orderBy: { createdAt: 'desc' },
    include: { options: { orderBy: { label: 'asc' } }, votes: { where: { userId: req.user!.id }, select: { optionId: true } } }
  });
  if (!poll) return res.json(null);
  const total = poll.options.reduce((s, o) => s + o.votes, 0);
  res.json({ ...poll, totalVotes: total, myVote: poll.votes[0]?.optionId ?? null });
});
communityRouter.post('/polls/:id/vote', auth, async (req: AuthRequest, res) => {
  const p = z.object({ optionId: z.string().min(1) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'optionId is required' });
  const option = await prisma.pollOption.findUnique({ where: { id: p.data.optionId }, include: { poll: true } });
  if (!option || option.pollId !== String(req.params.id) || !option.poll.active) return res.status(404).json({ error: 'Poll option not found' });
  try {
    await prisma.$transaction([
      prisma.pollVote.create({ data: { pollId: option.pollId, optionId: option.id, userId: req.user!.id } }),
      prisma.pollOption.update({ where: { id: option.id }, data: { votes: { increment: 1 } } })
    ]);
  } catch { return res.status(409).json({ error: 'You have already voted in this poll' }); }
  await audit(req.user!.id, 'POLL_VOTE', 'Poll', option.pollId, { optionId: option.id });
  res.status(201).json({ voted: true });
});

// ---------- Feedback ----------
communityRouter.get('/feedback', auth, async (_req, res) => {
  res.json(await prisma.feedback.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }));
});
communityRouter.post('/feedback', auth, async (req: AuthRequest, res) => {
  const p = z.object({ title: z.string().min(3).max(160), message: z.string().min(4).max(2000) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid feedback', details: p.error.flatten() });
  const row = await prisma.feedback.create({ data: { ...p.data, authorId: req.user!.id } });
  res.status(201).json(row);
});

// ---------- Sanitation pickup requests ----------
communityRouter.get('/pickup-requests', auth, async (req: AuthRequest, res) => {
  const where = STAFF.includes(req.user!.role) ? {} : { requestedById: req.user!.id };
  res.json(await prisma.pickupRequest.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 }));
});
communityRouter.post('/pickup-requests', auth, async (req: AuthRequest, res) => {
  const p = z.object({ area: z.string().min(2).max(160), wasteType: z.string().min(2).max(80) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid pickup request', details: p.error.flatten() });
  const row = await prisma.pickupRequest.create({ data: { ...p.data, requestedById: req.user!.id } });
  await audit(req.user!.id, 'PICKUP_REQUESTED', 'PickupRequest', row.id);
  res.status(201).json(row);
});
communityRouter.patch('/pickup-requests/:id/status', auth, allow(...STAFF), async (req: AuthRequest, res) => {
  const p = z.object({ status: z.enum(['REQUESTED', 'SCHEDULED', 'COMPLETED', 'CANCELLED']) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid status' });
  const row = await prisma.pickupRequest.update({ where: { id: String(req.params.id) }, data: { status: p.data.status } });
  await audit(req.user!.id, 'PICKUP_STATUS_CHANGED', 'PickupRequest', row.id, { status: p.data.status });
  res.json(row);
});

// ---------- Sanitation schedule ----------
communityRouter.get('/sanitation/schedule', auth, async (_req, res) => {
  res.json(await prisma.sanitationSchedule.findMany({ orderBy: { createdAt: 'asc' } }));
});
communityRouter.patch('/sanitation/schedule/:id', auth, allow(...STAFF), async (req: AuthRequest, res) => {
  const p = z.object({ status: z.enum(['Scheduled', 'In progress', 'Completed']) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid status' });
  const row = await prisma.sanitationSchedule.update({ where: { id: String(req.params.id) }, data: { status: p.data.status } });
  await audit(req.user!.id, 'SCHEDULE_STATUS_CHANGED', 'SanitationSchedule', row.id, { status: p.data.status });
  res.json(row);
});

// ---------- Audit logs (admin) ----------
communityRouter.get('/audit-logs', auth, allow(Role.SUPER_ADMIN, Role.ASSEMBLY_ADMIN), async (req, res) => {
  const take = Math.min(Number(req.query.take) || 100, 500);
  res.json(await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take, include: { actor: { select: { fullName: true, email: true } } } }));
});
