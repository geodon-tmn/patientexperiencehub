import { site, type DayKey } from '@/config/site';

const DAY_KEYS: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Current date/time in Barbados as { date: 'YYYY-MM-DD', minutes }. */
export function barbadosNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: site.timezone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, minutes: Number(g('hour')) * 60 + Number(g('minute')) };
}

/** ISO date helpers work on calendar dates (UTC math avoids local TZ drift). */
export const toISO = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const parseISO = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const addDays = (iso: string, n: number) => {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
export const dayKey = (iso: string) => DAY_KEYS[parseISO(iso).getUTCDay()];

export function formatLongDate(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(parseISO(iso));
}

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

export interface Slot { time: string; available: boolean; reason?: string }

/** Returns slots that START and END within opening hours for the given appointment duration. */
export function slotsFor(iso: string, typeId: string): Slot[] {
  const day = site.hours.find((h) => h.key === dayKey(iso));
  if (!day?.open || !day.close) return [];
  const dur = site.booking.durations[typeId] ?? site.booking.slotMinutes;
  const now = barbadosNow();
  const out: Slot[] = [];
  for (let t = toMin(day.open); t + dur <= toMin(day.close); t += site.booking.slotMinutes) {
    const time = fromMin(t);
    const past = iso < now.date || (iso === now.date && t <= now.minutes + 30);
    const taken = hash(iso + time) < site.booking.simulatedTakenRatio;
    out.push({ time, available: !past && !taken, reason: past ? 'Time has passed' : taken ? 'Unavailable' : undefined });
  }
  return out;
}

export function isDateBookable(iso: string, typeId: string) {
  const now = barbadosNow();
  if (iso < now.date) return false;
  if (iso > addDays(now.date, site.booking.daysAhead)) return false;
  const k = dayKey(iso);
  if (k === 'wed') return false;
  if (k === 'sun' && !site.booking.sundayAvailable) return false;
  return slotsFor(iso, typeId).some((s) => s.available);
}
