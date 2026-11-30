import { asc, eq, sql } from 'drizzle-orm';
import { appointmentTypes, db, openingHours, siteSettings } from '@workspace/db';
import {
  bookingSettingsSchema,
  contentSchema,
  defaultContent,
  type BookingSettings,
  type SiteContent,
  type WeeklyHours,
} from '@workspace/contracts';
import { logger } from './logger';

export const defaultBookingSettings: BookingSettings = {
  slotMinutes: 30,
  daysAhead: 60,
  minNoticeMinutes: 120,
  chairs: 1,
  changeCutoffHours: 24,
  onlineBookingEnabled: true,
};

export const defaultTypes = [
  { id: 'checkup', label: 'Check-up & Cleaning', hint: 'Routine examination and clean', durationMinutes: 45, bookableOnline: true, sortOrder: 10, recallMonths: 6 },
  { id: 'filling', label: 'Filling', hint: 'Repair a tooth', durationMinutes: 60, bookableOnline: true, sortOrder: 20 },
  { id: 'whitening', label: 'Teeth Whitening', hint: 'Consultation and treatment', durationMinutes: 60, bookableOnline: true, sortOrder: 30 },
  { id: 'children', label: 'Children’s Dentistry', hint: 'For growing smiles', durationMinutes: 30, bookableOnline: true, sortOrder: 40, recallMonths: 6 },
  { id: 'emergency', label: 'Emergency Dental Concern', hint: 'Please call for urgent availability', durationMinutes: 30, bookableOnline: false, sortOrder: 50 },
  { id: 'other', label: 'Other / Not sure', hint: 'We will help you decide', durationMinutes: 30, bookableOnline: true, sortOrder: 60 },
];

/** Mon, Tue, Thu, Fri 8–4; Sat 8–12; Wed & Sun closed (as published). */
export const defaultHours: WeeklyHours[] = [
  { weekday: 0, open: null, close: null },
  { weekday: 1, open: '08:00', close: '16:00' },
  { weekday: 2, open: '08:00', close: '16:00' },
  { weekday: 3, open: null, close: null },
  { weekday: 4, open: '08:00', close: '16:00' },
  { weekday: 5, open: '08:00', close: '16:00' },
  { weekday: 6, open: '08:00', close: '12:00' },
];

/** Idempotent: inserts defaults only where nothing exists yet. */
export async function seedDefaults() {
  await db.insert(appointmentTypes).values(defaultTypes).onConflictDoNothing();
  await db
    .insert(openingHours)
    .values(defaultHours.map((h) => ({ weekday: h.weekday, openTime: h.open, closeTime: h.close })))
    .onConflictDoNothing();
  await db.insert(siteSettings).values({ key: 'booking', value: defaultBookingSettings }).onConflictDoNothing();

  // One-off data migrations, recorded so they run only once.
  const [m] = await db.select().from(siteSettings).where(eq(siteSettings.key, 'migrations'));
  const done = new Set<string>((m?.value as string[] | undefined) ?? []);
  if (!done.has('r2-recall-months')) {
    await db.execute(sql`update appointment_types set recall_months = 6 where id in ('checkup', 'children') and recall_months is null`);
    done.add('r2-recall-months');
    await db
      .insert(siteSettings)
      .values({ key: 'migrations', value: [...done] })
      .onConflictDoUpdate({ target: siteSettings.key, set: { value: [...done] } });
  }
}

async function readSetting(key: string) {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, key));
  return row?.value;
}

export async function getBookingSettings(): Promise<BookingSettings> {
  const raw = await readSetting('booking');
  const parsed = bookingSettingsSchema.safeParse({ ...defaultBookingSettings, ...(raw as object) });
  return parsed.success ? parsed.data : defaultBookingSettings;
}

export async function getContent(): Promise<SiteContent> {
  const raw = await readSetting('content');
  if (!raw) return defaultContent;
  const parsed = contentSchema.safeParse(raw);
  if (!parsed.success) {
    logger.warn({ issues: parsed.error.issues.slice(0, 3) }, 'Stored content invalid; using defaults');
    return defaultContent;
  }
  return parsed.data;
}

export async function saveSetting(key: string, value: unknown, userId: string | null) {
  await db
    .insert(siteSettings)
    .values({ key, value, updatedBy: userId })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedBy: userId, updatedAt: sql`now()` } });
}

export async function getHours(): Promise<WeeklyHours[]> {
  const rows = await db.select().from(openingHours).orderBy(asc(openingHours.weekday));
  if (rows.length !== 7) return defaultHours;
  return rows.map((r) => ({ weekday: r.weekday, open: r.openTime, close: r.closeTime }));
}

export async function getTypes(opts: { includeInactive?: boolean } = {}) {
  const rows = await db.select().from(appointmentTypes).orderBy(asc(appointmentTypes.sortOrder), asc(appointmentTypes.label));
  return opts.includeInactive ? rows : rows.filter((r) => r.active);
}
