import { Router, type IRouter } from 'express';
import { and, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { appointmentTypes, appointments, closures, db, feedbackRequests, intakeForms, patients, recallContacts, waitlistEntries } from '@workspace/db';
import {
  APPOINTMENT_STATUSES,
  addDays,
  dateStr,
  localToInstant,
  practiceNow,
  instantToLocal,
  toMinutes,
  weekdayOf,
  type AdvancedReport,
  type AppointmentStatus,
  type SummaryReport,
} from '@workspace/contracts';
import { getBookingSettings, getHours } from '../../lib/settings';
import { recallsDue } from '../../lib/recalls';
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

const bucket = (n: number, edges: [number, string][], last: string) => {
  for (const [max, label] of edges) if (n <= max) return label;
  return last;
};

router.get('/reports/advanced', async (req, res) => {
  const { from, to } = parse(rangeQuery, req.query);
  const { start, end } = rangeBounds(from, to);
  const [hours, settings] = await Promise.all([getHours(), getBookingSettings()]);

  const appts = await db
    .select({
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      status: appointments.status,
      source: appointments.source,
      createdAt: appointments.createdAt,
      cancelledAt: appointments.cancelledAt,
      confirmedBy: appointments.confirmedBy,
      confirmedAt: appointments.confirmedAt,
      intake: intakeForms.id,
    })
    .from(appointments)
    .leftJoin(intakeForms, eq(intakeForms.appointmentId, appointments.id))
    .where(and(gte(appointments.startsAt, start), lt(appointments.startsAt, end)));

  // Utilisation: booked chair-minutes over open chair-minutes.
  const closureRows = await db.select().from(closures).where(and(gte(closures.date, from), lt(closures.date, addDays(to, 1))));
  let openMinutes = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const h = hours.find((x) => x.weekday === weekdayOf(d));
    if (!h?.open || !h.close) continue;
    const cs = closureRows.filter((c) => c.date === d);
    if (cs.some((c) => !c.startTime)) continue;
    let mins = toMinutes(h.close) - toMinutes(h.open);
    for (const c of cs) {
      const s0 = Math.max(toMinutes(c.startTime!), toMinutes(h.open));
      const e0 = Math.min(toMinutes(c.endTime!), toMinutes(h.close));
      if (e0 > s0) mins -= e0 - s0;
    }
    openMinutes += Math.max(0, mins) * settings.chairs;
  }
  const active = appts.filter((a) => a.status !== 'cancelled');
  const bookedMinutes = active.reduce((s, a) => s + (a.endsAt.getTime() - a.startsAt.getTime()) / 60_000, 0);

  // Monthly trend.
  const months = new Map<string, AdvancedReport['monthly'][number]>();
  const month = (iso: string) => {
    const k = iso.slice(0, 7);
    if (!months.has(k)) months.set(k, { month: k, booked: 0, attended: 0, cancelled: 0, noShow: 0, newPatients: 0 });
    return months.get(k)!;
  };
  for (let d = from; d <= to; d = addDays(d, 28)) month(d);
  month(to);
  const heat = new Map<string, number>();
  const nsDay = new Map<number, { total: number; noShows: number }>();
  const lead = new Map<string, number>();
  const notice = new Map<string, number>();
  for (const a of appts) {
    const l = instantToLocal(a.startsAt);
    const m = month(l.date);
    if (a.status === 'cancelled') m.cancelled++;
    else m.booked++;
    if (a.status === 'completed' || a.status === 'arrived') m.attended++;
    if (a.status === 'no_show') m.noShow++;
    if (a.status !== 'cancelled') {
      const k = `${weekdayOf(l.date)}:${Math.floor(l.minutes / 60)}`;
      heat.set(k, (heat.get(k) ?? 0) + 1);
      const leadDays = (a.startsAt.getTime() - a.createdAt.getTime()) / 86_400_000;
      const b = bucket(leadDays, [[1, 'Same/next day'], [3, '2–3 days'], [7, '4–7 days'], [14, '1–2 weeks'], [30, '2–4 weeks']], 'Over a month');
      lead.set(b, (lead.get(b) ?? 0) + 1);
    }
    if (['completed', 'arrived', 'no_show'].includes(a.status)) {
      const w = weekdayOf(l.date);
      const v = nsDay.get(w) ?? { total: 0, noShows: 0 };
      v.total++;
      if (a.status === 'no_show') v.noShows++;
      nsDay.set(w, v);
    }
    if (a.status === 'cancelled' && a.cancelledAt) {
      const hrs = (a.startsAt.getTime() - a.cancelledAt.getTime()) / 3_600_000;
      const b = bucket(hrs, [[24, 'Under 24 hours'], [72, '1–3 days'], [168, '3–7 days']], 'Over a week');
      notice.set(b, (notice.get(b) ?? 0) + 1);
    }
  }
  const newPatientRows = await db
    .select({ createdAt: patients.createdAt })
    .from(patients)
    .where(and(gte(patients.createdAt, start), lt(patients.createdAt, end)));
  for (const p of newPatientRows) month(instantToLocal(p.createdAt).date).newPatients++;

  const eligibleIntake = active.filter((a) => ['booked', 'confirmed', 'arrived', 'completed'].includes(a.status));
  const confirmable = active.filter((a) => a.status !== 'booked' || a.startsAt.getTime() < Date.now());

  const wl = await db
    .select({ status: waitlistEntries.status, createdAt: waitlistEntries.createdAt })
    .from(waitlistEntries)
    .where(and(gte(waitlistEntries.createdAt, start), lt(waitlistEntries.createdAt, end)));
  const [{ n: waitingNow }] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(waitlistEntries).where(eq(waitlistEntries.status, 'waiting'));

  const fb = await db
    .select({ rating: feedbackRequests.rating, recommend: feedbackRequests.recommend, respondedAt: feedbackRequests.respondedAt })
    .from(feedbackRequests)
    .where(and(gte(feedbackRequests.createdAt, start), lt(feedbackRequests.createdAt, end)));
  const responses = fb.filter((f) => f.respondedAt);
  const ratings = responses.map((f) => f.rating!).filter((n) => n != null);
  const recs = responses.map((f) => f.recommend).filter((n): n is number => n != null);
  const nps = recs.length ? Math.round(((recs.filter((n) => n >= 9).length - recs.filter((n) => n <= 6).length) / recs.length) * 100) : null;

  const contacts = await db
    .select({ outcome: recallContacts.outcome, patientId: recallContacts.patientId })
    .from(recallContacts)
    .where(and(gte(recallContacts.createdAt, start), lt(recallContacts.createdAt, end)));
  const due = await recallsDue(0);

  const report: AdvancedReport = {
    from,
    to,
    utilisation: { openMinutes, bookedMinutes: Math.round(bookedMinutes), rate: openMinutes ? Math.min(1, bookedMinutes / openMinutes) : 0 },
    monthly: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    heatmap: [...heat.entries()].map(([k, count]) => ({ weekday: Number(k.split(':')[0]), hour: Number(k.split(':')[1]), count })),
    noShowByWeekday: [...nsDay.entries()].map(([weekday, v]) => ({ weekday, ...v })).sort((a, b) => a.weekday - b.weekday),
    leadTimeDays: ['Same/next day', '2–3 days', '4–7 days', '1–2 weeks', '2–4 weeks', 'Over a month'].map((b) => ({ bucket: b, count: lead.get(b) ?? 0 })),
    cancellationNotice: ['Under 24 hours', '1–3 days', '3–7 days', 'Over a week'].map((b) => ({ bucket: b, count: notice.get(b) ?? 0 })),
    onlineShare: appts.length ? appts.filter((a) => a.source === 'online').length / appts.length : 0,
    intake: { eligible: eligibleIntake.length, submitted: eligibleIntake.filter((a) => a.intake).length },
    attendanceConfirmed: {
      eligible: confirmable.length,
      confirmed: confirmable.filter((a) => a.confirmedAt).length,
      byPatient: confirmable.filter((a) => a.confirmedBy === 'patient').length,
    },
    waitlist: { joined: wl.length, booked: wl.filter((w) => w.status === 'booked').length, waitingNow },
    feedback: {
      requests: fb.length,
      responses: responses.length,
      averageRating: ratings.length ? Math.round((ratings.reduce((s, n) => s + n, 0) / ratings.length) * 10) / 10 : null,
      nps,
      lowRatings: ratings.filter((n) => n <= 3).length,
    },
    recalls: {
      due: due.length,
      contacted: new Set(contacts.map((c) => c.patientId)).size,
      booked: contacts.filter((c) => c.outcome === 'booked').length,
    },
  };
  res.json({ report });
});

router.get('/reports/monthly.csv', async (req, res) => {
  const { from, to } = parse(rangeQuery, req.query);
  const { start, end } = rangeBounds(from, to);
  const rows = await db
    .select({
      month: sql<string>`to_char(${appointments.startsAt} at time zone 'America/Barbados', 'YYYY-MM')`,
      status: appointments.status,
      n: sql<number>`count(*)`.mapWith(Number),
    })
    .from(appointments)
    .where(and(gte(appointments.startsAt, start), lt(appointments.startsAt, end)))
    .groupBy(sql`1`, appointments.status)
    .orderBy(sql`1`);
  const byMonth = new Map<string, Record<string, number>>();
  for (const r of rows) byMonth.set(r.month, { ...(byMonth.get(r.month) ?? {}), [r.status]: r.n });
  const lines = ['Month,Booked,Confirmed,Arrived,Completed,Cancelled,No-show'];
  for (const [m, v] of byMonth) lines.push([m, v.booked ?? 0, v.confirmed ?? 0, v.arrived ?? 0, v.completed ?? 0, v.cancelled ?? 0, v.no_show ?? 0].join(','));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="monthly-${from}-to-${to}.csv"`);
  res.send(lines.join('\r\n'));
});

export default router;
