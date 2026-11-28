import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  addDays,
  formatShortDate,
  formatTime12,
  practiceNow,
  toMinutes,
  weekdayOf,
  type AdminAppointment,
} from '@workspace/contracts';
import { AppointmentDialog, NewAppointmentDialog, useAppointments, useAvailabilityData } from '../appointment-dialogs';
import { Button, PageHeader, Toggle } from '../ui';

const startOfWeek = (iso: string) => addDays(iso, -((weekdayOf(iso) + 6) % 7));
const HOUR_PX = 64;

const tone: Record<string, string> = {
  booked: 'bg-mist border-petrol/40 text-deep',
  confirmed: 'bg-[#e6f2d9] border-leaf/50 text-deep',
  arrived: 'bg-[#fff2cc] border-[#d4a800] text-deep',
  completed: 'bg-[#eef1f3] border-line text-muted',
  cancelled: 'bg-white border-dashed border-error/50 text-error line-through',
  no_show: 'bg-[#fbe4e2] border-error/50 text-error',
};

export default function CalendarPage() {
  const today = practiceNow().date;
  const [mode, setMode] = useState<'week' | 'day'>(() => (window.innerWidth < 900 ? 'day' : 'week'));
  const [anchor, setAnchor] = useState(today);
  const [showCancelled, setShowCancelled] = useState(false);
  const [open, setOpen] = useState<AdminAppointment | null>(null);
  const [creating, setCreating] = useState<string | null>(null);
  const availability = useAvailabilityData().data;

  const days = useMemo(() => {
    if (mode === 'day') return [anchor];
    const s = startOfWeek(anchor);
    return Array.from({ length: 7 }, (_, i) => addDays(s, i));
  }, [mode, anchor]);
  const q = useAppointments(days[0], days[days.length - 1]);
  const list = (q.data?.appointments ?? []).filter((a) => showCancelled || a.status !== 'cancelled');

  // Visible hours: widest opening window that week, at least 8:00–17:00.
  const [startH, endH] = useMemo(() => {
    let s = 8, e = 17;
    for (const h of availability?.hours ?? []) {
      if (h.open) s = Math.min(s, Math.floor(toMinutes(h.open) / 60));
      if (h.close) e = Math.max(e, Math.ceil(toMinutes(h.close) / 60));
    }
    for (const a of list) { s = Math.min(s, Math.floor(toMinutes(a.time) / 60)); e = Math.max(e, Math.ceil(toMinutes(a.endTime) / 60)); }
    return [s, Math.max(e, s + 1)];
  }, [availability, list]);

  const closedFor = (d: string) => {
    const h = availability?.hours.find((x) => x.weekday === weekdayOf(d));
    const c = availability?.closures.filter((x) => x.date === d) ?? [];
    return { closed: !h?.open || c.some((x) => !x.start), partial: c.filter((x) => x.start), hours: h };
  };

  const step = mode === 'week' ? 7 : 1;
  const label = mode === 'week' ? `${formatShortDate(days[0])} – ${formatShortDate(days[6])}` : formatShortDate(anchor);

  return (
    <>
      <PageHeader title="Calendar" description={label}
        actions={<>
          <div className="inline-flex rounded-lg border border-line bg-white p-0.5">
            {(['day', 'week'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={`px-3 min-h-[34px] rounded-md text-[13px] font-semibold ${mode === m ? 'bg-ice text-petrol' : 'text-muted'}`}>{m === 'day' ? 'Day' : 'Week'}</button>
            ))}
          </div>
          <Button variant="outline" onClick={() => setAnchor(addDays(anchor, -step))} aria-label="Previous"><ChevronLeft className="size-4" /></Button>
          <Button variant="outline" onClick={() => setAnchor(today)}>Today</Button>
          <Button variant="outline" onClick={() => setAnchor(addDays(anchor, step))} aria-label="Next"><ChevronRight className="size-4" /></Button>
          <Button onClick={() => setCreating(anchor)}><Plus className="size-4" aria-hidden />New</Button>
        </>} />
      <div className="mb-3"><Toggle checked={showCancelled} onChange={setShowCancelled} label="Show cancelled" /></div>

      <div className="rounded-xl border border-line bg-white overflow-x-auto">
        <div className="grid min-w-[720px]" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0,1fr))` }}>
          <div className="border-b border-line" />
          {days.map((d) => (
            <button key={d} type="button" onClick={() => { setMode('day'); setAnchor(d); }}
              className={`border-b border-l border-line px-2 py-2 text-left text-[13px] ${d === today ? 'bg-ice' : ''}`}>
              <span className={`font-semibold ${d === today ? 'text-petrol' : 'text-deep'}`}>{formatShortDate(d)}</span>
              {closedFor(d).closed && <span className="block text-[11px] text-muted">Closed</span>}
            </button>
          ))}
          <div className="relative" style={{ height: (endH - startH) * HOUR_PX }}>
            {Array.from({ length: endH - startH }, (_, i) => (
              <span key={i} className="absolute right-2 -translate-y-1/2 text-[11px] text-muted tabular-nums" style={{ top: i * HOUR_PX }}>{i === 0 ? '' : formatTime12(`${String(startH + i).padStart(2, '0')}:00`).replace(':00', '')}</span>
            ))}
          </div>
          {days.map((d) => {
            const info = closedFor(d);
            const items = list.filter((a) => a.date === d);
            const top = (t: string) => ((toMinutes(t) - startH * 60) / 60) * HOUR_PX;
            return (
              <div key={d} className={`relative border-l border-line ${info.closed ? 'bg-[repeating-linear-gradient(135deg,#fafbfc,#fafbfc_6px,#f1f4f6_6px,#f1f4f6_12px)]' : ''}`}
                style={{ height: (endH - startH) * HOUR_PX }}
                onDoubleClick={() => setCreating(d)}>
                {Array.from({ length: endH - startH }, (_, i) => <div key={i} className="absolute inset-x-0 border-t border-line/70" style={{ top: i * HOUR_PX }} />)}
                {!info.closed && info.hours?.open && (
                  <>
                    <div className="absolute inset-x-0 top-0 bg-paper/80" style={{ height: Math.max(0, top(info.hours.open)) }} />
                    <div className="absolute inset-x-0 bottom-0 bg-paper/80" style={{ top: top(info.hours.close!) }} />
                  </>
                )}
                {info.partial.map((c) => (
                  <div key={c.id} className="absolute inset-x-0 bg-[#f1f4f6] border-y border-line text-[11px] text-muted px-1" style={{ top: top(c.start!), height: top(c.end!) - top(c.start!) }}>{c.reason}</div>
                ))}
                {layout(items).map(({ a, col, cols }) => (
                  <button key={a.id} type="button" onClick={() => setOpen(a)}
                    className={`absolute rounded-md border px-1.5 py-1 text-left text-[11.5px] leading-tight overflow-hidden hover:shadow-md ${tone[a.status]}`}
                    style={{ top: top(a.time) + 1, height: Math.max(22, top(a.endTime) - top(a.time) - 2), left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` }}>
                    <span className="font-semibold block truncate">{a.patient.fullName}</span>
                    <span className="block truncate">{formatTime12(a.time)} · {a.typeLabel}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-[12px] text-muted">Click an appointment to manage it. Double-click a day to book into it.</p>
      <AppointmentDialog appt={open} onClose={() => setOpen(null)} />
      <NewAppointmentDialog open={!!creating} onClose={() => setCreating(null)} initial={{ date: creating ?? undefined }} />
    </>
  );
}

/** Side-by-side columns for overlapping appointments. */
function layout(items: AdminAppointment[]) {
  const sorted = [...items].sort((a, b) => a.time.localeCompare(b.time));
  const out: { a: AdminAppointment; col: number; cols: number }[] = [];
  let group: { a: AdminAppointment; col: number }[] = [];
  let groupEnd = -1;
  const flush = () => { const cols = Math.max(1, ...group.map((g) => g.col + 1)); group.forEach((g) => out.push({ ...g, cols })); group = []; };
  for (const a of sorted) {
    const s = toMinutes(a.time), e = toMinutes(a.endTime);
    if (s >= groupEnd && group.length) flush();
    const used = new Set(group.filter((g) => toMinutes(g.a.endTime) > s).map((g) => g.col));
    let col = 0; while (used.has(col)) col++;
    group.push({ a, col });
    groupEnd = Math.max(groupEnd, e);
  }
  if (group.length) flush();
  return out;
}
