import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { sql } from 'drizzle-orm';
import { db, openingHours, siteSettings, staffUsers } from '@workspace/db';
import { addDays, practiceNow } from '@workspace/contracts';
import { hashPassword } from '../src/lib/crypto';
import { seedDefaults } from '../src/lib/settings';
import app from '../src/app';

const OWNER = { email: 'owner@test.bb', password: 'FirstPassw0rd99' };
const NEW_PASSWORD = 'ChangedPassw0rd42';
const STAFF = { email: 'reception@test.bb', password: 'StaffPassw0rd77' };

async function reset() {
  await db.execute(sql`truncate audit_log, notification_outbox, recall_contacts, feedback_requests, intake_forms, waitlist_entries, appointments, patients, closures, staff_sessions, staff_users, site_settings, opening_hours, appointment_types restart identity cascade`);
  await seedDefaults();
  // Open every day 08:00–16:00 so tests do not depend on the weekday.
  for (let w = 0; w < 7; w++) {
    await db.update(openingHours).set({ openTime: '08:00', closeTime: '16:00' }).where(sql`${openingHours.weekday} = ${w}`);
  }
  await db
    .update(siteSettings)
    .set({ value: { slotMinutes: 30, daysAhead: 30, minNoticeMinutes: 0, chairs: 1, changeCutoffHours: 24, onlineBookingEnabled: true } })
    .where(sql`${siteSettings.key} = 'booking'`);
  await db.insert(staffUsers).values([
    { email: OWNER.email, name: 'Owner', passwordHash: await hashPassword(OWNER.password), role: 'owner', mustChangePassword: true },
    { email: STAFF.email, name: 'Reception', passwordHash: await hashPassword(STAFF.password), role: 'staff', mustChangePassword: false },
  ]);
}

const json = (r: request.Test) => r.set('Content-Type', 'application/json');
const day = (n: number) => addDays(practiceNow().date, n);

const booking = (date: string, time: string, extra: Record<string, unknown> = {}) => ({
  typeId: 'checkup',
  date,
  time,
  fullName: 'Ada Lovelace',
  phone: '246 555 0101',
  consent: true,
  ...extra,
});

describe('public booking', () => {
  let date: string;
  let slots: string[];
  let token: string;
  let reference: string;

  beforeAll(async () => {
    process.env['DISABLE_RATE_LIMIT'] = '1';
    await reset();
    const res = await request(app).get(`/api/public/availability?typeId=checkup&from=${day(3)}&to=${day(3)}`);
    expect(res.status).toBe(200);
    date = res.body.days[0].date;
    slots = res.body.days[0].slots;
    expect(slots.length).toBeGreaterThan(5);
  });

  it('serves site content, hours and bookable types', async () => {
    const res = await request(app).get('/api/public/site');
    expect(res.status).toBe(200);
    expect(res.body.content.practice.name).toBe('ComfiDental');
    expect(res.body.hours).toHaveLength(7);
    expect(res.body.types.find((t: { id: string }) => t.id === 'emergency').bookableOnline).toBe(false);
  });

  it('rejects types that are not bookable online and bad input', async () => {
    expect((await json(request(app).post('/api/public/appointments')).send(booking(date, slots[0], { typeId: 'emergency' }))).status).toBe(400);
    const bad = await json(request(app).post('/api/public/appointments')).send(booking(date, slots[0], { phone: '12', consent: false }));
    expect(bad.status).toBe(400);
    expect(bad.body.fields.phone).toBeTruthy();
    expect(bad.body.fields.consent).toBeTruthy();
  });

  it('books a slot, then refuses the same slot', async () => {
    const res = await json(request(app).post('/api/public/appointments')).send(booking(date, slots[0]));
    expect(res.status).toBe(201);
    expect(res.body.reference).toMatch(/^CD-[A-Z0-9]{6}$/);
    token = res.body.manageToken;
    reference = res.body.reference;
    const again = await json(request(app).post('/api/public/appointments')).send(booking(date, slots[0], { fullName: 'Grace Hopper' }));
    expect(again.status).toBe(409);
    // A 45-minute check-up at 08:00 also blocks 08:30.
    const avail = await request(app).get(`/api/public/availability?typeId=checkup&from=${date}&to=${date}`);
    expect(avail.body.days[0].slots).not.toContain(slots[0]);
    expect(avail.body.days[0].slots).not.toContain(slots[1]);
  });

  it('allows only one of two simultaneous bookings for the same slot', async () => {
    const t = slots[4];
    const [a, b] = await Promise.all([
      json(request(app).post('/api/public/appointments')).send(booking(date, t, { fullName: 'Patient One', phone: '2465550111' })),
      json(request(app).post('/api/public/appointments')).send(booking(date, t, { fullName: 'Patient Two', phone: '2465550222' })),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });

  it('lets the patient view and reschedule with their link', async () => {
    const view = await request(app).get(`/api/public/manage/${token}`);
    expect(view.status).toBe(200);
    expect(view.body).toMatchObject({ reference, firstName: 'Ada', status: 'booked', canChange: true });
    const moved = await json(request(app).post(`/api/public/manage/${token}/reschedule`)).send({ date, time: slots[8] });
    expect(moved.status).toBe(200);
    expect(moved.body.time).toBe(slots[8]);
  });

  it('finds a booking by reference + phone and rotates the link', async () => {
    expect((await json(request(app).post('/api/public/manage/lookup')).send({ reference, phone: '2465559999' })).status).toBe(404);
    const ok = await json(request(app).post('/api/public/manage/lookup')).send({ reference: reference.toLowerCase(), phone: '(246) 555-0101' });
    expect(ok.status).toBe(200);
    expect((await request(app).get(`/api/public/manage/${token}`)).status).toBe(404);
    token = ok.body.manageToken;
    expect((await request(app).get(`/api/public/manage/${token}`)).status).toBe(200);
  });

  it('lets the patient cancel, freeing the slot', async () => {
    const res = await json(request(app).post(`/api/public/manage/${token}/cancel`)).send({ reason: 'Travelling' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    const avail = await request(app).get(`/api/public/availability?typeId=checkup&from=${date}&to=${date}`);
    expect(avail.body.days[0].slots).toContain(slots[8]);
  });

  it('blocks online changes inside the cut-off window', async () => {
    const soon = await request(app).get(`/api/public/availability?typeId=children&from=${day(0)}&to=${day(1)}`);
    const d = soon.body.days.find((x: { slots: string[] }) => x.slots.length);
    if (!d) return; // late at night with no same/next-day slots
    const b = await json(request(app).post('/api/public/appointments')).send(booking(d.date, d.slots[0], { typeId: 'children', fullName: 'Soon Patient' }));
    const res = await json(request(app).post(`/api/public/manage/${b.body.manageToken}/cancel`)).send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('change_blocked');
  });

  it('records a disabled notification for each change (no messaging configured)', async () => {
    const rows = await db.execute(sql`select kind, status, channel from notification_outbox`);
    const list = rows.rows as { kind: string; status: string; channel: string }[];
    expect(list.every((r) => r.status === 'disabled' && r.channel === 'none')).toBe(true);
    expect(list.map((r) => r.kind)).toEqual(expect.arrayContaining(['booking_confirmation', 'booking_rescheduled', 'booking_cancelled']));
  });

  it('rejects non-JSON and cross-site writes', async () => {
    const form = await request(app).post('/api/public/appointments').type('form').send('typeId=checkup');
    expect(form.status).toBe(415);
    const xsite = await json(request(app).post('/api/public/appointments')).set('Origin', 'https://evil.example').send(booking(date, slots[10]));
    expect(xsite.status).toBe(403);
  });

  it('ignores honeypot submissions', async () => {
    const res = await json(request(app).post('/api/public/appointments')).send(booking(date, slots[10], { website: 'x' }));
    expect(res.status).toBe(400);
  });
});

describe('staff area', () => {
  const owner = request.agent(app);
  const staff = request.agent(app);

  beforeAll(async () => {
    await reset();
  });

  it('requires sign-in', async () => {
    expect((await request(app).get(`/api/admin/appointments?from=${day(0)}&to=${day(7)}`)).status).toBe(401);
  });

  it('rejects wrong passwords and locks after repeated failures', async () => {
    for (let i = 0; i < 4; i++) {
      expect((await json(request(app).post('/api/auth/login')).send({ email: STAFF.email, password: 'wrong-password1' })).status).toBe(401);
    }
    expect((await json(request(app).post('/api/auth/login')).send({ email: STAFF.email, password: 'wrong-password1' })).status).toBe(401);
    expect((await json(request(app).post('/api/auth/login')).send(STAFF)).status).toBe(423);
    await db.execute(sql`update staff_users set locked_until = null, failed_logins = 0`);
  });

  it('forces a password change on first sign-in', async () => {
    const login = await json(owner.post('/api/auth/login')).send(OWNER);
    expect(login.status).toBe(200);
    expect(login.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(login.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);
    expect(login.body.user.mustChangePassword).toBe(true);
    expect((await owner.get(`/api/admin/appointments?from=${day(0)}&to=${day(7)}`)).status).toBe(403);
    const weak = await json(owner.post('/api/auth/change-password')).send({ currentPassword: OWNER.password, newPassword: 'short' });
    expect(weak.status).toBe(400);
    const ok = await json(owner.post('/api/auth/change-password')).send({ currentPassword: OWNER.password, newPassword: NEW_PASSWORD });
    expect(ok.status).toBe(200);
    expect((await owner.get(`/api/admin/appointments?from=${day(0)}&to=${day(7)}`)).status).toBe(200);
  });

  it('creates, moves, completes and exports appointments', async () => {
    const slotsRes = await owner.get(`/api/admin/slots?date=${day(2)}&typeId=filling`);
    expect(slotsRes.status).toBe(200);
    const [t1, , t3] = slotsRes.body.slots;
    const created = await json(owner.post('/api/admin/appointments')).send({
      typeId: 'filling',
      date: day(2),
      time: t1,
      fullName: '=HYPERLINK("http://x")',
      phone: '2465550303',
      staffNotes: 'Prefers morning',
    });
    expect(created.status).toBe(201);
    const id = created.body.appointment.id;
    expect(created.body.appointment.source).toBe('staff');

    const moved = await json(owner.patch(`/api/admin/appointments/${id}`)).send({ time: t3 });
    expect(moved.status).toBe(200);
    expect(moved.body.appointment.time).toBe(t3);

    const done = await json(owner.patch(`/api/admin/appointments/${id}`)).send({ status: 'completed' });
    expect(done.body.appointment.status).toBe('completed');

    const csv = await owner.get(`/api/admin/appointments/export.csv?from=${day(0)}&to=${day(7)}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain(`"'=HYPERLINK(""http://x"")"`);
  });

  it('blocks a time that is already booked unless overridden', async () => {
    const slotsRes = await owner.get(`/api/admin/slots?date=${day(4)}&typeId=checkup`);
    const t = slotsRes.body.slots[0];
    const body = { typeId: 'checkup', date: day(4), time: t, fullName: 'First Patient', phone: '2465550404' };
    expect((await json(owner.post('/api/admin/appointments')).send(body)).status).toBe(201);
    expect((await json(owner.post('/api/admin/appointments')).send({ ...body, fullName: 'Second' })).status).toBe(409);
    expect((await json(owner.post('/api/admin/appointments')).send({ ...body, fullName: 'Second', override: true })).status).toBe(201);
  });

  it('closes a day and removes it from public availability', async () => {
    const res = await json(owner.post('/api/admin/closures')).send({ date: day(6), reason: 'Staff training', publicLabel: 'Closed for training' });
    expect(res.status).toBe(201);
    const avail = await request(app).get(`/api/public/availability?typeId=checkup&from=${day(6)}&to=${day(6)}`);
    expect(avail.body.days[0].slots).toEqual([]);
    const site = await request(app).get('/api/public/site');
    expect(site.body.closures[0]).toMatchObject({ date: day(6), label: 'Closed for training', allDay: true });
    expect((await owner.delete(`/api/admin/closures/${res.body.closures[0].id}`)).status).toBe(204);
  });

  it('updates website content with validation', async () => {
    const { body } = await owner.get('/api/admin/content');
    const content = { ...body.content, announcement: { enabled: true, text: 'Closed 25 December' } };
    expect((await json(owner.put('/api/admin/content')).send({ content })).status).toBe(200);
    expect((await request(app).get('/api/public/site')).body.content.announcement.text).toBe('Closed 25 December');
    const bad = await json(owner.put('/api/admin/content')).send({ content: { ...content, contact: { ...content.contact, email: 'not-an-email' } } });
    expect(bad.status).toBe(400);
  });

  it('limits owner-only settings to the owner', async () => {
    expect((await json(staff.post('/api/auth/login')).send(STAFF)).status).toBe(200);
    const settings = { slotMinutes: 15, daysAhead: 30, minNoticeMinutes: 60, chairs: 2, changeCutoffHours: 24, onlineBookingEnabled: true };
    expect((await json(staff.put('/api/admin/booking-settings')).send(settings)).status).toBe(403);
    expect((await staff.get('/api/admin/staff')).status).toBe(403);
    expect((await json(owner.put('/api/admin/booking-settings')).send(settings)).status).toBe(200);
  });

  it('lets the owner add staff with a temporary password', async () => {
    const res = await json(owner.post('/api/admin/staff')).send({ name: 'New Hygienist', email: 'hyg@test.bb', role: 'staff' });
    expect(res.status).toBe(201);
    expect(res.body.temporaryPassword.length).toBeGreaterThan(10);
    const login = await json(request(app).post('/api/auth/login')).send({ email: 'hyg@test.bb', password: res.body.temporaryPassword });
    expect(login.body.user.mustChangePassword).toBe(true);
  });

  it('reports a summary and keeps an audit trail', async () => {
    const rep = await owner.get(`/api/admin/reports/summary?from=${day(0)}&to=${day(30)}`);
    expect(rep.status).toBe(200);
    expect(rep.body.report.total).toBeGreaterThanOrEqual(3);
    expect(rep.body.report.byStatus.completed).toBe(1);
    const log = await owner.get('/api/admin/audit');
    const actions = log.body.entries.map((e: { action: string }) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['auth.login', 'appointment.create', 'content.update', 'closure.create']));
  });

  it('signs out', async () => {
    expect((await json(staff.post('/api/auth/logout')).send({})).status).toBe(204);
    expect((await staff.get('/api/auth/me')).body.user).toBeNull();
  });
});
