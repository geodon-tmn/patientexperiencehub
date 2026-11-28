import { Router, type IRouter } from 'express';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { auditLog, db, staffSessions, staffUsers } from '@workspace/db';
import { createStaffSchema, updateStaffSchema, type AuditEntry, type StaffUser } from '@workspace/contracts';
import { badRequest, conflict, notFound, parse } from '../../lib/http';
import { hashPassword, temporaryPassword } from '../../lib/crypto';
import { audit, staffActor } from '../../lib/audit';
import { requireOwner } from '../../middlewares/auth';

const router: IRouter = Router();
router.use(['/staff', '/audit'], requireOwner);

const toStaff = (u: typeof staffUsers.$inferSelect): StaffUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  active: u.active,
  mustChangePassword: u.mustChangePassword,
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
});

router.get('/staff', async (_req, res) => {
  const rows = await db.select().from(staffUsers).orderBy(asc(staffUsers.name));
  res.json({ staff: rows.map(toStaff) });
});

router.post('/staff', async (req, res) => {
  const input = parse(createStaffSchema, req.body);
  const [exists] = await db.select({ id: staffUsers.id }).from(staffUsers).where(eq(staffUsers.email, input.email));
  if (exists) throw conflict('A staff member with that email already exists.');
  const password = temporaryPassword();
  const [u] = await db
    .insert(staffUsers)
    .values({ ...input, passwordHash: await hashPassword(password), mustChangePassword: true })
    .returning();
  await audit(req, staffActor(req), 'staff.create', 'staff_user', u.id, { email: u.email, role: u.role });
  res.status(201).json({ staff: toStaff(u), temporaryPassword: password });
});

router.patch('/staff/:id', async (req, res) => {
  const id = z.string().uuid().parse(req.params['id']);
  const input = parse(updateStaffSchema, req.body);
  if (id === req.staff!.id && (input.active === false || input.role === 'staff')) {
    throw badRequest('You cannot deactivate or demote your own account.');
  }
  const [u] = await db.update(staffUsers).set({ ...input, updatedAt: sql`now()` }).where(eq(staffUsers.id, id)).returning();
  if (!u) throw notFound('Staff member not found');
  if (input.active === false) await db.delete(staffSessions).where(eq(staffSessions.userId, id));
  await audit(req, staffActor(req), 'staff.update', 'staff_user', id, input);
  res.json({ staff: toStaff(u) });
});

router.post('/staff/:id/reset-password', async (req, res) => {
  const id = z.string().uuid().parse(req.params['id']);
  const password = temporaryPassword();
  const [u] = await db
    .update(staffUsers)
    .set({ passwordHash: await hashPassword(password), mustChangePassword: true, failedLogins: 0, lockedUntil: null, updatedAt: sql`now()` })
    .where(eq(staffUsers.id, id))
    .returning();
  if (!u) throw notFound('Staff member not found');
  await db.delete(staffSessions).where(eq(staffSessions.userId, id));
  await audit(req, staffActor(req), 'staff.reset_password', 'staff_user', id);
  res.json({ staff: toStaff(u), temporaryPassword: password });
});

router.get('/audit', async (req, res) => {
  const { before } = parse(z.object({ before: z.coerce.number().int().optional() }), req.query);
  const rows = await db
    .select({ l: auditLog, name: staffUsers.name })
    .from(auditLog)
    .leftJoin(staffUsers, eq(staffUsers.id, auditLog.actorId))
    .where(before ? sql`${auditLog.id} < ${before}` : undefined)
    .orderBy(desc(auditLog.id))
    .limit(100);
  const entries: AuditEntry[] = rows.map((r) => ({
    id: r.l.id,
    at: r.l.createdAt.toISOString(),
    actorType: r.l.actorType,
    actorName: r.name,
    action: r.l.action,
    entityType: r.l.entityType,
    entityId: r.l.entityId,
    details: (r.l.details as Record<string, unknown>) ?? null,
  }));
  res.json({ entries });
});

export default router;
