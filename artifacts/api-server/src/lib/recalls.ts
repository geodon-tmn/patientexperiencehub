import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { appointmentTypes, appointments, db, patients, recallContacts } from '@workspace/db';
import { addDays, formatLongDate, instantToLocal, practiceNow, type RecallItem } from '@workspace/contracts';
import { getContent } from './settings';

const addMonths = (iso: string, months: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(d, last));
  return dt.toISOString().slice(0, 10);
};

/**
 * Patients due (or due within `aheadDays`) for a routine recall: their latest
 * completed visit of a type with a recall interval is old enough, they have no
 * upcoming appointment, and they have not declined or been snoozed.
 */
export async function recallsDue(aheadDays = 30): Promise<RecallItem[]> {
  const today = practiceNow().date;
  const completed = await db
    .select({
      patientId: appointments.patientId,
      startsAt: appointments.startsAt,
      label: appointmentTypes.label,
      months: appointmentTypes.recallMonths,
    })
    .from(appointments)
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, appointments.typeId))
    .where(and(eq(appointments.status, 'completed'), isNotNull(appointmentTypes.recallMonths)))
    .orderBy(desc(appointments.startsAt));
  const latest = new Map<string, (typeof completed)[number]>();
  for (const c of completed) if (!latest.has(c.patientId)) latest.set(c.patientId, c);
  if (!latest.size) return [];

  const ids = [...latest.keys()];
  const upcoming = await db
    .select({ patientId: appointments.patientId })
    .from(appointments)
    .where(and(inArray(appointments.patientId, ids), inArray(appointments.status, ['booked', 'confirmed']), sql`${appointments.startsAt} > now()`));
  const hasUpcoming = new Set(upcoming.map((u) => u.patientId));
  const people = await db.select().from(patients).where(inArray(patients.id, ids));
  const contacts = await db.select().from(recallContacts).where(inArray(recallContacts.patientId, ids)).orderBy(desc(recallContacts.createdAt));
  const content = await getContent();

  const out: RecallItem[] = [];
  for (const [pid, last] of latest) {
    if (hasUpcoming.has(pid)) continue;
    const lastVisit = instantToLocal(last.startsAt).date;
    const dueDate = addMonths(lastVisit, last.months!);
    if (dueDate > addDays(today, aheadDays)) continue;
    const mine = contacts.filter((c) => c.patientId === pid && c.dueDate === dueDate);
    const latestContact = mine[0];
    if (latestContact?.outcome === 'declined') continue;
    if (latestContact?.snoozeUntil && latestContact.snoozeUntil > today) continue;
    const p = people.find((x) => x.id === pid)!;
    const overdueDays = Math.round((Date.parse(today) - Date.parse(dueDate)) / 86_400_000);
    out.push({
      patient: { id: p.id, fullName: p.fullName, phone: p.phone, email: p.email },
      lastVisit,
      lastTypeLabel: last.label,
      dueDate,
      overdueDays,
      lastContact: latestContact
        ? { at: latestContact.createdAt.toISOString(), outcome: latestContact.outcome, note: latestContact.note }
        : null,
      contactAttempts: mine.length,
      message: `Hi ${p.fullName.split(/\s+/)[0]}, it’s time for your routine check-up at ${content.practice.name} — your last visit was on ${formatLongDate(lastVisit)}. Book online or call us on ${content.contact.phoneDisplay}.`,
    });
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
