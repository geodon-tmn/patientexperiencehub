import { Router, type IRouter } from 'express';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { appointmentTypes, appointments, db, intakeForms, patients } from '@workspace/db';
import { normalisePhone, updatePatientSchema, type PatientSummary } from '@workspace/contracts';
import { notFound, parse } from '../../lib/http';
import { toAdmin } from '../../lib/appointments';
import { audit, staffActor } from '../../lib/audit';

const router: IRouter = Router();

router.get('/patients', async (req, res) => {
  const q = parse(z.object({ q: z.string().trim().max(80).optional() }), req.query).q;
  const conds = [];
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, '\\$&')}%`;
    const digits = q.replace(/\D/g, '');
    conds.push(
      or(
        ilike(patients.fullName, like),
        ilike(patients.email, like),
        ...(digits.length >= 3 ? [ilike(patients.phoneNormalized, `%${digits}%`)] : []),
      )!,
    );
  }
  const rows = await db
    .select({
      p: patients,
      count: sql<number>`count(${appointments.id}) filter (where ${appointments.status} <> 'cancelled')`.mapWith(Number),
      lastVisit: sql<string | null>`max(${appointments.startsAt}) filter (where ${appointments.status} = 'completed')`,
      next: sql<string | null>`min(${appointments.startsAt}) filter (where ${appointments.startsAt} > now() and ${appointments.status} in ('booked','confirmed'))`,
    })
    .from(patients)
    .leftJoin(appointments, eq(appointments.patientId, patients.id))
    .where(conds.length ? and(...conds) : undefined)
    .groupBy(patients.id)
    .orderBy(desc(patients.createdAt))
    .limit(200);
  const list: PatientSummary[] = rows.map((r) => ({
    id: r.p.id,
    fullName: r.p.fullName,
    phone: r.p.phone,
    email: r.p.email,
    createdAt: r.p.createdAt.toISOString(),
    lastVisit: r.lastVisit ? new Date(r.lastVisit).toISOString() : null,
    nextAppointment: r.next ? new Date(r.next).toISOString() : null,
    appointmentCount: r.count,
  }));
  res.json({ patients: list });
});

router.get('/patients/:id', async (req, res) => {
  const id = z.string().uuid().parse(req.params['id']);
  const [p] = await db.select().from(patients).where(eq(patients.id, id));
  if (!p) throw notFound('Patient not found');
  const rows = await db
    .select({ a: appointments, typeLabel: appointmentTypes.label, intakeId: intakeForms.id, intakeAlerts: intakeForms.hasAlerts })
    .from(appointments)
    .innerJoin(appointmentTypes, eq(appointmentTypes.id, appointments.typeId))
    .leftJoin(intakeForms, eq(intakeForms.appointmentId, appointments.id))
    .where(eq(appointments.patientId, id))
    .orderBy(desc(appointments.startsAt));
  await audit(req, staffActor(req), 'patient.view', 'patient', id);
  res.json({
    patient: { id: p.id, fullName: p.fullName, phone: p.phone, email: p.email, createdAt: p.createdAt.toISOString() },
    appointments: rows.map((r) => toAdmin(r.a, p, r.typeLabel, { submitted: !!r.intakeId, alerts: !!r.intakeAlerts })),
  });
});

router.patch('/patients/:id', async (req, res) => {
  const id = z.string().uuid().parse(req.params['id']);
  const input = parse(updatePatientSchema, req.body);
  const [p] = await db
    .update(patients)
    .set({
      ...(input.fullName ? { fullName: input.fullName } : {}),
      ...(input.phone ? { phone: input.phone, phoneNormalized: normalisePhone(input.phone) } : {}),
      ...(input.email !== undefined ? { email: input.email || null } : {}),
      updatedAt: sql`now()`,
    })
    .where(eq(patients.id, id))
    .returning();
  if (!p) throw notFound('Patient not found');
  await audit(req, staffActor(req), 'patient.update', 'patient', id, { fields: Object.keys(input) });
  res.json({ patient: { id: p.id, fullName: p.fullName, phone: p.phone, email: p.email, createdAt: p.createdAt.toISOString() } });
});

export default router;
