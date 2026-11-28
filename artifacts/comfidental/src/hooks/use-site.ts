import { useQuery } from '@tanstack/react-query';
import {
  defaultContent,
  formatTime12,
  type PublicAppointmentType,
  type PublicClosure,
  type SiteContent,
  type WeeklyHours,
} from '@workspace/contracts';
import { get } from '@/lib/api';

export interface SiteData {
  content: SiteContent;
  hours: WeeklyHours[];
  closures: PublicClosure[];
  types: PublicAppointmentType[];
  booking: { enabled: boolean; daysAhead: number; minNoticeMinutes: number; changeCutoffHours: number };
}

/** Shown instantly while the live data loads, so pages never flash empty. */
export const fallbackSite: SiteData = {
  content: defaultContent,
  hours: [
    { weekday: 0, open: null, close: null },
    { weekday: 1, open: '08:00', close: '16:00' },
    { weekday: 2, open: '08:00', close: '16:00' },
    { weekday: 3, open: null, close: null },
    { weekday: 4, open: '08:00', close: '16:00' },
    { weekday: 5, open: '08:00', close: '16:00' },
    { weekday: 6, open: '08:00', close: '12:00' },
  ],
  closures: [],
  types: [],
  booking: { enabled: true, daysAhead: 60, minNoticeMinutes: 120, changeCutoffHours: 24 },
};

export function useSite() {
  const q = useQuery({
    queryKey: ['site'],
    queryFn: () => get<SiteData>('/public/site'),
    staleTime: 60_000,
    placeholderData: fallbackSite,
  });
  return { ...(q.data ?? fallbackSite), isLive: !q.isPlaceholderData && q.isSuccess, isError: q.isError };
}

export const phoneHref = (c: SiteContent) => `tel:${c.contact.phoneE164}`;

const ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function hoursRows(hours: WeeklyHours[]) {
  return ORDER.map((w) => {
    const h = hours.find((x) => x.weekday === w);
    return {
      weekday: w,
      label: DAY[w],
      value: h?.open && h.close ? `${formatTime12(h.open)} – ${formatTime12(h.close)}` : 'Closed',
      open: !!h?.open,
    };
  });
}

/** e.g. "Mon, Tue, Thu, Fri 8:00 am – 4:00 pm · Sat 8:00 am – 12:00 pm · Wed, Sun closed" */
export function hoursSummary(hours: WeeklyHours[]) {
  const groups = new Map<string, number[]>();
  const closed: number[] = [];
  for (const w of ORDER) {
    const h = hours.find((x) => x.weekday === w);
    if (!h?.open || !h.close) closed.push(w);
    else {
      const k = `${formatTime12(h.open)} – ${formatTime12(h.close)}`;
      groups.set(k, [...(groups.get(k) ?? []), w]);
    }
  }
  const parts = [...groups.entries()].map(([k, ws]) => `${ws.map((w) => SHORT[w]).join(', ')} ${k}`);
  if (closed.length) parts.push(`${closed.map((w) => SHORT[w]).join(', ')} closed`);
  return parts.join(' · ');
}
