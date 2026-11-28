import { Router, type IRouter } from 'express';
import rateLimit from 'express-rate-limit';
import { and, eq, ne, sql } from 'drizzle-orm';
import { db, staffSessions, staffUsers } from '@workspace/db';
import { changePasswordSchema, loginSchema } from '@workspace/contracts';
import { DUMMY_HASH, hashPassword, verifyPassword } from '../lib/crypto';
import { HttpError, parse } from '../lib/http';
import { createSession, destroySession } from '../middlewares/auth';
import { audit } from '../lib/audit';

const router: IRouter = Router();

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'rate_limited', message: 'Too many sign-in attempts. Please wait 15 minutes.' },
  skip: () => process.env['DISABLE_RATE_LIMIT'] === '1',
});

const INVALID = 'Email or password is incorrect.';

router.post('/login', loginLimiter, async (req, res) => {
  const input = parse(loginSchema, req.body);
  const [user] = await db.select().from(staffUsers).where(eq(staffUsers.email, input.email));
  if (!user) {
    await verifyPassword(input.password, DUMMY_HASH);
    throw new HttpError(401, INVALID, 'invalid_credentials');
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new HttpError(423, `This account is temporarily locked after repeated failed sign-ins. Try again in ${LOCK_MINUTES} minutes or ask the practice owner.`, 'locked');
  }
  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok || !user.active) {
    const failures = user.failedLogins + 1;
    await db
      .update(staffUsers)
      .set({
        failedLogins: failures >= MAX_FAILURES ? 0 : failures,
        lockedUntil: failures >= MAX_FAILURES ? new Date(Date.now() + LOCK_MINUTES * 60_000) : user.lockedUntil,
      })
      .where(eq(staffUsers.id, user.id));
    await audit(req, { type: 'staff', id: user.id }, failures >= MAX_FAILURES ? 'auth.locked' : 'auth.login_failed', 'staff_user', user.id);
    throw new HttpError(401, INVALID, 'invalid_credentials');
  }
  await db
    .update(staffUsers)
    .set({ failedLogins: 0, lockedUntil: null, lastLoginAt: sql`now()` })
    .where(eq(staffUsers.id, user.id));
  await createSession(req, res, user.id);
  await audit(req, { type: 'staff', id: user.id }, 'auth.login', 'staff_user', user.id);
  res.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role, mustChangePassword: user.mustChangePassword },
  });
});

router.post('/logout', async (req, res) => {
  if (req.staff) await audit(req, { type: 'staff', id: req.staff.id }, 'auth.logout', 'staff_user', req.staff.id);
  await destroySession(req, res);
  res.status(204).end();
});

router.get('/me', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!req.staff) {
    res.json({ user: null });
    return;
  }
  const { sessionId: _s, ...user } = req.staff;
  res.json({ user });
});

router.post('/change-password', loginLimiter, async (req, res) => {
  if (!req.staff) throw new HttpError(401, 'Please sign in.', 'unauthenticated');
  const input = parse(changePasswordSchema, req.body);
  const [user] = await db.select().from(staffUsers).where(eq(staffUsers.id, req.staff.id));
  if (!user || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new HttpError(400, 'Your current password is incorrect.', 'bad_request', { currentPassword: 'Incorrect password' });
  }
  if (input.currentPassword === input.newPassword) {
    throw new HttpError(400, 'Choose a new password that is different from the current one.', 'bad_request');
  }
  await db
    .update(staffUsers)
    .set({ passwordHash: await hashPassword(input.newPassword), mustChangePassword: false, updatedAt: sql`now()` })
    .where(eq(staffUsers.id, user.id));
  // Sign out every other session for this user.
  await db
    .delete(staffSessions)
    .where(and(eq(staffSessions.userId, user.id), ne(staffSessions.id, req.staff.sessionId)));
  await audit(req, { type: 'staff', id: user.id }, 'auth.password_changed', 'staff_user', user.id);
  res.json({ ok: true });
});

export default router;
