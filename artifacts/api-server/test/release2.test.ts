import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { sql } from 'drizzle-orm';
import { appointments, db, openingHours, patients, siteSettings, staffUsers } from '@workspace/db';
import { addDays, practiceNow } from '@workspace/contracts';
import { hashPassword, sha256 } from '../src/lib/crypto';
import { seedDefaults } from '../src/lib/settings';
import { runJobs } from '../src/lib/jobs';
import app from '../src/app';

const STAFF = { email: 'desk@test.bb', password: 'DeskPassw0rd123' };
const json = (r: request.Test) => r.set('Content-Type', 'application/json');
const day = (n: number) => addDays(practiceNow().date, n);

async function reset() {
  await db.execute(sql`truncate audit_log, notification_outbox, recall_contacts, feedback_requests, intake_forms, waitlist_entries, appointments, patients, closures, staff_sessions, staff_users, site_settings, opening_hours, appointment_types restart identity cascade`);
  await seedDefaults();
  for (let w = 0; w < 7; w++) await db.update(openingHours).set({ openTime: '08:00', closeTime: '16:00' }).where(sql`${openingHours.weekday} = ${w}`);
  await db.update(siteSettings)
    .set({ value: { slotMinutes: 30, daysAhead: 30, minNoticeMinutes: 0, chairs: 1, changeCutoffHours: 24, onlineBookingEnabled: true } })
    .where(sql`${siteSettings.key} = 'booking'`);
  await db.insert(staffUsers).values({ email: STAFF.email, name: 'Desk', passwordHash: await hashPassword(STAFF.password), role: 'owner', mustChangePassword: false });
}

const intake = {
  dateOfBirth: '1990-04-12',
  emergencyName: 'Mary Contact',
  emergencyPhone: '2465550000',
  conditions: ['bleeding'],
  allergies: 'Penicillin',
  medications: 'Warfarin',
  anxiety: 2,
  consentTreatment: true,
  signature: 'Ada Lovelace',
};

describe('release 2', () => {
  const staff = request.agent(app);
  let token: string;
  let apptId: string;
  let slots: string[];

  beforeAll(async () => {
    process.env['DISABLE_RATE_LIMIT'] = '1';
    await reset();
    await json(staff.post('/api/auth/login')).send(STAFF);
    const av = await request(app).get(`/api/public/availability?typeId=checkup&from=${day(5)}&to=${day(5)}`);
    slots = av.body.days[0].slots;
    const b = await json(request(app).post('/api/public/appointments')).send({ typeId: 'checkup', date: day(5), time: slots[0], fullName: 'Ada Lovelace', phone: '2465550101', consent: true });
    token = b.body.manageToken;
    const list = await staff.get(`/api/admin/appointments?from=${day(5)}&to=${day(5)}`);
    apptId = list.body.appointments[0].id;
  });

  it('lets the patient confirm attendance', async () => {
    const before = await request(app).get(`/api/public/manage/${token}`);
    expect(before.body).toMatchObject({ canConfirmAttendance: true, attendanceConfirmed: false });
    const res = await json(request(app).post(`/api/public/manage/${token}/confirm`)).send({});
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('confirmed');
    const a = await staff.get(`/api/admin/appointments/${apptId}`);
    expect(a.body.appointment.confirmedBy).toBe('patient');
  });

  it('stores intake answers encrypted and shows them to staff', async () => {
    const bad = await json(request(app).post(`/api/public/manage/${token}/intake`)).send({ ...intake, signature: '' });
    expect(bad.status).toBe(400);
    const res = await json(request(app).post(`/api/public/manage/${token}/intake`)).send(intake);
    expect(res.status).toBe(200);
    expect(res.body.intake.submittedAt).toBeTruthy();
    const raw = (await db.execute(sql`select ciphertext from intake_forms`)).rows[0] as { ciphertext: string };
    expect(raw.ciphertext).not.toContain('Penicillin');
    expect(JSON.stringify((await db.execute(sql`select details from audit_log`)).rows)).not.toContain('Penicillin');
    const list = await staff.get(`/api/admin/appointments?from=${day(5)}&to=${day(5)}`);
    expect(list.body.appointments[0]).toMatchObject({ intakeSubmitted: true, intakeAlerts: true });
    const view = await staff.get(`/api/admin/appointments/${apptId}/intake`);
    expect(view.status).toBe(200);
    expect(view.body.intake.answers.allergies).toBe('Penicillin');
    expect((await json(staff.post(`/api/admin/appointments/${apptId}/intake/review`)).send({})).status).toBe(200);
    expect((await request(app).get(`/api/admin/appointments/${apptId}/intake`)).status).toBe(401);
  });

  it('matches waiting-list entries to free slots and books them', async () => {
    const join = await json(request(app).post('/api/public/waitlist')).send({
      typeId: 'checkup', earliestDate: day(5), latestDate: day(5), timeOfDay: 'morning', fullName: 'Grace Hopper', phone: '2465550202', consent: true,
    });
    expect(join.status).toBe(201);
    const wl = await staff.get('/api/admin/waitlist');
    const entry = wl.body.entries[0];
    expect(entry.patient.fullName).toBe('Grace Hopper');
    expect(entry.matches.length).toBeGreaterThan(0);
    expect(entry.matches.every((m: { time: string }) => m.time < '12:00')).toBe(true);
    expect(entry.matches.map((m: { time: string }) => m.time)).not.toContain(slots[0]);
    const booked = await json(staff.post(`/api/admin/waitlist/${entry.id}/book`)).send(entry.matches[0]);
    expect(booked.status).toBe(201);
    expect((await staff.get('/api/admin/waitlist')).body.entries).toHaveLength(0);
    // Patients can leave the list with their private token.
    const j2 = await json(request(app).post('/api/public/waitlist')).send({ typeId: 'filling', earliestDate: day(1), latestDate: day(10), fullName: 'Left Soon', phone: '2465550303', consent: true });
    expect((await json(request(app).post(`/api/public/waitlist/${j2.body.removeToken}/remove`)).send({})).status).toBe(200);
  });

  it('requests feedback after a completed visit and flags low ratings', async () => {
    const done = await json(staff.patch(`/api/admin/appointments/${apptId}`)).send({ status: 'completed' });
    expect(done.status).toBe(200);
    const pending = await staff.get('/api/admin/feedback?filter=pending');
    expect(pending.body.items).toHaveLength(1);
    const link: string = pending.body.items[0].link;
    const ftoken = link.split('/').pop()!;
    const pub = await request(app).get(`/api/public/feedback/${ftoken}`);
    expect(pub.body).toMatchObject({ firstName: 'Ada', submitted: false });
    expect((await json(request(app).post(`/api/public/feedback/${ftoken}`)).send({ rating: 2, recommend: 5, comment: 'Long wait', wantsContact: true })).status).toBe(200);
    expect((await json(request(app).post(`/api/public/feedback/${ftoken}`)).send({ rating: 5 })).status).toBe(409);
    const attention = await staff.get('/api/admin/feedback?filter=attention');
    expect(attention.body.items[0]).toMatchObject({ rating: 2, wantsContact: true });
    await json(staff.post(`/api/admin/feedback/${attention.body.items[0].id}/resolve`)).send({});
    expect((await staff.get('/api/admin/feedback?filter=attention')).body.items).toHaveLength(0);
    const msgs = await staff.get('/api/admin/messages');
    expect(msgs.body.items.some((m: { kind: string }) => m.kind === 'feedback_request')).toBe(true);
  });

  it('lists patients due a recall and records contact attempts', async () => {
    const [p] = await db.insert(patients).values({ fullName: 'Old Patient', phone: '2465550909', phoneNormalized: '12465550909' }).returning();
    const past = new Date(Date.now() - 200 * 86_400_000);
    await db.insert(appointments).values({
      reference: 'CD-OLD001', manageTokenHash: sha256('x'.repeat(30)), patientId: p.id, typeId: 'checkup',
      startsAt: past, endsAt: new Date(past.getTime() + 45 * 60_000), status: 'completed', source: 'staff',
    });
    const due = await staff.get('/api/admin/recalls');
    const item = due.body.items.find((i: { patient: { id: string } }) => i.patient.id === p.id);
    expect(item).toBeTruthy();
    expect(item.overdueDays).toBeGreaterThan(0);
    expect(item.message).toContain('Old');
    const c = await json(staff.post(`/api/admin/recalls/${p.id}/contact`)).send({ dueDate: item.dueDate, outcome: 'snoozed', snoozeUntil: day(14) });
    expect(c.status).toBe(201);
    expect((await staff.get('/api/admin/recalls')).body.items.find((i: { patient: { id: string } }) => i.patient.id === p.id)).toBeUndefined();
  });

  it('runs automation idempotently', async () => {
    const soon = await request(app).get(`/api/public/availability?typeId=children&from=${day(1)}&to=${day(1)}`);
    await json(request(app).post('/api/public/appointments')).send({ typeId: 'children', date: day(1), time: soon.body.days[0].slots.at(-1), fullName: 'Tomorrow Kid', phone: '2465550444', consent: true });
    const first = await runJobs();
    const second = await runJobs();
    expect(second.attendance).toBe(0);
    expect(second.recalls).toBe(0);
    expect(first.attendance + (await staff.get('/api/admin/messages')).body.items.length).toBeGreaterThan(0);
    const m = (await staff.get('/api/admin/messages')).body.items[0];
    expect((await json(staff.post(`/api/admin/messages/${m.id}/handled`)).send({ handled: true })).status).toBe(200);
  });

  it('produces the advanced report', async () => {
    const r = await staff.get(`/api/admin/reports/advanced?from=${day(-300)}&to=${day(30)}`);
    expect(r.status).toBe(200);
    const rep = r.body.report;
    expect(rep.utilisation.openMinutes).toBeGreaterThan(0);
    expect(rep.feedback).toMatchObject({ responses: 1, averageRating: 2, lowRatings: 1 });
    expect(rep.intake.submitted).toBe(1);
    expect(rep.attendanceConfirmed.byPatient).toBe(1);
    expect(rep.waitlist.booked).toBe(1);
    expect(rep.monthly.length).toBeGreaterThan(1);
    const csv = await staff.get(`/api/admin/reports/monthly.csv?from=${day(-300)}&to=${day(30)}`);
    expect(csv.text.split('\r\n')[0]).toContain('Month');
  });
});
