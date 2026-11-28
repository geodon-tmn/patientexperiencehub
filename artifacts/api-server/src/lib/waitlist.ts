import { and, asc, eq, inArray } from 'drizzle-orm';
import { appointmentTypes, db, patients, waitlistEntries } from '@workspace/db';
import { addDays, practiceNow, toMinutes, weekdayOf, type WaitlistEntry, type WaitlistStatus } from '@workspace/contracts';
import { loadRange, slotsForDate } from './availability';
import { getBookingSettings } from './settings';

type Row = typeof waitlistEntries.$inferSelect;

const fitsTime = (t: string, pref: string) =>
  pref === 'any' || (pref === 'morning' ? toMinutes(t) < 12 * 60 : toMinutes(t) >= 12 * 60);

/** Compute up to `limit` free slots per entry, loading availability once. */
export async function matchesFor(entries: (Row & { duration: number })[], limit = 3) {
  const result = new Map<string, { date: string; time: string }[]>();
  const waiting = entries.filter((e) => e.status === 'waiting');
  if (!waiting.length) return result;
  const settings = await getBookingSettings();
  const today = practiceNow().date;
  const horizon = addDays(today, Math.min(settings.daysAhead, 62));
  const from = waiting.reduce((m, e) => (e.earliestDate < m ? e.earliestDate : m), horizon);
  const start = from < today ? today : from;
  const end = waiting.reduce((m, e) => (e.latestDate > m ? e.latestDate : m), start);
  const last = end > horizon ? horizon : end;
  if (start > last) return result;
  const ctx = await loadRange(start, last);
  for (const e of waiting) {
    const found: { date: string; time: string }[] = [];
    const s = e.earliestDate < today ? today : e.earliestDate;
    const l = e.latestDate > last ? last : e.latestDate;
    for (let d = s; d <= l && found.length < limit; d = addDays(d, 1)) {
      if (e.days.length && !e.days.includes(weekdayOf(d))) continue;
      for (const t of slotsForDate(ctx, d, e.duration)) {
        if (fitsTime(t, e.timeOfDay)) found.push({ date: d, time: t });
        if (found.length >= limit) break;
      }
    }
    result.set(e.id, found);
  }
  return result;
}

export async function listWaitlist(statuses: WaitlistStatus[]): Promise<WaitlistEntry[]> {
  const rows = await db
    .select({ w: waitlistEntries, p: patients, label: appointmentTypes.label, duration: appointmentTypes.durationMinutes })
    .from(waitlistEntries)
    .innerJoin(patients, eq(patients.id, waitlistEntries.patientId))
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, waitlistEntries.typeId))
    .where(inArray(waitlistEntries.status, statuses))
    .orderBy(asc(waitlistEntries.createdAt));
  const matches = await matchesFor(rows.map((r) => ({ ...r.w, duration: r.duration })));
  return rows.map((r) => ({
    id: r.w.id,
    patient: { id: r.p.id, fullName: r.p.fullName, phone: r.p.phone },
    typeId: r.w.typeId,
    typeLabel: r.label,
    earliestDate: r.w.earliestDate,
    latestDate: r.w.latestDate,
    days: r.w.days,
    timeOfDay: r.w.timeOfDay as WaitlistEntry['timeOfDay'],
    notes: r.w.notes,
    status: r.w.status,
    source: r.w.source,
    createdAt: r.w.createdAt.toISOString(),
    lastContactedAt: r.w.lastContactedAt?.toISOString() ?? null,
    matches: matches.get(r.w.id) ?? [],
  }));
}

export async function expireWaitlist() {
  const today = practiceNow().date;
  const rows = await db.select({ id: waitlistEntries.id, latest: waitlistEntries.latestDate }).from(waitlistEntries).where(eq(waitlistEntries.status, 'waiting'));
  const expired = rows.filter((r) => r.latest < today).map((r) => r.id);
  if (expired.length) await db.update(waitlistEntries).set({ status: 'expired' }).where(and(inArray(waitlistEntries.id, expired)));
  return expired.length;
}
