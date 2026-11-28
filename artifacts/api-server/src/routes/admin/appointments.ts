import { Router, type IRouter } from 'express';
import { and, asc, eq, gte, ilike, inArray, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { appointmentTypes, appointments, db, intakeForms, patients } from '@workspace/db';
import {
  APPOINTMENT_STATUSES,
  STATUS_LABELS,
  addDays,
  adminCreateAppointmentSchema,
  adminUpdateAppointmentSchema,
  dateStr,
  instantToLocal,
  localToInstant,
  type AdminAppointment,
} from '@workspace/contracts';
import { badRequest, conflict, notFound, parse } from '../../lib/http';
import { cancelAppointment, createAppointment, ensureFeedbackRequest, getType, rescheduleAppointment, toAdmin } from '../../lib/appointments';
import { loadRange, slotsForDate } from '../../lib/availability';
import { audit, staffActor } from '../../lib/audit';

const router: IRouter = Router();

const listQuery = z.object({
  from: dateStr,
  to: dateStr,
  status: z.string().optional(),
  q: z.string().trim().max(80).optional(),
});

async function listAppointments(q: z.infer<typeof listQuery>): Promise<AdminAppointment[]> {
  if (q.to < q.from || addDays(q.from, 400) < q.to) throw badRequest('Choose a date range of up to 400 days.');
  const conds = [
    gte(appointments.startsAt, localToInstant(q.from, '00:00')),
    lt(appointments.startsAt, localToInstant(addDays(q.to, 1), '00:00')),
  ];
  if (q.status) {
    const statuses = q.status.split(',').filter((s): s is (typeof APPOINTMENT_STATUSES)[number] =>
      (APPOINTMENT_STATUSES as readonly string[]).includes(s));
    if (statuses.length) conds.push(inArray(appointments.status, statuses));
  }
  if (q.q) {
    const like = `%${q.q.replace(/[%_\\]/g, '\\$&')}%`;
    conds.push(or(ilike(patients.fullName, like), ilike(patients.phone, like), ilike(appointments.reference, like))!);
  }
  const rows = await db
    .select({ a: appointments, p: patients, typeLabel: appointmentTypes.label, intakeId: intakeForms.id, intakeAlerts: intakeForms.hasAlerts })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, appointments.typeId))
    .leftJoin(intakeForms, eq(intakeForms.appointmentId, appointments.id))
    .where(and(...conds))
    .orderBy(asc(appointments.startsAt))
    .limit(2000);
  return rows.map((r) => toAdmin(r.a, r.p, r.typeLabel, { submitted: !!r.intakeId, alerts: !!r.intakeAlerts }));
}

router.get('/appointments', async (req, res) => {
  const q = parse(listQuery, req.query);
  res.json({ appointments: await listAppointments(q) });
});

const csvCell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

router.get('/appointments/export.csv', async (req, res) => {
  const q = parse(listQuery, req.query);
  const list = await listAppointments(q);
  const header = ['Reference', 'Date', 'Start', 'End', 'Type', 'Status', 'Source', 'Patient', 'Phone', 'Email', 'Patient note', 'Staff note', 'Cancel reason'];
  const lines = [header.join(',')].concat(
    list.map((a) =>
      [a.reference, a.date, a.time, a.endTime, a.typeLabel, STATUS_LABELS[a.status], a.source, a.patient.fullName, a.patient.phone, a.patient.email, a.patientNotes, a.staffNotes, a.cancelReason]
        .map(csvCell)
        .join(','),
    ),
  );
  await audit(req, staffActor(req), 'appointments.export', 'appointment', null, { from: q.from, to: q.to, rows: list.length });
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="appointments-${q.from}-to-${q.to}.csv"`);
  res.set('Cache-Control', 'no-store');
  res.send('﻿' + lines.join('\r\n'));
});

router.get('/appointments/:id', async (req, res) => {
  const [row] = await db
    .select({ a: appointments, p: patients, typeLabel: appointmentTypes.label })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, appointments.typeId))
    .where(eq(appointments.id, z.string().uuid().parse(req.params['id'])));
  if (!row) throw notFound('Appointment not found');
  res.json({ appointment: toAdmin(row.a, row.p, row.typeLabel) });
});

/** Slots for the staff booking form (no minimum-notice rule). */
router.get('/slots', async (req, res) => {
  const q = parse(z.object({ date: dateStr, typeId: z.string(), excludeId: z.string().uuid().optional() }), req.query);
  const type = await getType(q.typeId);
  if (!type) throw notFound('Appointment type not found');
  const ctx = await loadRange(q.date, q.date, { excludeAppointmentId: q.excludeId });
  res.json({ slots: slotsForDate(ctx, q.date, type.durationMinutes, { ignoreNotice: true }) });
});

router.post('/appointments', async (req, res) => {
  const input = parse(adminCreateAppointmentSchema, req.body);
  const type = await getType(input.typeId);
  if (!type) throw badRequest('Appointment type not found');
  const { appt, patient } = await createAppointment({
    type,
    date: input.date,
    time: input.time,
    patient: { id: input.patientId, fullName: input.fullName, phone: input.phone, email: input.email ?? null },
    source: 'staff',
    staffNotes: input.staffNotes,
    createdBy: req.staff!.id,
    override: input.override,
  });
  await audit(req, staffActor(req), 'appointment.create', 'appointment', appt.id, {
    reference: appt.reference,
    override: !!input.override,
  });
  res.status(201).json({ appointment: toAdmin(appt, patient, type.label) });
});

router.patch('/appointments/:id', async (req, res) => {
  const id = z.string().uuid().parse(req.params['id']);
  const input = parse(adminUpdateAppointmentSchema, req.body);
  let [appt] = await db.select().from(appointments).where(eq(appointments.id, id));
  if (!appt) throw notFound('Appointment not found');
  const changes: Record<string, unknown> = {};

  const before = instantToLocal(appt.startsAt);
  const moving =
    (input.date && input.date !== before.date) ||
    (input.time && input.time !== before.time) ||
    (input.typeId && input.typeId !== appt.typeId);
  if (moving) {
    if (appt.status === 'cancelled') throw badRequest('Restore the appointment before moving it.');
    appt = await rescheduleAppointment(appt, input.date ?? before.date, input.time ?? before.time, {
      staff: true,
      override: input.override,
      typeId: input.typeId,
    });
    changes['moved'] = { from: `${before.date} ${before.time}`, to: `${input.date ?? before.date} ${input.time ?? before.time}` };
  }

  if (input.status && input.status !== appt.status) {
    if (input.status === 'cancelled') {
      appt = await cancelAppointment(appt, 'staff', input.cancelReason);
    } else {
      if (appt.status === 'cancelled' && !input.override) {
        const cur = instantToLocal(appt.startsAt);
        const mins = Math.round((appt.endsAt.getTime() - appt.startsAt.getTime()) / 60_000);
        const ctx = await loadRange(cur.date, cur.date);
        if (!slotsForDate({ ...ctx, settings: { ...ctx.settings, slotMinutes: 5 } }, cur.date, mins, { ignoreNotice: true }).includes(cur.time)) {
          throw conflict('That time is no longer free. Move the appointment or tick “override” to restore it anyway.', 'slot_unavailable');
        }
      }
      const [u] = await db
        .update(appointments)
        .set({
          status: input.status,
          ...(input.status === 'confirmed' ? { confirmedAt: sql`now()`, confirmedBy: 'staff' } : {}),
          ...(appt.status === 'cancelled' ? { cancelledAt: null, cancelledBy: null, cancelReason: null } : {}),
          updatedAt: sql`now()`,
        })
        .where(eq(appointments.id, id))
        .returning();
      appt = u;
      if (input.status === 'completed') await ensureFeedbackRequest(appt);
    }
    changes['status'] = input.status;
  }

  if (input.staffNotes !== undefined) {
    const [u] = await db
      .update(appointments)
      .set({ staffNotes: input.staffNotes || null, updatedAt: sql`now()` })
      .where(eq(appointments.id, id))
      .returning();
    appt = u;
    changes['staffNotes'] = true;
  }

  await audit(req, staffActor(req), 'appointment.update', 'appointment', id, changes);
  const [p] = await db.select().from(patients).where(eq(patients.id, appt.patientId));
  const type = await getType(appt.typeId);
  const [intake] = await db.select({ alerts: intakeForms.hasAlerts }).from(intakeForms).where(eq(intakeForms.appointmentId, id));
  res.json({ appointment: toAdmin(appt, p, type?.label ?? appt.typeId, { submitted: !!intake, alerts: !!intake?.alerts }) });
});

export default router;
