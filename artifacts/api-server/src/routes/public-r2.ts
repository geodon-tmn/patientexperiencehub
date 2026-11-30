import { Router, type IRouter } from 'express';
import rateLimit from 'express-rate-limit';
import { eq, sql } from 'drizzle-orm';
import { appointmentTypes, appointments, db, feedbackRequests, intakeForms, patients, waitlistEntries } from '@workspace/db';
import {
  addDays,
  feedbackSchema,
  instantToLocal,
  intakeSchema,
  joinWaitlistSchema,
  normalisePhone,
  practiceNow,
  type PublicFeedbackRequest,
} from '@workspace/contracts';
import { badRequest, HttpError, notFound, parse } from '../lib/http';
import { confirmAttendance, findByToken, getType, toManaged } from '../lib/appointments';
import { encryptIntake, intakeAvailable, intakeHasAlerts } from '../lib/intake';
import { getBookingSettings, getContent } from '../lib/settings';
import { randomToken, sha256 } from '../lib/crypto';
import { audit } from '../lib/audit';

const router: IRouter = Router();
const writeLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'rate_limited', message: 'Too many requests. Please wait a few minutes and try again.' },
  skip: () => process.env['DISABLE_RATE_LIMIT'] === '1',
});

/* -------------------------------------------------- attendance + intake */

router.post('/manage/:token/confirm', writeLimiter, async (req, res) => {
  const appt = await findByToken(String(req.params['token']));
  if (appt.status !== 'booked' || appt.startsAt.getTime() < Date.now()) {
    throw new HttpError(409, 'This appointment cannot be confirmed online.', 'change_blocked');
  }
  const updated = await confirmAttendance(appt, 'patient');
  await audit(req, { type: 'patient' }, 'appointment.confirm', 'appointment', appt.id, { reference: appt.reference });
  res.json(await toManaged(updated));
});

router.post('/manage/:token/intake', writeLimiter, async (req, res) => {
  const appt = await findByToken(String(req.params['token']));
  if (!intakeAvailable()) throw new HttpError(503, 'Online forms are not available right now. Please complete the form at the practice.', 'intake_disabled');
  if (!['booked', 'confirmed'].includes(appt.status) || appt.startsAt.getTime() < Date.now()) {
    throw new HttpError(409, 'The form can only be completed before your appointment.', 'change_blocked');
  }
  const answers = parse(intakeSchema, req.body);
  if (answers.dateOfBirth > practiceNow().date) throw badRequest('Date of birth cannot be in the future.', { dateOfBirth: 'Check the date of birth.' });
  const enc = encryptIntake(answers);
  const hasAlerts = intakeHasAlerts(answers);
  await db
    .insert(intakeForms)
    .values({ appointmentId: appt.id, patientId: appt.patientId, ...enc, hasAlerts })
    .onConflictDoUpdate({
      target: intakeForms.appointmentId,
      set: { ...enc, hasAlerts, submittedAt: sql`now()`, reviewedAt: null, reviewedBy: null },
    });
  // Never log the answers themselves.
  await audit(req, { type: 'patient' }, 'intake.submit', 'appointment', appt.id, { reference: appt.reference });
  res.json(await toManaged(appt));
});

/* ------------------------------------------------------------- feedback */

async function findFeedback(token: string) {
  if (!token || token.length < 16 || token.length > 64) throw notFound('Feedback link not found');
  const [row] = await db
    .select({ f: feedbackRequests, a: appointments, p: patients, label: appointmentTypes.label })
    .from(feedbackRequests)
    .innerJoin(appointments, eq(appointments.id, feedbackRequests.appointmentId))
    .innerJoin(patients, eq(patients.id, feedbackRequests.patientId))
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, appointments.typeId))
    .where(eq(feedbackRequests.token, token));
  if (!row) throw notFound('This feedback link is not valid.');
  return row;
}

router.get('/feedback/:token', async (req, res) => {
  const r = await findFeedback(String(req.params['token']));
  const content = await getContent();
  const body: PublicFeedbackRequest = {
    practiceName: content.practice.name,
    firstName: r.p.fullName.split(/\s+/)[0],
    typeLabel: r.label,
    date: instantToLocal(r.a.startsAt).date,
    submitted: !!r.f.respondedAt,
  };
  res.set('Cache-Control', 'no-store');
  res.json(body);
});

router.post('/feedback/:token', writeLimiter, async (req, res) => {
  const r = await findFeedback(String(req.params['token']));
  if (r.f.respondedAt) throw new HttpError(409, 'Thank you — we already have your feedback for this visit.', 'already_submitted');
  const input = parse(feedbackSchema, req.body);
  await db
    .update(feedbackRequests)
    .set({ rating: input.rating, recommend: input.recommend ?? null, comment: input.comment || null, wantsContact: input.wantsContact, respondedAt: sql`now()` })
    .where(eq(feedbackRequests.id, r.f.id));
  await audit(req, { type: 'patient' }, 'feedback.submit', 'appointment', r.a.id, { reference: r.a.reference, rating: input.rating });
  res.json({ ok: true });
});

/* ------------------------------------------------------------- waitlist */

router.post('/waitlist', writeLimiter, async (req, res) => {
  const input = parse(joinWaitlistSchema, req.body);
  if (input.website) throw badRequest('Invalid request');
  const type = await getType(input.typeId);
  if (!type || !type.active || !type.bookableOnline) throw badRequest('That appointment type is not available online.');
  const settings = await getBookingSettings();
  const today = practiceNow().date;
  if (input.earliestDate < today) throw badRequest('Choose dates from today onwards.', { earliestDate: 'Choose today or later.' });
  if (input.latestDate > addDays(today, Math.max(settings.daysAhead, 90))) throw badRequest('Choose dates within the next three months.', { latestDate: 'Too far ahead.' });

  const phoneNormalized = normalisePhone(input.phone);
  const [existing] = await db
    .select()
    .from(patients)
    .where(sql`${patients.phoneNormalized} = ${phoneNormalized} and lower(${patients.fullName}) = lower(${input.fullName})`);
  const patient =
    existing ??
    (await db.insert(patients).values({ fullName: input.fullName, phone: input.phone, phoneNormalized }).returning())[0];
  const token = randomToken(24);
  const [entry] = await db
    .insert(waitlistEntries)
    .values({
      patientId: patient.id,
      typeId: type.id,
      earliestDate: input.earliestDate,
      latestDate: input.latestDate,
      days: input.days,
      timeOfDay: input.timeOfDay,
      notes: input.notes || null,
      source: 'online',
      tokenHash: sha256(token),
    })
    .returning();
  await audit(req, { type: 'patient' }, 'waitlist.join', 'waitlist', entry.id, { typeId: type.id });
  res.status(201).json({ ok: true, removeToken: token });
});

router.post('/waitlist/:token/remove', writeLimiter, async (req, res) => {
  const token = String(req.params['token']);
  const [row] = await db
    .update(waitlistEntries)
    .set({ status: 'removed', updatedAt: sql`now()` })
    .where(eq(waitlistEntries.tokenHash, sha256(token)))
    .returning();
  if (!row) throw notFound('Waiting list entry not found.');
  await audit(req, { type: 'patient' }, 'waitlist.leave', 'waitlist', row.id);
  res.json({ ok: true });
});

export default router;
