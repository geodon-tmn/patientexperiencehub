import { and, eq, sql } from 'drizzle-orm';
import { appointmentTypes, appointments, db, feedbackRequests, intakeForms, patients } from '@workspace/db';
import {
  instantToLocal,
  localToInstant,
  normalisePhone,
  practiceNow,
  type AdminAppointment,
  type ManagedAppointment,
} from '@workspace/contracts';
import { bookingReference, randomToken, sha256 } from './crypto';
import { conflict, HttpError, notFound } from './http';
import { isSlotAvailable } from './availability';
import { getBookingSettings, getContent } from './settings';
import { enqueue, renderMessage, type NotificationKind } from './notifications';
import { intakeAvailable } from './intake';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ApptRow = typeof appointments.$inferSelect;
type PatientRow = typeof patients.$inferSelect;
type TypeRow = typeof appointmentTypes.$inferSelect;

export const SLOT_TAKEN = 'That time has just been taken. Please choose another time.';

/** Serialise all bookings on a given practice-local date. */
async function lockDate(tx: Tx, date: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'appt:' + date}))`);
}

export async function getType(id: string, tx: Pick<typeof db, 'select'> = db) {
  const [t] = await tx.select().from(appointmentTypes).where(eq(appointmentTypes.id, id));
  return t ?? null;
}

async function findOrCreatePatient(
  tx: Tx,
  p: { fullName: string; phone: string; email?: string | null },
): Promise<PatientRow> {
  const phoneNormalized = normalisePhone(p.phone);
  const [existing] = await tx
    .select()
    .from(patients)
    .where(and(eq(patients.phoneNormalized, phoneNormalized), sql`lower(${patients.fullName}) = lower(${p.fullName})`));
  if (existing) {
    if (p.email && p.email !== existing.email) {
      const [u] = await tx
        .update(patients)
        .set({ email: p.email, updatedAt: sql`now()` })
        .where(eq(patients.id, existing.id))
        .returning();
      return u;
    }
    return existing;
  }
  const [created] = await tx
    .insert(patients)
    .values({ fullName: p.fullName, phone: p.phone, phoneNormalized, email: p.email ?? null })
    .returning();
  return created;
}

async function uniqueReference(tx: Tx) {
  for (let i = 0; i < 8; i++) {
    const ref = bookingReference();
    const [hit] = await tx.select({ id: appointments.id }).from(appointments).where(eq(appointments.reference, ref));
    if (!hit) return ref;
  }
  throw new Error('Could not allocate a booking reference');
}

export interface CreateParams {
  type: TypeRow;
  date: string;
  time: string;
  patient: { id?: string; fullName?: string; phone?: string; email?: string | null };
  source: 'online' | 'staff';
  patientNotes?: string;
  staffNotes?: string;
  createdBy?: string | null;
  override?: boolean;
}

export async function createAppointment(params: CreateParams) {
  const manageToken = randomToken(24);
  const startsAt = localToInstant(params.date, params.time);
  const endsAt = new Date(startsAt.getTime() + params.type.durationMinutes * 60_000);

  const result = await db.transaction(async (tx) => {
    await lockDate(tx, params.date);
    const staff = params.source === 'staff';
    if (!(staff && params.override)) {
      const ok = await isSlotAvailable(tx, params.date, params.time, params.type.durationMinutes, { staff });
      if (!ok) throw conflict(SLOT_TAKEN, 'slot_unavailable');
    }
    let patient: PatientRow;
    if (params.patient.id) {
      const [p] = await tx.select().from(patients).where(eq(patients.id, params.patient.id));
      if (!p) throw notFound('Patient not found');
      patient = p;
    } else {
      patient = await findOrCreatePatient(tx, {
        fullName: params.patient.fullName!,
        phone: params.patient.phone!,
        email: params.patient.email,
      });
    }
    const reference = await uniqueReference(tx);
    const [appt] = await tx
      .insert(appointments)
      .values({
        reference,
        manageTokenHash: sha256(manageToken),
        patientId: patient.id,
        typeId: params.type.id,
        startsAt,
        endsAt,
        status: 'booked',
        source: params.source,
        patientNotes: params.patientNotes || null,
        staffNotes: params.staffNotes || null,
        createdBy: params.createdBy ?? null,
      })
      .returning();
    return { appt, patient };
  });

  await notify('booking_confirmation', result.appt, result.patient, params.type, manageToken);
  return { ...result, manageToken };
}

export async function rescheduleAppointment(
  appt: ApptRow,
  date: string,
  time: string,
  opts: { staff: boolean; override?: boolean; typeId?: string },
) {
  const type = (await getType(opts.typeId ?? appt.typeId))!;
  if (!type) throw notFound('Appointment type not found');
  const startsAt = localToInstant(date, time);
  const endsAt = new Date(startsAt.getTime() + type.durationMinutes * 60_000);
  const updated = await db.transaction(async (tx) => {
    await lockDate(tx, date);
    if (!(opts.staff && opts.override)) {
      const ok = await isSlotAvailable(tx, date, time, type.durationMinutes, {
        staff: opts.staff,
        excludeAppointmentId: appt.id,
      });
      if (!ok) throw conflict(SLOT_TAKEN, 'slot_unavailable');
    }
    const [u] = await tx
      .update(appointments)
      .set({
        startsAt,
        endsAt,
        typeId: type.id,
        rescheduleCount: sql`${appointments.rescheduleCount} + 1`,
        status: appt.status === 'confirmed' ? 'booked' : appt.status,
        updatedAt: sql`now()`,
      })
      .where(eq(appointments.id, appt.id))
      .returning();
    return u;
  });
  const [patient] = await db.select().from(patients).where(eq(patients.id, appt.patientId));
  await notify('booking_rescheduled', updated, patient, type, null);
  return updated;
}

export async function cancelAppointment(appt: ApptRow, by: 'patient' | 'staff', reason?: string) {
  if (appt.status === 'cancelled') return appt;
  const [u] = await db
    .update(appointments)
    .set({ status: 'cancelled', cancelledAt: sql`now()`, cancelledBy: by, cancelReason: reason || null, updatedAt: sql`now()` })
    .where(eq(appointments.id, appt.id))
    .returning();
  const [patient] = await db.select().from(patients).where(eq(patients.id, appt.patientId));
  const type = await getType(appt.typeId);
  if (type) await notify('booking_cancelled', u, patient, type, null);
  return u;
}

async function notify(kind: NotificationKind, appt: ApptRow, patient: PatientRow, type: TypeRow, manageToken: string | null) {
  const content = await getContent();
  const { date, time } = instantToLocal(appt.startsAt);
  const base = process.env['PUBLIC_SITE_URL']?.replace(/\/$/, '');
  const body = renderMessage(kind, {
    practiceName: content.practice.name,
    firstName: patient.fullName.split(/\s+/)[0],
    typeLabel: type.label,
    date,
    time,
    reference: appt.reference,
    manageUrl: base && manageToken ? `${base}/manage/${manageToken}` : null,
  });
  await enqueue({ kind, appointmentId: appt.id, patientId: patient.id, to: patient.phone, body });
}

/* ------------------------------------------------------------ manage link */

export async function findByToken(token: string) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) throw notFound('Booking not found');
  const [row] = await db.select().from(appointments).where(eq(appointments.manageTokenHash, sha256(token)));
  if (!row) throw notFound('This booking link is not valid. Please check the link or call the practice.');
  return row;
}

/** Issue a fresh manage token (invalidates the previous link). */
export async function rotateToken(apptId: string) {
  const token = randomToken(24);
  await db.update(appointments).set({ manageTokenHash: sha256(token) }).where(eq(appointments.id, apptId));
  return token;
}

export async function changePolicy(appt: ApptRow) {
  const settings = await getBookingSettings();
  if (!['booked', 'confirmed'].includes(appt.status)) {
    return { canChange: false, reason: 'This appointment can no longer be changed online.' };
  }
  const hoursUntil = (appt.startsAt.getTime() - Date.now()) / 3600_000;
  if (hoursUntil < 0) return { canChange: false, reason: 'This appointment has already passed.' };
  if (hoursUntil < settings.changeCutoffHours) {
    return {
      canChange: false,
      reason: `Online changes close ${settings.changeCutoffHours} hours before your appointment. Please call the practice.`,
    };
  }
  return { canChange: true, reason: null };
}

export async function toManaged(appt: ApptRow): Promise<ManagedAppointment> {
  const [type, [patient], policy, [intake], [fb]] = await Promise.all([
    getType(appt.typeId),
    db.select().from(patients).where(eq(patients.id, appt.patientId)),
    changePolicy(appt),
    db.select({ submittedAt: intakeForms.submittedAt }).from(intakeForms).where(eq(intakeForms.appointmentId, appt.id)),
    db.select({ token: feedbackRequests.token }).from(feedbackRequests).where(eq(feedbackRequests.appointmentId, appt.id)),
  ]);
  const upcoming = ['booked', 'confirmed'].includes(appt.status) && appt.startsAt.getTime() > Date.now();
  const { date, time } = instantToLocal(appt.startsAt);
  return {
    reference: appt.reference,
    typeId: appt.typeId,
    typeLabel: type?.label ?? appt.typeId,
    date,
    time,
    durationMinutes: Math.round((appt.endsAt.getTime() - appt.startsAt.getTime()) / 60_000),
    status: appt.status,
    firstName: patient?.fullName.split(/\s+/)[0] ?? '',
    canChange: policy.canChange,
    changeBlockedReason: policy.reason,
    attendanceConfirmed: appt.status === 'confirmed' || !!appt.confirmedAt,
    canConfirmAttendance: upcoming && appt.status === 'booked',
    intake: { available: upcoming && intakeAvailable(), submittedAt: intake?.submittedAt.toISOString() ?? null },
    feedbackToken: appt.status === 'completed' ? fb?.token ?? null : null,
  };
}

export function toAdmin(
  a: ApptRow,
  p: Pick<PatientRow, 'id' | 'fullName' | 'phone' | 'email'>,
  typeLabel: string,
  intake: { submitted: boolean; alerts: boolean } = { submitted: false, alerts: false },
): AdminAppointment {
  const s = instantToLocal(a.startsAt);
  const e = instantToLocal(a.endsAt);
  return {
    id: a.id,
    reference: a.reference,
    typeId: a.typeId,
    typeLabel,
    date: s.date,
    time: s.time,
    endTime: e.time,
    durationMinutes: Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60_000),
    status: a.status,
    source: a.source,
    patient: { id: p.id, fullName: p.fullName, phone: p.phone, email: p.email },
    patientNotes: a.patientNotes,
    staffNotes: a.staffNotes,
    cancelReason: a.cancelReason,
    cancelledBy: a.cancelledBy,
    confirmedBy: a.confirmedBy,
    intakeSubmitted: intake.submitted,
    intakeAlerts: intake.alerts,
    createdAt: a.createdAt.toISOString(),
  };
}

export function assertFuture(date: string, time: string) {
  const now = practiceNow();
  if (date < now.date || (date === now.date && time <= now.time)) {
    throw new HttpError(400, 'Please choose a time in the future.', 'bad_request');
  }
}

/* ------------------------------------------------------------- release 2 */

/** Create the feedback request for a completed visit (idempotent) and queue its message. */
export async function ensureFeedbackRequest(appt: ApptRow) {
  const [existing] = await db.select().from(feedbackRequests).where(eq(feedbackRequests.appointmentId, appt.id));
  if (existing) return existing;
  const token = randomToken(18);
  const [row] = await db
    .insert(feedbackRequests)
    .values({ appointmentId: appt.id, patientId: appt.patientId, token })
    .onConflictDoNothing()
    .returning();
  if (!row) return null;
  const [patient] = await db.select().from(patients).where(eq(patients.id, appt.patientId));
  const content = await getContent();
  const base = process.env['PUBLIC_SITE_URL']?.replace(/\/$/, '') ?? '';
  await enqueue({
    kind: 'feedback_request',
    appointmentId: appt.id,
    patientId: appt.patientId,
    to: patient.phone,
    body: `Hi ${patient.fullName.split(/\s+/)[0]}, thank you for visiting ${content.practice.name}. How did we do? It takes 30 seconds: ${base}/feedback/${token}`,
    dedupeKey: `feedback:${appt.id}`,
  });
  return row;
}

export async function confirmAttendance(appt: ApptRow, by: 'patient' | 'staff') {
  const [u] = await db
    .update(appointments)
    .set({ status: 'confirmed', confirmedAt: sql`now()`, confirmedBy: by, updatedAt: sql`now()` })
    .where(and(eq(appointments.id, appt.id), eq(appointments.status, 'booked')))
    .returning();
  return u ?? appt;
}
