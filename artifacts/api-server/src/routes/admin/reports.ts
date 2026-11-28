import { Router, type IRouter } from 'express';
import { and, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { appointmentTypes, appointments, db, patients } from '@workspace/db';
import {
  APPOINTMENT_STATUSES,
  addDays,
  dateStr,
  localToInstant,
  practiceNow,
  type AppointmentStatus,
  type SummaryReport,
} from '@workspace/contracts';
import { badRequest, parse } from '../../lib/http';

const router: IRouter = Router();

export const rangeQuery = z.object({ from: dateStr, to: dateStr });

export function rangeBounds(from: string, to: string) {
  if (to < from || addDays(from, 731) < to) throw badRequest('Choose a range of up to two years.');
  return { start: localToInstant(from, '00:00'), end: localToInstant(addDays(to, 1), '00:00') };
}

router.get('/reports/summary', async (req, res) => {
  const { from, to } = parse(rangeQuery, req.query);
  const { start, end } = rangeBounds(from, to);
  const inRange = and(gte(appointments.startsAt, start), lt(appointments.startsAt, end));

  const statusRows = await db
    .select({ status: appointments.status, n: sql<number>`count(*)`.mapWith(Number) })
    .from(appointments)
    .where(inRange)
    .groupBy(appointments.status);
  const byStatus = Object.fromEntries(APPOINTMENT_STATUSES.map((s) => [s, 0])) as Record<AppointmentStatus, number>;
  for (const r of statusRows) byStatus[r.status] = r.n;
  const total = statusRows.reduce((s, r) => s + r.n, 0);

  const typeRows = await db
    .select({ typeId: appointments.typeId, label: appointmentTypes.label, n: sql<number>`count(*)`.mapWith(Number) })
    .from(appointments)
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, appointments.typeId))
    .where(and(inRange, sql`${appointments.status} <> 'cancelled'`))
    .groupBy(appointments.typeId, appointmentTypes.label)
    .orderBy(sql`count(*) desc`);

  const sourceRows = await db
    .select({ source: appointments.source, n: sql<number>`count(*)`.mapWith(Number) })
    .from(appointments)
    .where(inRange)
    .groupBy(appointments.source);

  const [{ n: newPatients }] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(patients)
    .where(and(gte(patients.createdAt, start), lt(patients.createdAt, end)));

  const today = practiceNow().date;
  const [{ n: upcoming7Days }] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(appointments)
    .where(
      and(
        gte(appointments.startsAt, new Date()),
        lt(appointments.startsAt, localToInstant(addDays(today, 8), '00:00')),
        inArray(appointments.status, ['booked', 'confirmed']),
      ),
    );

  const attended = byStatus.completed + byStatus.arrived;
  const resolved = attended + byStatus.no_show;
  const report: SummaryReport = {
    from,
    to,
    total,
    byStatus,
    byType: typeRows.map((r) => ({ typeId: r.typeId, label: r.label, count: r.n })),
    bySource: {
      online: sourceRows.find((r) => r.source === 'online')?.n ?? 0,
      staff: sourceRows.find((r) => r.source === 'staff')?.n ?? 0,
    },
    noShowRate: resolved ? byStatus.no_show / resolved : 0,
    cancellationRate: total ? byStatus.cancelled / total : 0,
    newPatients,
    upcoming7Days,
  };
  res.json({ report });
});

export default router;
