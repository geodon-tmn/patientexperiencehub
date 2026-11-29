import { and, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { appointmentTypes, appointments, db, feedbackRequests, patients, waitlistEntries } from '@workspace/db';
import { formatLongDate, formatTime12, instantToLocal } from '@workspace/contracts';
import { enqueue, renderMessage } from './notifications';
import { ensureFeedbackRequest } from './appointments';
import { recallsDue } from './recalls';
import { expireWaitlist, listWaitlist } from './waitlist';
import { getContent } from './settings';
import { logger } from './logger';

/**
 * Background automation. Every step is idempotent (dedupe keys), so it is
 * safe to run as often as you like — on a timer, at startup, or from
 * `pnpm --filter @workspace/api-server run jobs` on a scheduled deployment.
 */
export async function runJobs() {
  const out = { attendance: 0, feedback: 0, recalls: 0, waitlistOffers: 0, waitlistExpired: 0 };
  const content = await getContent();

  // 1. Attendance confirmation requests for visits in the next 48 hours.
  const soon = await db
    .select({ a: appointments, p: patients, label: appointmentTypes.label })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, appointments.typeId))
    .where(and(
      eq(appointments.status, 'booked'),
      gte(appointments.startsAt, new Date(Date.now() + 2 * 3600_000)),
      lt(appointments.startsAt, new Date(Date.now() + 48 * 3600_000)),
    ));
  for (const r of soon) {
    const { date, time } = instantToLocal(r.a.startsAt);
    const row = await enqueue({
      kind: 'attendance_request',
      appointmentId: r.a.id,
      patientId: r.p.id,
      to: r.p.phone,
      body: renderMessage('attendance_request', {
        practiceName: content.practice.name, firstName: r.p.fullName.split(/\s+/)[0], typeLabel: r.label,
        date, time, reference: r.a.reference, manageUrl: null,
      }),
      dedupeKey: `attend:${r.a.id}:${r.a.startsAt.toISOString()}`,
    });
    if (row) out.attendance++;
  }

  // 2. Feedback requests for visits completed in the last 14 days.
  const done = await db
    .select({ a: appointments })
    .from(appointments)
    .leftJoin(feedbackRequests, eq(feedbackRequests.appointmentId, appointments.id))
    .where(and(eq(appointments.status, 'completed'), isNull(feedbackRequests.id), gte(appointments.startsAt, new Date(Date.now() - 14 * 86_400_000))));
  for (const r of done) if (await ensureFeedbackRequest(r.a)) out.feedback++;

  // 3. Recall reminders once a recall is due.
  for (const r of await recallsDue(0)) {
    const row = await enqueue({
      kind: 'recall_reminder', appointmentId: null, patientId: r.patient.id, to: r.patient.phone,
      body: r.message, dedupeKey: `recall:${r.patient.id}:${r.dueDate}`,
    });
    if (row) out.recalls++;
  }

  // 4. Waiting list: expire old entries, then offer newly-free slots.
  out.waitlistExpired = await expireWaitlist();
  for (const e of await listWaitlist(['waiting'])) {
    const first = e.matches[0];
    if (!first) continue;
    const row = await enqueue({
      kind: 'waitlist_offer', appointmentId: null, patientId: e.patient.id, to: e.patient.phone,
      body: `Hi ${e.patient.fullName.split(/\s+/)[0]}, a ${e.typeLabel} appointment has opened at ${content.practice.name} on ${formatLongDate(first.date)} at ${formatTime12(first.time)}. Call ${content.contact.phoneDisplay} to take it.`,
      dedupeKey: `waitlist:${e.id}:${first.date}:${first.time}`,
    });
    if (row) {
      out.waitlistOffers++;
      await db.update(waitlistEntries).set({ updatedAt: sql`now()` }).where(inArray(waitlistEntries.id, [e.id]));
    }
  }
  return out;
}

let running = false;
export function scheduleJobs(intervalMinutes = 15) {
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await runJobs();
      if (Object.values(r).some((n) => n > 0)) logger.info(r, 'Automation run');
    } catch (err) {
      logger.error({ err }, 'Automation run failed');
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 10_000).unref();
  setInterval(tick, intervalMinutes * 60_000).unref();
}
