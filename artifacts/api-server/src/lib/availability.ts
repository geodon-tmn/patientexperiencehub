import { and, gte, inArray, lt, ne } from 'drizzle-orm';
import { appointments, closures, db } from '@workspace/db';
import {
  ACTIVE_STATUSES,
  addDays,
  computeSlots,
  instantToLocal,
  localToInstant,
  practiceNow,
  toMinutes,
  weekdayOf,
  type AvailabilityDay,
  type BookingSettings,
  type WeeklyHours,
} from '@workspace/contracts';
import { getBookingSettings, getHours } from './settings';

type Db = Pick<typeof db, 'select'>;

export interface RangeContext {
  hours: WeeklyHours[];
  settings: BookingSettings;
  closuresByDate: Map<string, { start: string | null; end: string | null }[]>;
  busyByDate: Map<string, { start: number; end: number }[]>;
}

/** Load everything needed to compute slots for [from, to] inclusive. */
export async function loadRange(from: string, to: string, opts: { excludeAppointmentId?: string; tx?: Db } = {}) {
  const q = opts.tx ?? db;
  const [hours, settings] = await Promise.all([getHours(), getBookingSettings()]);
  const startInstant = localToInstant(from, '00:00');
  const endInstant = localToInstant(addDays(to, 1), '00:00');

  const closureRows = await q
    .select()
    .from(closures)
    .where(and(gte(closures.date, from), lt(closures.date, addDays(to, 1))));
  const closuresByDate = new Map<string, { start: string | null; end: string | null }[]>();
  for (const c of closureRows) {
    const list = closuresByDate.get(c.date) ?? [];
    list.push({ start: c.startTime, end: c.endTime });
    closuresByDate.set(c.date, list);
  }

  const conds = [
    lt(appointments.startsAt, endInstant),
    gte(appointments.endsAt, startInstant),
    inArray(appointments.status, ACTIVE_STATUSES),
  ];
  if (opts.excludeAppointmentId) conds.push(ne(appointments.id, opts.excludeAppointmentId));
  const appts = await q
    .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
    .from(appointments)
    .where(and(...conds));
  const busyByDate = new Map<string, { start: number; end: number }[]>();
  for (const a of appts) {
    const s = instantToLocal(a.startsAt);
    const e = instantToLocal(a.endsAt);
    const endMin = e.date === s.date ? e.minutes : 24 * 60;
    const list = busyByDate.get(s.date) ?? [];
    list.push({ start: s.minutes, end: endMin });
    busyByDate.set(s.date, list);
  }
  return { hours, settings, closuresByDate, busyByDate } satisfies RangeContext;
}

export function slotsForDate(ctx: RangeContext, date: string, durationMinutes: number, opts: { ignoreNotice?: boolean } = {}) {
  const h = ctx.hours.find((x) => x.weekday === weekdayOf(date));
  return computeSlots({
    date,
    open: h?.open ?? null,
    close: h?.close ?? null,
    closures: ctx.closuresByDate.get(date) ?? [],
    busy: ctx.busyByDate.get(date) ?? [],
    durationMinutes,
    slotMinutes: ctx.settings.slotMinutes,
    chairs: ctx.settings.chairs,
    now: practiceNow(),
    minNoticeMinutes: opts.ignoreNotice ? 0 : ctx.settings.minNoticeMinutes,
  });
}

/** Public availability for a range, clamped to the booking window. */
export async function availabilityForRange(from: string, to: string, durationMinutes: number): Promise<AvailabilityDay[]> {
  const settings = await getBookingSettings();
  const today = practiceNow().date;
  const last = addDays(today, settings.daysAhead);
  const start = from < today ? today : from;
  const end = to > last ? last : to;
  if (start > end) return [];
  const ctx = await loadRange(start, end);
  const out: AvailabilityDay[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push({ date: d, slots: slotsForDate(ctx, d, durationMinutes) });
  return out;
}

/** Is this exact slot bookable right now? Used inside the booking transaction. */
export async function isSlotAvailable(
  tx: Db,
  date: string,
  time: string,
  durationMinutes: number,
  opts: { excludeAppointmentId?: string; staff?: boolean } = {},
) {
  const ctx = await loadRange(date, date, { tx, excludeAppointmentId: opts.excludeAppointmentId });
  if (!opts.staff) {
    const today = practiceNow().date;
    if (date > addDays(today, ctx.settings.daysAhead)) return false;
  }
  const slots = slotsForDate(ctx, date, durationMinutes, { ignoreNotice: opts.staff });
  if (slots.includes(time)) return true;
  // Staff may book off-grid times (e.g. 9:10); check fit without the grid.
  if (opts.staff) {
    const relaxed = slotsForDate({ ...ctx, settings: { ...ctx.settings, slotMinutes: 5 } }, date, durationMinutes, { ignoreNotice: true });
    return relaxed.includes(time) && toMinutes(time) % 5 === 0;
  }
  return false;
}

