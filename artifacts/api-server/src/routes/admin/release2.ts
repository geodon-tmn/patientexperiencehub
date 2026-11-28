import { Router, type IRouter } from 'express';
import { and, desc, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  appointmentTypes,
  appointments,
  db,
  feedbackRequests,
  intakeForms,
  notificationOutbox,
  patients,
  recallContacts,
  staffUsers,
  waitlistEntries,
} from '@workspace/db';
import {
  WAITLIST_STATUSES,
  adminWaitlistSchema,
  dateStr,
  instantToLocal,
  recallContactSchema,
  timeStr,
  type FeedbackItem,
  type IntakeRecord,
  type OutboxMessage,
  type WaitlistStatus,
} from '@workspace/contracts';
import { badRequest, conflict, HttpError, notFound, parse } from '../../lib/http';
import { createAppointment, getType, toAdmin } from '../../lib/appointments';
import { decryptIntake, intakeAvailable } from '../../lib/intake';
import { listWaitlist } from '../../lib/waitlist';
import { recallsDue } from '../../lib/recalls';
import { runJobs } from '../../lib/jobs';
import { audit, staffActor } from '../../lib/audit';

const router: IRouter = Router();
const uuid = z.string().uuid();

/* --------------------------------------------------------------- intake */

router.get('/appointments/:id/intake', async (req, res) => {
  const id = uuid.parse(req.params['id']);
  const [row] = await db
    .select({ f: intakeForms, reviewer: staffUsers.name })
    .from(intakeForms)
    .leftJoin(staffUsers, eq(staffUsers.id, intakeForms.reviewedBy))
    .where(eq(intakeForms.appointmentId, id));
  if (!row) throw notFound('No intake form has been submitted for this appointment.');
  if (!intakeAvailable()) throw new HttpError(503, 'The intake encryption key is not configured.', 'intake_disabled');
  const record: IntakeRecord = {
    appointmentId: id,
    submittedAt: row.f.submittedAt.toISOString(),
    reviewedAt: row.f.reviewedAt?.toISOString() ?? null,
    reviewedByName: row.reviewer,
    hasAlerts: row.f.hasAlerts,
    answers: decryptIntake(row.f),
  };
  await audit(req, staffActor(req), 'intake.view', 'appointment', id);
  res.json({ intake: record });
});

router.post('/appointments/:id/intake/review', async (req, res) => {
  const id = uuid.parse(req.params['id']);
  const [row] = await db
    .update(intakeForms)
    .set({ reviewedAt: sql`now()`, reviewedBy: req.staff!.id })
    .where(eq(intakeForms.appointmentId, id))
    .returning({ id: intakeForms.id });
  if (!row) throw notFound('No intake form for this appointment.');
  await audit(req, staffActor(req), 'intake.review', 'appointment', id);
  res.json({ ok: true });
});

/* ------------------------------------------------------------- waitlist */

router.get('/waitlist', async (req, res) => {
  const q = parse(z.object({ status: z.string().optional() }), req.query);
  const statuses = (q.status?.split(',') ?? ['waiting']).filter((s): s is WaitlistStatus =>
    (WAITLIST_STATUSES as readonly string[]).includes(s));
  res.json({ entries: await listWaitlist(statuses.length ? statuses : ['waiting']) });
});

router.post('/waitlist', async (req, res) => {
  const input = parse(adminWaitlistSchema, req.body);
  const type = await getType(input.typeId);
  if (!type) throw badRequest('Appointment type not found');
  const [p] = await db.select({ id: patients.id }).from(patients).where(eq(patients.id, input.patientId));
  if (!p) throw notFound('Patient not found');
  const [entry] = await db
    .insert(waitlistEntries)
    .values({ ...input, notes: input.notes || null, source: 'staff' })
    .returning();
  await audit(req, staffActor(req), 'waitlist.add', 'waitlist', entry.id);
  res.status(201).json({ id: entry.id });
});

router.patch('/waitlist/:id', async (req, res) => {
  const id = uuid.parse(req.params['id']);
  const input = parse(z.object({ status: z.enum(WAITLIST_STATUSES).optional(), contacted: z.boolean().optional() }), req.body);
  const [row] = await db
    .update(waitlistEntries)
    .set({
      ...(input.status ? { status: input.status } : {}),
      ...(input.contacted ? { lastContactedAt: sql`now()` } : {}),
      updatedAt: sql`now()`,
    })
    .where(eq(waitlistEntries.id, id))
    .returning();
  if (!row) throw notFound('Entry not found');
  await audit(req, staffActor(req), 'waitlist.update', 'waitlist', id, input);
  res.json({ ok: true });
});

router.post('/waitlist/:id/book', async (req, res) => {
  const id = uuid.parse(req.params['id']);
  const input = parse(z.object({ date: dateStr, time: timeStr }), req.body);
  const [entry] = await db.select().from(waitlistEntries).where(eq(waitlistEntries.id, id));
  if (!entry) throw notFound('Entry not found');
  if (entry.status !== 'waiting') throw conflict('This person is no longer on the waiting list.');
  const type = await getType(entry.typeId);
  if (!type) throw badRequest('Appointment type not found');
  const { appt, patient } = await createAppointment({
    type,
    date: input.date,
    time: input.time,
    patient: { id: entry.patientId },
    source: 'staff',
    staffNotes: entry.notes ? `From waiting list: ${entry.notes}` : 'Booked from waiting list',
    createdBy: req.staff!.id,
  });
  await db
    .update(waitlistEntries)
    .set({ status: 'booked', bookedAppointmentId: appt.id, updatedAt: sql`now()` })
    .where(eq(waitlistEntries.id, id));
  await audit(req, staffActor(req), 'waitlist.book', 'waitlist', id, { reference: appt.reference });
  res.status(201).json({ appointment: toAdmin(appt, patient, type.label) });
});

/* ------------------------------------------------------------- feedback */

router.get('/feedback', async (req, res) => {
  const q = parse(z.object({ filter: z.enum(['responses', 'attention', 'pending']).default('responses') }), req.query);
  const cond =
    q.filter === 'pending'
      ? sql`${feedbackRequests.respondedAt} is null`
      : q.filter === 'attention'
        ? sql`${feedbackRequests.respondedAt} is not null and ${feedbackRequests.resolvedAt} is null and (${feedbackRequests.rating} <= 3 or ${feedbackRequests.wantsContact})`
        : isNotNull(feedbackRequests.respondedAt);
  const rows = await db
    .select({ f: feedbackRequests, a: appointments, p: patients, label: appointmentTypes.label })
    .from(feedbackRequests)
    .innerJoin(appointments, eq(appointments.id, feedbackRequests.appointmentId))
    .innerJoin(patients, eq(patients.id, feedbackRequests.patientId))
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, appointments.typeId))
    .where(cond)
    .orderBy(desc(feedbackRequests.createdAt))
    .limit(300);
  const items: FeedbackItem[] = rows.map((r) => ({
    id: r.f.id,
    appointmentId: r.a.id,
    patient: { id: r.p.id, fullName: r.p.fullName, phone: r.p.phone },
    typeLabel: r.label,
    date: instantToLocal(r.a.startsAt).date,
    rating: r.f.rating,
    recommend: r.f.recommend,
    comment: r.f.comment,
    wantsContact: r.f.wantsContact,
    respondedAt: r.f.respondedAt?.toISOString() ?? null,
    resolvedAt: r.f.resolvedAt?.toISOString() ?? null,
    link: `/feedback/${r.f.token}`,
  }));
  res.json({ items });
});

router.post('/feedback/:id/resolve', async (req, res) => {
  const id = uuid.parse(req.params['id']);
  const [row] = await db
    .update(feedbackRequests)
    .set({ resolvedAt: sql`now()`, resolvedBy: req.staff!.id })
    .where(eq(feedbackRequests.id, id))
    .returning({ id: feedbackRequests.id });
  if (!row) throw notFound();
  await audit(req, staffActor(req), 'feedback.resolve', 'feedback', id);
  res.json({ ok: true });
});

/* -------------------------------------------------------------- recalls */

router.get('/recalls', async (req, res) => {
  const q = parse(z.object({ ahead: z.coerce.number().int().min(0).max(120).default(30) }), req.query);
  res.json({ items: await recallsDue(q.ahead) });
});

router.post('/recalls/:patientId/contact', async (req, res) => {
  const patientId = uuid.parse(req.params['patientId']);
  const input = parse(recallContactSchema, req.body);
  if (input.outcome === 'snoozed' && !input.snoozeUntil) throw badRequest('Choose a date to snooze until.');
  await db.insert(recallContacts).values({
    patientId,
    dueDate: input.dueDate,
    outcome: input.outcome,
    note: input.note || null,
    snoozeUntil: input.outcome === 'snoozed' ? input.snoozeUntil! : null,
    staffId: req.staff!.id,
  });
  await audit(req, staffActor(req), 'recall.contact', 'patient', patientId, { outcome: input.outcome });
  res.status(201).json({ ok: true });
});

/* ------------------------------------------------------------- messages */

router.get('/messages', async (req, res) => {
  const q = parse(z.object({ show: z.enum(['todo', 'all']).default('todo') }), req.query);
  const manualKinds = ['attendance_request', 'feedback_request', 'recall_reminder', 'waitlist_offer'];
  const rows = await db
    .select({ m: notificationOutbox, p: patients, ref: appointments.reference, handler: staffUsers.name })
    .from(notificationOutbox)
    .leftJoin(patients, eq(patients.id, notificationOutbox.patientId))
    .leftJoin(appointments, eq(appointments.id, notificationOutbox.appointmentId))
    .leftJoin(staffUsers, eq(staffUsers.id, notificationOutbox.handledBy))
    .where(
      q.show === 'todo'
        ? and(eq(notificationOutbox.status, 'disabled'), inArray(notificationOutbox.kind, manualKinds), sql`${notificationOutbox.handledAt} is null`, gte(notificationOutbox.createdAt, new Date(Date.now() - 21 * 86_400_000)))
        : undefined,
    )
    .orderBy(desc(notificationOutbox.createdAt))
    .limit(300);
  const items: OutboxMessage[] = rows.map((r) => ({
    id: r.m.id,
    kind: r.m.kind,
    status: r.m.status,
    channel: r.m.channel,
    dueAt: r.m.dueAt.toISOString(),
    body: r.m.body,
    patient: r.p ? { id: r.p.id, fullName: r.p.fullName, phone: r.p.phone } : null,
    appointmentRef: r.ref,
    handledAt: r.m.handledAt?.toISOString() ?? null,
    handledByName: r.handler,
  }));
  res.json({ items });
});

router.post('/messages/:id/handled', async (req, res) => {
  const id = uuid.parse(req.params['id']);
  const input = parse(z.object({ handled: z.boolean().default(true) }), req.body ?? {});
  const [row] = await db
    .update(notificationOutbox)
    .set(input.handled ? { handledAt: sql`now()`, handledBy: req.staff!.id } : { handledAt: null, handledBy: null })
    .where(eq(notificationOutbox.id, id))
    .returning({ id: notificationOutbox.id, kind: notificationOutbox.kind, patientId: notificationOutbox.patientId });
  if (!row) throw notFound();
  if (input.handled && row.kind === 'waitlist_offer' && row.patientId) {
    await db
      .update(waitlistEntries)
      .set({ lastContactedAt: sql`now()` })
      .where(and(eq(waitlistEntries.patientId, row.patientId), eq(waitlistEntries.status, 'waiting')));
  }
  await audit(req, staffActor(req), 'message.handled', 'message', id, { handled: input.handled });
  res.json({ ok: true });
});

router.post('/automation/run', async (req, res) => {
  const result = await runJobs();
  await audit(req, staffActor(req), 'automation.run', 'system', null, result);
  res.json({ result });
});

export default router;
