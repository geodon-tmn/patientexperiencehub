import { Router, type IRouter } from 'express';
import rateLimit from 'express-rate-limit';
import { and, eq, gte } from 'drizzle-orm';
import { appointments, closures, db, patients } from '@workspace/db';
import {
  addDays,
  cancelSchema,
  createBookingSchema,
  dateStr,
  instantToLocal,
  lookupSchema,
  normalisePhone,
  practiceNow,
  rescheduleSchema,
  type BookingResult,
  type PublicClosure,
} from '@workspace/contracts';
import { z } from 'zod';
import { badRequest, HttpError, notFound, parse } from '../lib/http';
import { availabilityForRange } from '../lib/availability';
import { getBookingSettings, getContent, getHours, getTypes } from '../lib/settings';
import {
  cancelAppointment,
  changePolicy,
  createAppointment,
  findByToken,
  getType,
  rescheduleAppointment,
  rotateToken,
  toManaged,
} from '../lib/appointments';
import { audit } from '../lib/audit';

const router: IRouter = Router();

const limiter = (windowMin: number, limit: number) =>
  rateLimit({
    windowMs: windowMin * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'rate_limited', message: 'Too many requests. Please wait a few minutes and try again.' },
    skip: () => process.env['DISABLE_RATE_LIMIT'] === '1',
  });

const readLimiter = limiter(1, 120);
const writeLimiter = limiter(15, 20);
const lookupLimiter = limiter(15, 10);

router.use(readLimiter);

/** Everything the public website needs in one request. */
router.get('/site', async (_req, res) => {
  const [content, hours, types, settings] = await Promise.all([getContent(), getHours(), getTypes(), getBookingSettings()]);
  const today = practiceNow().date;
  const upcoming = await db
    .select()
    .from(closures)
    .where(gte(closures.date, today))
    .orderBy(closures.date)
    .limit(30);
  const publicClosures: PublicClosure[] = upcoming
    .filter((c) => c.date <= addDays(today, 90))
    .map((c) => ({
      date: c.date,
      allDay: c.startTime === null,
      start: c.startTime,
      end: c.endTime,
      label: c.publicLabel || 'Practice closed',
    }));
  res.set('Cache-Control', 'public, max-age=60');
  res.json({
    content,
    hours,
    closures: publicClosures,
    types: types.map((t) => ({
      id: t.id,
      label: t.label,
      hint: t.hint,
      durationMinutes: t.durationMinutes,
      bookableOnline: t.bookableOnline,
    })),
    booking: {
      enabled: settings.onlineBookingEnabled,
      daysAhead: settings.daysAhead,
      minNoticeMinutes: settings.minNoticeMinutes,
      changeCutoffHours: settings.changeCutoffHours,
    },
  });
});

const availabilityQuery = z.object({ typeId: z.string().min(1).max(40), from: dateStr, to: dateStr });

router.get('/availability', async (req, res) => {
  const q = parse(availabilityQuery, req.query);
  const type = await getType(q.typeId);
  if (!type || !type.active || !type.bookableOnline) throw notFound('That appointment type cannot be booked online.');
  if (q.to < q.from || addDays(q.from, 62) < q.to) throw badRequest('Choose a range of up to 62 days.');
  res.set('Cache-Control', 'no-store');
  res.json({ days: await availabilityForRange(q.from, q.to, type.durationMinutes) });
});

router.post('/appointments', writeLimiter, async (req, res) => {
  const input = parse(createBookingSchema, req.body);
  if (input.website) throw badRequest('Invalid request');
  const settings = await getBookingSettings();
  if (!settings.onlineBookingEnabled) {
    throw new HttpError(503, 'Online booking is paused. Please call the practice.', 'booking_disabled');
  }
  const type = await getType(input.typeId);
  if (!type || !type.active || !type.bookableOnline) throw badRequest('That appointment type cannot be booked online.');
  const { appt, patient, manageToken } = await createAppointment({
    type,
    date: input.date,
    time: input.time,
    patient: { fullName: input.fullName, phone: input.phone, email: input.email ?? null },
    source: 'online',
    patientNotes: input.notes,
  });
  await audit(req, { type: 'patient', id: null }, 'appointment.create', 'appointment', appt.id, {
    reference: appt.reference,
    patientId: patient.id,
  });
  const result: BookingResult = {
    reference: appt.reference,
    manageToken,
    date: input.date,
    time: input.time,
    typeLabel: type.label,
    durationMinutes: type.durationMinutes,
  };
  res.status(201).json(result);
});

router.post('/manage/lookup', lookupLimiter, async (req, res) => {
  const input = parse(lookupSchema, req.body);
  const [row] = await db
    .select({ appt: appointments, phone: patients.phoneNormalized })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .where(and(eq(appointments.reference, input.reference)));
  if (!row || row.phone !== normalisePhone(input.phone)) {
    throw notFound('We could not find a booking with that reference and phone number.');
  }
  const token = await rotateToken(row.appt.id);
  await audit(req, { type: 'patient' }, 'appointment.lookup', 'appointment', row.appt.id);
  res.json({ manageToken: token });
});

router.get('/manage/:token', async (req, res) => {
  const appt = await findByToken(String(req.params['token']));
  res.set('Cache-Control', 'no-store');
  res.json(await toManaged(appt));
});

router.post('/manage/:token/cancel', writeLimiter, async (req, res) => {
  const appt = await findByToken(String(req.params['token']));
  const input = parse(cancelSchema, req.body ?? {});
  const policy = await changePolicy(appt);
  if (!policy.canChange) throw new HttpError(409, policy.reason!, 'change_blocked');
  const updated = await cancelAppointment(appt, 'patient', input.reason);
  await audit(req, { type: 'patient' }, 'appointment.cancel', 'appointment', appt.id, { reference: appt.reference });
  res.json(await toManaged(updated));
});

router.get('/manage/:token/availability', async (req, res) => {
  const appt = await findByToken(String(req.params['token']));
  const q = parse(z.object({ from: dateStr, to: dateStr }), req.query);
  const type = await getType(appt.typeId);
  if (!type) throw notFound();
  if (q.to < q.from || addDays(q.from, 62) < q.to) throw badRequest('Choose a range of up to 62 days.');
  const days = await availabilityForRange(q.from, q.to, type.durationMinutes);
  // The patient's own current slot is shown as taken; that's expected.
  res.set('Cache-Control', 'no-store');
  res.json({ days });
});

router.post('/manage/:token/reschedule', writeLimiter, async (req, res) => {
  const appt = await findByToken(String(req.params['token']));
  const input = parse(rescheduleSchema, req.body);
  const policy = await changePolicy(appt);
  if (!policy.canChange) throw new HttpError(409, policy.reason!, 'change_blocked');
  const before = instantToLocal(appt.startsAt);
  const updated = await rescheduleAppointment(appt, input.date, input.time, { staff: false });
  await audit(req, { type: 'patient' }, 'appointment.reschedule', 'appointment', appt.id, {
    reference: appt.reference,
    from: `${before.date} ${before.time}`,
    to: `${input.date} ${input.time}`,
  });
  res.json(await toManaged(updated));
});

export default router;
