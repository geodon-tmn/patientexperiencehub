/**
 * Practice time helpers. Barbados observes AST (UTC-4) all year with no
 * daylight saving, so a fixed offset is exact. All calendar dates are
 * 'YYYY-MM-DD' strings and all clock times are 'HH:MM' (24h) strings in
 * practice-local time. Instants are stored in the database as timestamptz.
 */
export const PRACTICE_TZ = 'America/Barbados';
export const PRACTICE_UTC_OFFSET = '-04:00';
const OFFSET_MINUTES = -4 * 60;

export const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
export const fromMinutes = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

export const isoDate = (y: number, m0: number, d: number) =>
  `${y}-${String(m0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export const parseDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

export const addDays = (iso: string, n: number) => {
  const d = parseDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

/** 0 = Sunday … 6 = Saturday */
export const weekdayOf = (iso: string) => parseDate(iso).getUTCDay();

/** Convert a practice-local date + time to a UTC Date instant. */
export const localToInstant = (date: string, time: string) =>
  new Date(`${date}T${time}:00${PRACTICE_UTC_OFFSET}`);

/** Convert an instant to practice-local { date, time, minutes }. */
export function instantToLocal(at: Date | string) {
  const ms = (typeof at === 'string' ? new Date(at) : at).getTime() + OFFSET_MINUTES * 60_000;
  const d = new Date(ms);
  const date = isoDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes();
  return { date, time: fromMinutes(minutes), minutes };
}

export const practiceNow = () => instantToLocal(new Date());

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function formatTime12(t: string) {
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatLongDate(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(parseDate(iso));
}

export function formatShortDate(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  }).format(parseDate(iso));
}

export const WEEKDAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Digits only, with a Barbados country code assumed for 7-digit local numbers. */
export function normalisePhone(raw: string) {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 7) return `1246${digits}`;
  if (digits.length === 10 && digits.startsWith('246')) return `1${digits}`;
  return digits;
}
