import { describe, expect, it } from 'vitest';
import { computeSlots, maxConcurrent, instantToLocal, localToInstant } from '@workspace/contracts';

const base = {
  date: '2030-01-07',
  open: '08:00',
  close: '12:00',
  closures: [],
  busy: [],
  durationMinutes: 60,
  slotMinutes: 30,
  chairs: 1,
  now: { date: '2030-01-01', minutes: 9 * 60 },
  minNoticeMinutes: 120,
};

describe('computeSlots', () => {
  it('offers slots that fit entirely inside opening hours', () => {
    expect(computeSlots(base)).toEqual(['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00']);
  });
  it('returns nothing on closed days and all-day closures', () => {
    expect(computeSlots({ ...base, open: null, close: null })).toEqual([]);
    expect(computeSlots({ ...base, closures: [{ start: null, end: null }] })).toEqual([]);
  });
  it('avoids partial closures', () => {
    expect(computeSlots({ ...base, closures: [{ start: '09:00', end: '10:00' }] })).toEqual(['08:00', '10:00', '10:30', '11:00']);
  });
  it('blocks overlapping bookings when chairs are full', () => {
    const busy = [{ start: 9 * 60, end: 10 * 60 }];
    expect(computeSlots({ ...base, busy })).toEqual(['08:00', '10:00', '10:30', '11:00']);
    expect(computeSlots({ ...base, busy, chairs: 2 })).toHaveLength(7);
  });
  it('respects minimum notice on the same day and across midnight', () => {
    expect(computeSlots({ ...base, date: '2030-01-01' })).toEqual(['11:00']);
    expect(computeSlots({ ...base, date: '2030-01-02', now: { date: '2030-01-01', minutes: 23 * 60 }, minNoticeMinutes: 600 })).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00']);
  });
  it('never offers past dates', () => {
    expect(computeSlots({ ...base, date: '2029-12-31' })).toEqual([]);
  });
});

describe('maxConcurrent', () => {
  it('counts peak overlap, not total overlap', () => {
    const busy = [{ start: 0, end: 30 }, { start: 30, end: 60 }];
    expect(maxConcurrent(busy, 0, 60)).toBe(1);
    expect(maxConcurrent([...busy, { start: 10, end: 20 }], 0, 60)).toBe(2);
  });
});

describe('Barbados time', () => {
  it('round-trips local times through UTC (AST, no DST)', () => {
    const at = localToInstant('2030-07-01', '08:30');
    expect(at.toISOString()).toBe('2030-07-01T12:30:00.000Z');
    expect(instantToLocal(at)).toMatchObject({ date: '2030-07-01', time: '08:30' });
  });
});
