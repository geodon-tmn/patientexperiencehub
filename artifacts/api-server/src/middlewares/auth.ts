import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt, sql } from 'drizzle-orm';
import { db, staffSessions, staffUsers } from '@workspace/db';
import type { StaffRole } from '@workspace/contracts';
import { randomToken, sha256 } from '../lib/crypto';
import { HttpError } from '../lib/http';

export const SESSION_COOKIE = 'cd_session';
const SESSION_HOURS = 12;
const IDLE_MINUTES = 120;

export interface StaffContext {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  mustChangePassword: boolean;
  sessionId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      staff?: StaffContext;
    }
  }
}

const isProd = () => process.env['NODE_ENV'] === 'production';

export function cookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    secure: isProd(),
    sameSite: 'strict' as const,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export async function createSession(req: Request, res: Response, userId: string) {
  const token = randomToken(32);
  await db.insert(staffSessions).values({
    id: sha256(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_HOURS * 3600_000),
    ip: req.ip ?? null,
    userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
  });
  res.cookie(SESSION_COOKIE, token, cookieOptions(SESSION_HOURS * 3600_000));
}

export async function destroySession(req: Request, res: Response) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token === 'string') await db.delete(staffSessions).where(eq(staffSessions.id, sha256(token)));
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(0), maxAge: undefined });
}

/** Loads req.staff when a valid session cookie is present. Never rejects. */
export async function loadSession(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || token.length < 20) return next();
  const id = sha256(token);
  const idleCutoff = new Date(Date.now() - IDLE_MINUTES * 60_000);
  const [row] = await db
    .select({
      sessionId: staffSessions.id,
      lastSeenAt: staffSessions.lastSeenAt,
      id: staffUsers.id,
      name: staffUsers.name,
      email: staffUsers.email,
      role: staffUsers.role,
      active: staffUsers.active,
      mustChangePassword: staffUsers.mustChangePassword,
    })
    .from(staffSessions)
    .innerJoin(staffUsers, eq(staffUsers.id, staffSessions.userId))
    .where(and(eq(staffSessions.id, id), gt(staffSessions.expiresAt, new Date())));
  if (!row || !row.active || row.lastSeenAt < idleCutoff) {
    if (row) await db.delete(staffSessions).where(eq(staffSessions.id, id));
    return next();
  }
  // Touch at most once a minute.
  if (Date.now() - row.lastSeenAt.getTime() > 60_000) {
    await db.update(staffSessions).set({ lastSeenAt: sql`now()` }).where(eq(staffSessions.id, id));
  }
  req.staff = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    mustChangePassword: row.mustChangePassword,
    sessionId: row.sessionId,
  };
  next();
}

export function requireStaff(req: Request, _res: Response, next: NextFunction) {
  if (!req.staff) throw new HttpError(401, 'Please sign in.', 'unauthenticated');
  if (req.staff.mustChangePassword) throw new HttpError(403, 'Please set a new password first.', 'password_change_required');
  next();
}

export function requireOwner(req: Request, _res: Response, next: NextFunction) {
  if (req.staff?.role !== 'owner') throw new HttpError(403, 'Only the practice owner can do this.', 'forbidden');
  next();
}

/**
 * CSRF defence in depth. Session cookies are SameSite=Strict; in addition,
 * state-changing requests must be JSON (which a cross-site form cannot send
 * without a CORS preflight) and, when an Origin header is present, it must
 * match this host.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const ct = req.get('content-type') ?? '';
  // Only POST can be sent cross-site by a plain HTML form; PUT/PATCH/DELETE
  // always require a CORS preflight, which is not granted.
  if (req.method === 'POST' && !ct.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Requests must be JSON.', 'unsupported_media_type');
  }
  const origin = req.get('origin');
  if (origin) {
    const allowed = (process.env['ALLOWED_ORIGINS'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    let host = '';
    try {
      host = new URL(origin).host;
    } catch {
      /* invalid origin */
    }
    const fwdHost = req.get('x-forwarded-host') ?? req.get('host');
    if (host !== fwdHost && !allowed.includes(origin)) {
      throw new HttpError(403, 'Cross-site request blocked.', 'forbidden');
    }
  }
  next();
}
