import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Info, Loader2 } from 'lucide-react';
import {
  addDays,
  formatTime12,
  isoDate,
  parseDate,
  practiceNow,
  type AvailabilityDay,
  type PublicAppointmentType,
} from '@workspace/contracts';
import { get } from '@/lib/api';

const toISO = isoDate;
const parseISO = parseDate;

export const STEPS = ['Appointment', 'Date & time', 'Your details', 'Review'];

export function ProgressIndicator({ step }: { step: number }) {
  return (
    <nav aria-label="Booking progress">
      <p className="sr-only">Step {step} of 4: {STEPS[step - 1]}</p>
      <ol className="grid grid-cols-4 gap-2" aria-hidden>
        {STEPS.map((s, i) => {
          const n = i + 1;
          const state = n < step ? 'done' : n === step ? 'current' : 'todo';
          return (
            <li key={s}>
              <div className={`h-1 rounded-full transition-colors duration-200 ${state === 'todo' ? 'bg-line' : 'bg-petrol'}`} />
              <p className={`mt-2.5 flex items-center gap-1.5 text-[12px] sm:text-[13px] ${state === 'current' ? 'text-petrol font-semibold' : state === 'done' ? 'text-slate' : 'text-muted'}`}>
                {state === 'done' ? <Check className="size-3.5 shrink-0" /> : <span className="tabular-nums">{n}.</span>}
                <span className="hidden sm:inline">{s}</span>
              </p>
            </li>
          );
        })}
      </ol>
      <p className="sm:hidden mt-1 text-[13px] text-petrol font-semibold" aria-hidden>{STEPS[step - 1]}</p>
    </nav>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="note" className="flex gap-2.5 rounded-lg bg-ice px-4 py-3 text-[14px] text-slate">
      <Info className="size-4 text-petrol shrink-0 mt-0.5" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

export function AppointmentSelector({ types, value, onChange, error }: { types: PublicAppointmentType[]; value: string | null; onChange: (v: string) => void; error?: string }) {
  return (
    <fieldset aria-describedby={error ? 'type-error' : undefined}>
      <legend className="sr-only">Appointment type</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {types.map((t) => {
          const checked = value === t.id;
          return (
            <label key={t.id} data-testid={`option-type-${t.id}`}
              className={`relative flex items-center gap-4 min-h-[72px] rounded-xl border px-5 py-4 cursor-pointer transition-colors duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-petrol has-[:focus-visible]:outline-offset-2 ${checked ? 'border-petrol bg-ice' : 'border-line bg-white hover:border-teal-soft hover:bg-paper'}`}>
              <input type="radio" name="appointment-type" value={t.id} checked={checked} onChange={() => onChange(t.id)} className="sr-only" />
              <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200 ${checked ? 'border-petrol bg-petrol' : 'border-[#9fb3ba]'}`} aria-hidden>
                {checked && <Check className="size-3 text-white" strokeWidth={3} />}
              </span>
              <span>
                <span className="block text-[16px] font-semibold text-deep">{t.label}</span>
                <span className="block text-[13.5px] text-muted mt-0.5">{t.hint}</span>
              </span>
            </label>
          );
        })}
      </div>
      {error && <p id="type-error" role="alert" className="mt-3 text-[14px] text-error">{error}</p>}
    </fieldset>
  );
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * Fetches availability for one calendar month (clamped to today and the
 * booking window). `path` is '/public/availability?typeId=x' or a manage path.
 */
export function useMonthAvailability(path: string | null, month: { y: number; m: number }, daysAhead: number) {
  const today = practiceNow().date;
  const first = toISO(month.y, month.m, 1);
  const last = toISO(month.y, month.m, new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate());
  const from = first < today ? today : first;
  const max = addDays(today, daysAhead);
  const to = last > max ? max : last;
  const enabled = !!path && from <= to;
  const sep = path?.includes('?') ? '&' : '?';
  const q = useQuery({
    queryKey: ['availability', path, from, to],
    queryFn: () => get<{ days: AvailabilityDay[] }>(`${path}${sep}from=${from}&to=${to}`),
    enabled,
    staleTime: 30_000,
  });
  const byDate = useMemo(() => new Map((q.data?.days ?? []).map((d) => [d.date, d.slots])), [q.data]);
  return { byDate, loading: enabled && q.isLoading, error: q.error, refetch: q.refetch };
}

export function Calendar({ value, onSelect, isBookable, view, onViewChange, daysAhead, loading }: {
  value: string | null;
  onSelect: (iso: string) => void;
  isBookable: (iso: string) => boolean;
  view: { y: number; m: number };
  onViewChange: (v: { y: number; m: number }) => void;
  daysAhead: number;
  loading?: boolean;
}) {
  const today = practiceNow().date;
  const [focusIso, setFocusIso] = useState<string>(value ?? today);
  const gridRef = useRef<HTMLDivElement>(null);

  const days = useMemo(() => {
    const first = new Date(Date.UTC(view.y, view.m, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
    const cells: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= count; d++) cells.push(toISO(view.y, view.m, d));
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [view]);

  const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(view.y, view.m, 1)));
  const todayD = parseISO(today);
  const canPrev = view.y > todayD.getUTCFullYear() || view.m > todayD.getUTCMonth();
  const maxD = parseISO(addDays(today, daysAhead));
  const canNext = view.y < maxD.getUTCFullYear() || (view.y === maxD.getUTCFullYear() && view.m < maxD.getUTCMonth());
  const shift = (n: number) => { const d = new Date(Date.UTC(view.y, view.m + n, 1)); onViewChange({ y: d.getUTCFullYear(), m: d.getUTCMonth() }); };

  const tabbable = days.includes(focusIso) ? focusIso : days.find((d) => d && isBookable(d)) ?? days.find(Boolean)!;

  const onKey = (e: KeyboardEvent, iso: string) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(e.key in map)) return;
    e.preventDefault();
    const next = addDays(iso, map[e.key]);
    const nd = parseISO(next);
    if (nd.getUTCMonth() !== view.m) onViewChange({ y: nd.getUTCFullYear(), m: nd.getUTCMonth() });
    setFocusIso(next);
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${next}"]`)?.focus());
  };

  return (
    <div className="rounded-xl border border-line bg-white p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[17px] font-semibold text-deep flex items-center gap-2" aria-live="polite">
          {monthLabel}
          {loading && <Loader2 className="size-4 animate-spin text-muted" aria-label="Loading availability" />}
        </h3>
        <div className="flex gap-1">
          <button type="button" onClick={() => shift(-1)} disabled={!canPrev} aria-label="Previous month" className="inline-flex size-11 items-center justify-center rounded-lg text-petrol hover:bg-ice disabled:text-line disabled:hover:bg-transparent transition-colors duration-200"><ChevronLeft className="size-5" /></button>
          <button type="button" onClick={() => shift(1)} disabled={!canNext} aria-label="Next month" className="inline-flex size-11 items-center justify-center rounded-lg text-petrol hover:bg-ice disabled:text-line disabled:hover:bg-transparent transition-colors duration-200"><ChevronRight className="size-5" /></button>
        </div>
      </div>
      <div role="grid" ref={gridRef} aria-label={`Choose a date, ${monthLabel}`} aria-busy={loading}>
        <div role="row" className="grid grid-cols-7 mb-1">
          {WEEKDAYS.map((d, i) => <div role="columnheader" key={d} aria-label={WEEKDAYS_FULL[i]} className="text-center text-[12px] font-semibold text-muted py-2">{d}</div>)}
        </div>
        {Array.from({ length: days.length / 7 }, (_, r) => (
          <div role="row" key={r} className="grid grid-cols-7 gap-1">
            {days.slice(r * 7, r * 7 + 7).map((iso, i) => {
              if (!iso) return <div role="gridcell" key={i} />;
              const ok = !loading && isBookable(iso);
              const selected = iso === value;
              const isToday = iso === today;
              const label = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(parseISO(iso));
              return (
                <div role="gridcell" key={iso} aria-selected={selected}>
                  <button type="button" data-iso={iso} data-testid={`date-${iso}`}
                    tabIndex={iso === tabbable ? 0 : -1}
                    aria-disabled={!ok}
                    aria-label={`${label}${isToday ? ', today' : ''}${ok ? '' : ', no times available'}${selected ? ', selected' : ''}`}
                    onClick={() => { setFocusIso(iso); if (ok) onSelect(iso); }}
                    onKeyDown={(e) => onKey(e, iso)}
                    className={`w-full min-h-[44px] sm:min-h-[48px] rounded-lg text-[15px] tabular-nums transition-colors duration-200 relative
                      ${selected ? 'bg-petrol text-white font-semibold' : ok ? 'text-deep font-medium hover:bg-ice' : 'text-[#9aa9b0] cursor-not-allowed'}`}>
                    {parseISO(iso).getUTCDate()}
                    {ok && !selected && <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 size-1 rounded-full bg-leaf" aria-hidden />}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-4 text-[13px] text-muted flex items-center gap-2"><span className="inline-block size-1.5 rounded-full bg-leaf" aria-hidden /> Dates with a dot have times available.</p>
    </div>
  );
}

export function TimeSlots({ slots, value, onSelect }: { slots: string[]; value: string | null; onSelect: (t: string) => void }) {
  const groups = [
    { label: 'Morning', items: slots.filter((t) => Number(t.slice(0, 2)) < 12) },
    { label: 'Afternoon', items: slots.filter((t) => Number(t.slice(0, 2)) >= 12) },
  ].filter((g) => g.items.length);
  return (
    <fieldset>
      <legend className="text-[17px] font-semibold text-deep mb-4">Available times <span className="font-normal text-muted text-[14px]">(Barbados time)</span></legend>
      {slots.length === 0 && <p className="text-[15px] text-muted">No times left on this date. Please choose another day.</p>}
      <div className="space-y-5">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="text-[13px] text-muted mb-2">{g.label}</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 gap-2">
              {g.items.map((t) => {
                const sel = value === t;
                return (
                  <label key={t} data-testid={`slot-${t}`}
                    className={`flex min-h-[48px] items-center justify-center rounded-lg border text-[14.5px] tabular-nums cursor-pointer transition-colors duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-petrol has-[:focus-visible]:outline-offset-2
                      ${sel ? 'border-petrol bg-petrol text-white font-semibold' : 'border-line text-deep hover:border-petrol'}`}>
                    <input type="radio" name="time" className="sr-only" value={t} checked={sel} onChange={() => onSelect(t)} aria-label={formatTime12(t)} />
                    <span aria-hidden>{formatTime12(t)}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/** Calendar + time picker wired to an availability endpoint. */
export function DateTimePicker({ path, daysAhead, date, time, onChange, error }: {
  path: string;
  daysAhead: number;
  date: string | null;
  time: string | null;
  onChange: (v: { date: string | null; time: string | null }) => void;
  error?: string;
}) {
  const start = parseISO(date ?? practiceNow().date);
  const [view, setView] = useState({ y: start.getUTCFullYear(), m: start.getUTCMonth() });
  const { byDate, loading, error: loadError, refetch } = useMonthAvailability(path, view, daysAhead);
  const slots = date ? byDate.get(date) ?? [] : [];
  return (
    <div className="space-y-4">
      {loadError && (
        <p role="alert" className="text-[14px] text-error">We couldn’t load availability. <button type="button" className="underline" onClick={() => refetch()}>Try again</button></p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Calendar value={date} view={view} onViewChange={setView} daysAhead={daysAhead} loading={loading}
          isBookable={(iso) => (byDate.get(iso)?.length ?? 0) > 0}
          onSelect={(d) => onChange({ date: d, time: null })} />
        <div>
          {date ? (
            <>
              <p className="text-[14px] text-muted mb-4">{new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(parseISO(date))}</p>
              <TimeSlots slots={slots} value={time} onSelect={(t) => onChange({ date, time: t })} />
            </>
          ) : (
            <div className="h-full min-h-[160px] rounded-xl border border-dashed border-line flex items-center justify-center text-center p-6 text-[15px] text-muted">Choose a date to see available times.</div>
          )}
        </div>
      </div>
      {error && <p id="date-error" tabIndex={-1} role="alert" className="text-[14px] text-error">{error}</p>}
    </div>
  );
}

export function FormField({ id, label, value, onChange, error, type = 'text', autoComplete, hint, inputMode, maxLength = 120 }: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; type?: string; autoComplete?: string; hint?: string; inputMode?: 'tel' | 'text' | 'email'; maxLength?: number;
}) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-[15px] font-semibold text-deep mb-2">{label}</label>
      {hint && <p id={`${id}-hint`} className="text-[13px] text-muted mb-2">{hint}</p>}
      <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} inputMode={inputMode} maxLength={maxLength}
        aria-invalid={!!error} aria-describedby={describedBy} data-testid={`input-${id}`}
        className={`w-full min-h-[52px] rounded-lg border bg-white px-4 text-[16px] text-slate transition-colors duration-200 focus:outline-none focus-visible:outline-3 focus-visible:outline-petrol focus-visible:outline-offset-1 ${error ? 'border-error' : 'border-[#c9d5da] hover:border-teal-soft'}`} />
      {error && <p id={`${id}-error`} className="mt-2 text-[14px] text-error flex items-center gap-1.5"><span aria-hidden className="font-bold">!</span> {error}</p>}
    </div>
  );
}

export function BookingSummary({ rows, onEdit }: { rows: { label: string; value: string; step?: number }[]; onEdit?: (step: number) => void }) {
  return (
    <dl className="divide-y divide-line border-y border-line">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4 py-4">
          <div>
            <dt className="text-[13px] text-muted">{r.label}</dt>
            <dd className="text-[16px] text-deep font-semibold mt-0.5" data-testid={`summary-${r.label.toLowerCase().replace(/\s+/g, '-')}`}>{r.value}</dd>
          </div>
          {onEdit && r.step && (
            <button type="button" onClick={() => onEdit(r.step!)} className="link-text text-[14px]" aria-label={`Edit ${r.label.toLowerCase()}`}>Edit</button>
          )}
        </div>
      ))}
    </dl>
  );
}

export function TextAreaField({ id, label, value, onChange, error, hint, maxLength = 500 }: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; maxLength?: number;
}) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-[15px] font-semibold text-deep mb-2">{label}</label>
      {hint && <p id={`${id}-hint`} className="text-[13px] text-muted mb-2">{hint}</p>}
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} maxLength={maxLength} rows={3}
        aria-invalid={!!error} aria-describedby={describedBy} data-testid={`input-${id}`}
        className={`w-full rounded-lg border bg-white px-4 py-3 text-[16px] text-slate transition-colors duration-200 focus:outline-none focus-visible:outline-3 focus-visible:outline-petrol focus-visible:outline-offset-1 ${error ? 'border-error' : 'border-[#c9d5da] hover:border-teal-soft'}`} />
      <p className="mt-1 text-right text-[12px] text-muted tabular-nums">{value.length}/{maxLength}</p>
      {error && <p id={`${id}-error`} className="mt-1 text-[14px] text-error">{error}</p>}
    </div>
  );
}

export function CheckboxField({ id, checked, onChange, children, error }: { id: string; checked: boolean; onChange: (v: boolean) => void; children: ReactNode; error?: string }) {
  return (
    <div>
      <label htmlFor={id} className="flex items-start gap-3 cursor-pointer text-[15px] text-slate leading-relaxed">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} data-testid={`input-${id}`}
          aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
          className="mt-1 size-5 shrink-0 accent-[#015683]" />
        <span>{children}</span>
      </label>
      {error && <p id={`${id}-error`} className="mt-2 text-[14px] text-error">{error}</p>}
    </div>
  );
}
