import type { Request } from 'express';
import { auditLog, db } from '@workspace/db';

type Actor = { type: 'staff' | 'patient' | 'system'; id?: string | null };

export async function audit(
  req: Request | null,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>,
  tx: Pick<typeof db, 'insert'> = db,
) {
  await tx.insert(auditLog).values({
    actorType: actor.type,
    actorId: actor.id ?? null,
    action,
    entityType,
    entityId,
    details: details ?? null,
    ip: req?.ip ?? null,
  });
}

export const staffActor = (req: Request): Actor => ({ type: 'staff', id: req.staff?.id });
