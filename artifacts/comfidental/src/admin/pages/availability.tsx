import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import {
  WEEKDAY_LABELS,
  formatShortDate,
  formatTime12,
  practiceNow,
  type BookingSettings,
  type WeeklyHours,
} from '@workspace/contracts';
import { ApiError, del, post, put } from '@/lib/api';
import type { Me } from '../AdminApp';
import { useAvailabilityData, type AdminType } from '../appointment-dialogs';
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, Toggle } from '../ui';

const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function AvailabilityPage({ me }: { me: Me }) {
  const q = useAvailabilityData();
  if (q.isLoading) return <Empty>Loading…</Empty>;
  if (!q.data) return <ErrorText error={q.error} />;
  const owner = me.role === 'owner';
  return (
    <>
      <PageHeader title="Availability" description="Opening hours, closures and online booking rules. Changes apply to the website immediately." />
      <div className="grid gap-6 xl:grid-cols-2">
        <HoursCard hours={q.data.hours} />
        <ClosuresCard />
        <SettingsCard settings={q.data.settings} canEdit={owner} />
        <TypesCard types={q.data.types} canEdit={owner} />
      </div>
    </>
  );
}

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['admin', 'availability'] });
    qc.invalidateQueries({ queryKey: ['admin', 'slots'] });
  };
}

function HoursCard({ hours }: { hours: WeeklyHours[] }) {
  const refresh = useRefresh();
  const [rows, setRows] = useState(hours);
  const [saved, setSaved] = useState(false);
  useEffect(() => setRows(hours), [hours]);
  const m = useMutation({ mutationFn: () => put('/admin/hours', { hours: rows }), onSuccess: () => { refresh(); setSaved(true); } });
  const set = (w: number, p: Partial<WeeklyHours>) => { setSaved(false); setRows((r) => r.map((x) => (x.weekday === w ? { ...x, ...p } : x))); };
  return (
    <Card title="Weekly opening hours">
      <ul className="space-y-2">
        {ORDER.map((w) => {
          const h = rows.find((x) => x.weekday === w)!;
          const open = h.open !== null;
          return (
            <li key={w} className="grid grid-cols-[110px_auto_1fr] items-center gap-3">
              <span className="text-[14px] font-semibold text-deep">{WEEKDAY_LABELS[w]}</span>
              <Toggle checked={open} onChange={(v) => set(w, v ? { open: '08:00', close: '16:00' } : { open: null, close: null })} label="Open" />
              {open ? (
                <span className="flex items-center gap-2">
                  <Input type="time" step={900} value={h.open!} onChange={(e) => set(w, { open: e.target.value })} className="max-w-[130px]" aria-label={`${WEEKDAY_LABELS[w]} opening time`} />
                  <span className="text-muted">to</span>
                  <Input type="time" step={900} value={h.close!} onChange={(e) => set(w, { close: e.target.value })} className="max-w-[130px]" aria-label={`${WEEKDAY_LABELS[w]} closing time`} />
                </span>
              ) : <span className="text-[14px] text-muted">Closed</span>}
            </li>
          );
        })}
      </ul>
      <ErrorText error={m.error} />
      <div className="mt-4 flex items-center gap-3">
        <Button busy={m.isPending} onClick={() => m.mutate()}>Save hours</Button>
        {saved && <span className="text-[13px] text-leaf-dark font-semibold">Saved</span>}
      </div>
      <p className="mt-3 text-[12px] text-muted">Existing appointments are not moved when hours change. Check the calendar after reducing hours.</p>
    </Card>
  );
}

function ClosuresCard() {
  const refresh = useRefresh();
  const data = useAvailabilityData().data!;
  const today = practiceNow().date;
  const [f, setF] = useState({ date: today, endDate: '', partial: false, start: '12:00', end: '14:00', reason: '', publicLabel: '' });
  const add = useMutation({
    mutationFn: () => post('/admin/closures', {
      date: f.date, endDate: f.endDate || undefined, reason: f.reason, publicLabel: f.publicLabel || undefined,
      start: f.partial ? f.start : null, end: f.partial ? f.end : null,
    }),
    onSuccess: () => { refresh(); setF({ ...f, reason: '', publicLabel: '', endDate: '' }); },
  });
  const remove = useMutation({ mutationFn: (id: number) => del(`/admin/closures/${id}`), onSuccess: refresh });
  const upcoming = data.closures.filter((c) => c.date >= today);
  const fields = add.error instanceof ApiError ? add.error.fields : {};
  return (
    <Card title="Closures and time off">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="From" error={fields.date}><Input type="date" value={f.date} min={today} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="To (optional, for several days)" error={fields.endDate}><Input type="date" value={f.endDate} min={f.date} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
        </div>
        <Toggle checked={f.partial} onChange={(v) => setF({ ...f, partial: v })} label="Only part of the day" />
        {f.partial && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Closed from"><Input type="time" step={900} value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
            <Field label="Until"><Input type="time" step={900} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Internal reason" error={fields.reason}><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Staff training" maxLength={120} /></Field>
          <Field label="Shown on website (optional)" hint="Defaults to “Practice closed”."><Input value={f.publicLabel} onChange={(e) => setF({ ...f, publicLabel: e.target.value })} placeholder="e.g. Closed for Independence Day" maxLength={120} /></Field>
        </div>
        <ErrorText error={add.error && !Object.keys(fields).length ? add.error : null} />
        <Button type="submit" busy={add.isPending} disabled={!f.reason}>Add closure</Button>
      </form>
      <h3 className="mt-6 mb-2 text-[13px] font-semibold text-deep">Upcoming</h3>
      {upcoming.length === 0 ? <p className="text-[14px] text-muted">No closures planned.</p> : (
        <ul className="divide-y divide-line">
          {upcoming.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-[14px]">
              <span><span className="font-semibold text-deep">{formatShortDate(c.date)}</span> {c.start ? `${formatTime12(c.start)}–${formatTime12(c.end!)}` : 'all day'} · {c.reason}{c.publicLabel ? <span className="text-muted"> (“{c.publicLabel}”)</span> : null}</span>
              <Button variant="ghost" aria-label={`Remove closure on ${c.date}`} onClick={() => remove.mutate(c.id)}><Trash2 className="size-4" /></Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function SettingsCard({ settings, canEdit }: { settings: BookingSettings; canEdit: boolean }) {
  const refresh = useRefresh();
  const [s, setS] = useState(settings);
  const [saved, setSaved] = useState(false);
  useEffect(() => setS(settings), [settings]);
  const m = useMutation({ mutationFn: () => put('/admin/booking-settings', s), onSuccess: () => { refresh(); setSaved(true); } });
  const num = (k: keyof BookingSettings) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setSaved(false); setS({ ...s, [k]: Number(e.target.value) }); };
  return (
    <Card title="Online booking rules">
      <fieldset disabled={!canEdit} className="space-y-3">
        <Toggle checked={s.onlineBookingEnabled} onChange={(v) => { setSaved(false); setS({ ...s, onlineBookingEnabled: v }); }} label="Accept online bookings" />
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Time slot interval">
            <select value={s.slotMinutes} onChange={num('slotMinutes')} className="w-full min-h-[40px] rounded-lg border border-[#c9d5da] bg-white px-3 text-[14px]">
              {[10, 15, 20, 30, 60].map((n) => <option key={n} value={n}>Every {n} minutes</option>)}
            </select>
          </Field>
          <Field label="Patients seen at the same time" hint="Number of chairs/clinicians available."><Input type="number" min={1} max={20} value={s.chairs} onChange={num('chairs')} /></Field>
          <Field label="Book up to (days ahead)"><Input type="number" min={1} max={365} value={s.daysAhead} onChange={num('daysAhead')} /></Field>
          <Field label="Minimum notice (minutes)" hint="e.g. 120 = no bookings within 2 hours."><Input type="number" min={0} max={10080} value={s.minNoticeMinutes} onChange={num('minNoticeMinutes')} /></Field>
          <Field label="Online changes close (hours before)"><Input type="number" min={0} max={168} value={s.changeCutoffHours} onChange={num('changeCutoffHours')} /></Field>
        </div>
      </fieldset>
      <ErrorText error={m.error} />
      {canEdit ? (
        <div className="mt-4 flex items-center gap-3"><Button busy={m.isPending} onClick={() => m.mutate()}>Save rules</Button>{saved && <span className="text-[13px] text-leaf-dark font-semibold">Saved</span>}</div>
      ) : <p className="mt-3 text-[12px] text-muted">Only the practice owner can change these rules.</p>}
    </Card>
  );
}

function TypesCard({ types, canEdit }: { types: AdminType[]; canEdit: boolean }) {
  const refresh = useRefresh();
  const [editing, setEditing] = useState<AdminType | null>(null);
  const [isNew, setIsNew] = useState(false);
  const m = useMutation({
    mutationFn: (t: AdminType) => (isNew ? post('/admin/appointment-types', t) : put(`/admin/appointment-types/${t.id}`, { ...t, id: undefined })),
    onSuccess: () => { refresh(); setEditing(null); },
  });
  return (
    <Card title="Appointment types" actions={canEdit && <Button variant="ghost" onClick={() => { setIsNew(true); setEditing({ id: '', label: '', hint: '', durationMinutes: 30, bookableOnline: true, active: true, sortOrder: (types.at(-1)?.sortOrder ?? 0) + 10, recallMonths: null }); }}>Add type</Button>}>
      <ul className="divide-y divide-line">
        {types.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
            <span>
              <span className={`font-semibold ${t.active ? 'text-deep' : 'text-muted line-through'}`}>{t.label}</span>
              <span className="block text-[12px] text-muted">{t.durationMinutes} min · {t.bookableOnline ? 'bookable online' : 'phone only'}{t.recallMonths ? ` · recall every ${t.recallMonths} months` : ''}{t.active ? '' : ' · hidden'}</span>
            </span>
            {canEdit && <Button variant="ghost" onClick={() => { setIsNew(false); setEditing(t); }}>Edit</Button>}
          </li>
        ))}
      </ul>
      {editing && (
        <form className="mt-4 space-y-3 rounded-lg border border-line p-4" onSubmit={(e) => { e.preventDefault(); m.mutate(editing); }}>
          <div className="grid sm:grid-cols-2 gap-3">
            {isNew && <Field label="ID" hint="Lowercase letters, numbers, dashes."><Input value={editing.id} onChange={(e) => setEditing({ ...editing, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></Field>}
            <Field label="Name"><Input value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} /></Field>
            <Field label="Short description"><Input value={editing.hint} onChange={(e) => setEditing({ ...editing, hint: e.target.value })} /></Field>
            <Field label="Length (minutes)"><Input type="number" min={5} max={480} value={editing.durationMinutes} onChange={(e) => setEditing({ ...editing, durationMinutes: Number(e.target.value) })} /></Field>
            <Field label="Order"><Input type="number" value={editing.sortOrder} onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })} /></Field>
            <Field label="Recall after (months)" hint="Leave blank for no routine recall."><Input type="number" min={1} max={60} value={editing.recallMonths ?? ''} onChange={(e) => setEditing({ ...editing, recallMonths: e.target.value ? Number(e.target.value) : null })} /></Field>
          </div>
          <div className="flex flex-wrap gap-4">
            <Toggle checked={editing.bookableOnline} onChange={(v) => setEditing({ ...editing, bookableOnline: v })} label="Patients can book online" />
            <Toggle checked={editing.active} onChange={(v) => setEditing({ ...editing, active: v })} label="Active" />
          </div>
          <ErrorText error={m.error} />
          <div className="flex gap-2"><Button type="submit" busy={m.isPending}>Save</Button><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button></div>
        </form>
      )}
    </Card>
  );
}
