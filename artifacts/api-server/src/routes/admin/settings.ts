import { Router, type IRouter } from 'express';
import { asc, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { appointmentTypes, closures, db, openingHours } from '@workspace/db';
import {
  addDays,
  appointmentTypeSchema,
  bookingSettingsSchema,
  closureSchema,
  contentSchema,
  practiceNow,
  weeklyHoursSchema,
  type AdminClosure,
} from '@workspace/contracts';
import { badRequest, conflict, notFound, parse } from '../../lib/http';
import { getBookingSettings, getContent, getHours, getTypes, saveSetting } from '../../lib/settings';
import { audit, staffActor } from '../../lib/audit';
import { requireOwner } from '../../middlewares/auth';

const router: IRouter = Router();

const toClosure = (c: typeof closures.$inferSelect): AdminClosure => ({
  id: c.id,
  date: c.date,
  start: c.startTime,
  end: c.endTime,
  reason: c.reason,
  publicLabel: c.publicLabel,
});

router.get('/availability', async (_req, res) => {
  const today = practiceNow().date;
  const [hours, settings, types, upcoming] = await Promise.all([
    getHours(),
    getBookingSettings(),
    getTypes({ includeInactive: true }),
    db.select().from(closures).where(gte(closures.date, addDays(today, -30))).orderBy(asc(closures.date), asc(closures.startTime)),
  ]);
  res.json({ hours, settings, types, closures: upcoming.map(toClosure) });
});

router.put('/hours', async (req, res) => {
  const hours = parse(weeklyHoursSchema, req.body?.hours);
  await db.transaction(async (tx) => {
    for (const h of hours) {
      await tx
        .insert(openingHours)
        .values({ weekday: h.weekday, openTime: h.open, closeTime: h.close })
        .onConflictDoUpdate({
          target: openingHours.weekday,
          set: { openTime: h.open, closeTime: h.close, updatedAt: sql`now()` },
        });
    }
  });
  await audit(req, staffActor(req), 'hours.update', 'opening_hours', null, { hours });
  res.json({ hours: await getHours() });
});

router.post('/closures', async (req, res) => {
  const input = parse(closureSchema, req.body);
  const end = input.endDate ?? input.date;
  if (addDays(input.date, 62) < end) throw badRequest('Add closures of up to 62 days at a time.');
  const values = [];
  for (let d = input.date; d <= end; d = addDays(d, 1)) {
    values.push({
      date: d,
      startTime: input.start ?? null,
      endTime: input.end ?? null,
      reason: input.reason,
      publicLabel: input.publicLabel || null,
      createdBy: req.staff!.id,
    });
  }
  const rows = await db.insert(closures).values(values).returning();
  await audit(req, staffActor(req), 'closure.create', 'closure', String(rows[0].id), { from: input.date, to: end, reason: input.reason });
  res.status(201).json({ closures: rows.map(toClosure) });
});

router.delete('/closures/:id', async (req, res) => {
  const id = z.coerce.number().int().parse(req.params['id']);
  const [row] = await db.delete(closures).where(eq(closures.id, id)).returning();
  if (!row) throw notFound('Closure not found');
  await audit(req, staffActor(req), 'closure.delete', 'closure', String(id), { date: row.date, reason: row.reason });
  res.status(204).end();
});

router.put('/booking-settings', requireOwner, async (req, res) => {
  const settings = parse(bookingSettingsSchema, req.body);
  await saveSetting('booking', settings, req.staff!.id);
  await audit(req, staffActor(req), 'settings.booking', 'site_settings', 'booking', settings);
  res.json({ settings });
});

router.post('/appointment-types', requireOwner, async (req, res) => {
  const input = parse(appointmentTypeSchema, req.body);
  const [exists] = await db.select().from(appointmentTypes).where(eq(appointmentTypes.id, input.id));
  if (exists) throw conflict('An appointment type with that ID already exists.');
  const [row] = await db.insert(appointmentTypes).values(input).returning();
  await audit(req, staffActor(req), 'type.create', 'appointment_type', row.id, input);
  res.status(201).json({ type: row });
});

router.put('/appointment-types/:id', requireOwner, async (req, res) => {
  const id = String(req.params['id']);
  const input = parse(appointmentTypeSchema.omit({ id: true }), req.body);
  const [row] = await db
    .update(appointmentTypes)
    .set({ ...input, updatedAt: sql`now()` })
    .where(eq(appointmentTypes.id, id))
    .returning();
  if (!row) throw notFound('Appointment type not found');
  await audit(req, staffActor(req), 'type.update', 'appointment_type', id, input);
  res.json({ type: row });
});

router.get('/content', async (_req, res) => {
  res.json({ content: await getContent() });
});

router.put('/content', async (req, res) => {
  const content = parse(contentSchema, req.body?.content);
  const slugs = new Set<string>();
  for (const s of content.services) {
    if (slugs.has(s.slug)) throw badRequest(`Two services share the web address “${s.slug}”.`);
    slugs.add(s.slug);
  }
  await saveSetting('content', content, req.staff!.id);
  await audit(req, staffActor(req), 'content.update', 'site_settings', 'content');
  res.json({ content });
});

export default router;
