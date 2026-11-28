import { fromMinutes, toMinutes } from './time';

export interface SlotInput {
  date: string;
  /** Opening hours for that weekday, or nulls if closed. */
  open: string | null;
  close: string | null;
  /** Closures that fall on this date. A null start/end means all day. */
  closures: { start: string | null; end: string | null }[];
  /** Booked appointments on this date as practice-local minute ranges. */
  busy: { start: number; end: number }[];
  durationMinutes: number;
  slotMinutes: number;
  chairs: number;
  /** Practice-local "now". Slots must start after now + minNoticeMinutes. */
  now: { date: string; minutes: number };
  minNoticeMinutes: number;
}

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1;

/**
 * Pure slot calculation shared by the API (authoritative) and tests.
 * A slot is offered when the whole appointment fits inside opening hours,
 * avoids partial closures, starts late enough, and the number of
 * overlapping appointments at every point is below the chair count.
 */
export function computeSlots(input: SlotInput): string[] {
  const { open, close } = input;
  if (!open || !close) return [];
  if (input.closures.some((c) => c.start === null || c.end === null)) return [];
  if (input.date < input.now.date) return [];

  const daysBetween = Math.round(
    (Date.parse(`${input.date}T00:00:00Z`) - Date.parse(`${input.now.date}T00:00:00Z`)) / 86_400_000,
  );
  // Earliest allowed start, in minutes from midnight of the requested date.
  const earliest = input.now.minutes + input.minNoticeMinutes - daysBetween * 1440;
  return slotsFrom(input, toMinutes(open), toMinutes(close), earliest);
}

function slotsFrom(input: SlotInput, openM: number, closeM: number, earliest: number) {
  const out: string[] = [];
  const partial = input.closures.map((c) => ({ start: toMinutes(c.start!), end: toMinutes(c.end!) }));
  for (let t = openM; t + input.durationMinutes <= closeM; t += input.slotMinutes) {
    const end = t + input.durationMinutes;
    if (t < earliest) continue;
    if (partial.some((p) => overlaps(t, end, p.start, p.end))) continue;
    if (maxConcurrent(input.busy, t, end) >= input.chairs) continue;
    out.push(fromMinutes(t));
  }
  return out;
}

/** Highest number of busy intervals overlapping at any instant within [start, end). */
export function maxConcurrent(busy: { start: number; end: number }[], start: number, end: number) {
  const rel = busy.filter((b) => overlaps(start, end, b.start, b.end));
  if (rel.length <= 1) return rel.length;
  const points = [start, ...rel.map((b) => b.start).filter((s) => s > start && s < end)];
  let max = 0;
  for (const p of points) {
    const n = rel.filter((b) => b.start <= p && b.end > p).length;
    if (n > max) max = n;
  }
  return max;
}
