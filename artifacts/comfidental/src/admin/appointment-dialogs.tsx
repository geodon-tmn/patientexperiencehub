import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  STATUS_LABELS,
  formatLongDate,
  formatTime12,
  practiceNow,
  type AdminAppointment,
  type AppointmentStatus,
  type BookingSettings,
  type PatientSummary,
  type WeeklyHours,
  type AdminClosure,
} from '@workspace/contracts';
import { ApiError, get, patch, post } from '@/lib/api';
import { Button, ErrorText, Field, Input, Modal, Select, StatusBadge, TextArea, Toggle } from './ui';
import { IntakeModal } from './intake-modal';

export interface AdminType {
  id: string;
  label: string;
  hint: string;
  durationMinutes: number;
  bookableOnline: boolean;
  active: boolean;
  sortOrder: number;
  recallMonths: number | null;
}

export interface AvailabilityData {
  hours: WeeklyHours[];
  settings: BookingSettings;
  types: AdminType[];
  closures: AdminClosure[];
}

export function useAvailabilityData() {
  return useQuery({ queryKey: ['admin', 'availability'], queryFn: () => get<AvailabilityData>('/admin/availability') });
}

export function useAppointments(from: string, to: string, extra = '') {
  return useQuery({
    queryKey: ['admin', 'appointments', from, to, extra],
    queryFn: () => get<{ appointments: AdminAppointment[] }>(`/admin/appointments?from=${from}&to=${to}${extra}`),
    refetchInterval: 60_000,
  });
}

function useStaffSlots(date: string, typeId: string, excludeId?: string) {
  return useQuery({
    queryKey: ['admin', 'slots', date, typeId, excludeId],
    queryFn: () => get<{ slots: string[] }>(`/admin/slots?date=${date}&typeId=${typeId}${excludeId ? `&excludeId=${excludeId}` : ''}`),
    enabled: !!date && !!typeId,
  });
}

/** Time chooser: free slots as options plus a free-form time when overriding. */
function TimePicker({ date, typeId, excludeId, value, onChange, override }: {
  date: string; typeId: string; excludeId?: string; value: string; onChange: (v: string) => void; override: boolean;
}) {
  const slots = useStaffSlots(date, typeId, excludeId);
  if (override) return <Input type="time" step={300} value={value} onChange={(e) => onChange(e.target.value)} />;
  const list = slots.data?.slots ?? [];
  return (
    <Select value={list.includes(value) ? value : ''} onChange={(e) => onChange(e.target.value)} disabled={slots.isLoading}>
      <option value="">{slots.isLoading ? 'Loading…' : list.length ? 'Choose a time' : 'No free times'}</option>
      {list.map((t) => <option key={t} value={t}>{formatTime12(t)}</option>)}
    </Select>
  );
}

const invalidate = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ['admin', 'appointments'] });
  qc.invalidateQueries({ queryKey: ['admin', 'slots'] });
  qc.invalidateQueries({ queryKey: ['admin', 'patient'] });
  qc.invalidateQueries({ queryKey: ['admin', 'reports'] });
  qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
};

const NEXT_ACTIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ['confirmed', 'arrived', 'no_show'],
  confirmed: ['arrived', 'no_show', 'booked'],
  arrived: ['completed'],
  completed: ['arrived'],
  cancelled: ['booked'],
  no_show: ['booked', 'arrived'],
};
const ACTION_LABEL: Partial<Record<AppointmentStatus, string>> = {
  confirmed: 'Mark confirmed',
  arrived: 'Checked in',
  completed: 'Mark completed',
  no_show: 'No-show',
  booked: 'Set back to booked',
};

export function AppointmentDialog({ appt, onClose }: { appt: AdminAppointment | null; onClose: () => void }) {
  const qc = useQueryClient();
  const types = useAvailabilityData().data?.types ?? [];
  const [mode, setMode] = useState<'view' | 'move' | 'cancel'>('view');
  const [notes, setNotes] = useState('');
  const [move, setMove] = useState({ date: '', time: '', typeId: '', override: false });
  const [reason, setReason] = useState('');
  const [current, setCurrent] = useState<AdminAppointment | null>(appt);
  const [showIntake, setShowIntake] = useState(false);

  useEffect(() => {
    setCurrent(appt);
    setMode('view');
    setNotes(appt?.staffNotes ?? '');
    setReason('');
    if (appt) setMove({ date: appt.date, time: appt.time, typeId: appt.typeId, override: false });
  }, [appt]);

  const m = useMutation({
    mutationFn: (body: Record<string, unknown>) => patch<{ appointment: AdminAppointment }>(`/admin/appointments/${current!.id}`, body),
    onSuccess: (r) => { setCurrent(r.appointment); setMode('view'); invalidate(qc); },
  });

  const a = current;
  return (
    <Modal open={!!appt} onOpenChange={(v) => !v && onClose()} title={a ? `${a.patient.fullName}` : ''} wide>
      {a && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-[14px]">
            <StatusBadge status={a.status} />
            <span className="text-deep font-semibold">{formatLongDate(a.date)}, {formatTime12(a.time)} – {formatTime12(a.endTime)}</span>
            <span className="text-muted">{a.typeLabel} · {a.reference} · booked {a.source === 'online' ? 'online' : 'by staff'}{a.confirmedBy ? ` · confirmed by ${a.confirmedBy}` : ''}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {a.intakeSubmitted ? (
              <Button variant="outline" onClick={() => setShowIntake(true)}>
                {a.intakeAlerts && <span className="inline-block size-2 rounded-full bg-error" aria-hidden />}
                View health questionnaire{a.intakeAlerts ? ' — has alerts' : ''}
              </Button>
            ) : (
              <span className="text-muted">Health questionnaire not yet completed</span>
            )}
          </div>
          <dl className="grid sm:grid-cols-3 gap-4 text-[14px]">
            <div><dt className="text-muted text-[12px]">Phone</dt><dd><a className="text-petrol font-semibold" href={`tel:${a.patient.phone.replace(/[^\d+]/g, '')}`}>{a.patient.phone}</a></dd></div>
            <div><dt className="text-muted text-[12px]">Email</dt><dd>{a.patient.email ?? '—'}</dd></div>
            <div><dt className="text-muted text-[12px]">Patient record</dt><dd><Link className="text-petrol font-semibold" to={`/admin/patients/${a.patient.id}`} onClick={onClose}>Open history</Link></dd></div>
          </dl>
          {a.patientNotes && <div className="rounded-lg bg-ice p-3 text-[14px]"><p className="text-[12px] text-muted mb-1">Note from patient</p>{a.patientNotes}</div>}
          {a.status === 'cancelled' && (
            <p className="text-[14px] text-error">Cancelled by {a.cancelledBy ?? 'unknown'}{a.cancelReason ? ` — “${a.cancelReason}”` : ''}</p>
          )}

          {mode === 'view' && (
            <>
              <div className="flex flex-wrap gap-2">
                {NEXT_ACTIONS[a.status].map((s) => (
                  <Button key={s} variant={s === 'no_show' ? 'outline' : 'primary'} busy={m.isPending && m.variables?.status === s}
                    onClick={() => m.mutate({ status: s })}>{ACTION_LABEL[s] ?? STATUS_LABELS[s]}</Button>
                ))}
                {a.status !== 'cancelled' && <Button variant="outline" onClick={() => setMode('move')}>Move / change type</Button>}
                {a.status !== 'cancelled' && <Button variant="outline" className="text-error" onClick={() => setMode('cancel')}>Cancel appointment</Button>}
              </div>
              <Field label="Staff notes (not visible to the patient)">
                <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
              </Field>
              <div className="flex justify-end">
                <Button variant="outline" disabled={notes === (a.staffNotes ?? '')} busy={m.isPending && m.variables?.staffNotes !== undefined} onClick={() => m.mutate({ staffNotes: notes })}>Save notes</Button>
              </div>
            </>
          )}

          {mode === 'move' && (
            <div className="space-y-4 rounded-lg border border-line p-4">
              <div className="grid sm:grid-cols-3 gap-3">
                <Field label="Type">
                  <Select value={move.typeId} onChange={(e) => setMove({ ...move, typeId: e.target.value, time: '' })}>
                    {types.filter((t) => t.active || t.id === a.typeId).map((t) => <option key={t.id} value={t.id}>{t.label} ({t.durationMinutes} min)</option>)}
                  </Select>
                </Field>
                <Field label="Date"><Input type="date" value={move.date} onChange={(e) => setMove({ ...move, date: e.target.value, time: '' })} /></Field>
                <Field label="Time">
                  <TimePicker date={move.date} typeId={move.typeId} excludeId={a.id} value={move.time} override={move.override} onChange={(t) => setMove({ ...move, time: t })} />
                </Field>
              </div>
              <Toggle checked={move.override} onChange={(v) => setMove({ ...move, override: v })} label="Override — allow outside hours or when fully booked" />
              <ErrorText error={m.error} />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setMode('view')}>Back</Button>
                <Button disabled={!move.date || !move.time} busy={m.isPending} onClick={() => m.mutate({ date: move.date, time: move.time, typeId: move.typeId, override: move.override })}>Save change</Button>
              </div>
            </div>
          )}

          {mode === 'cancel' && (
            <div className="space-y-4 rounded-lg border border-line p-4">
              <Field label="Reason (optional)"><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
              <ErrorText error={m.error} />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setMode('view')}>Back</Button>
                <Button variant="danger" busy={m.isPending} onClick={() => m.mutate({ status: 'cancelled', cancelReason: reason })}>Cancel appointment</Button>
              </div>
            </div>
          )}
          {mode === 'view' && <ErrorText error={m.error} />}
          <IntakeModal appointmentId={showIntake ? a.id : null} onClose={() => setShowIntake(false)} />
        </div>
      )}
    </Modal>
  );
}

export function NewAppointmentDialog({ open, onClose, initial }: {
  open: boolean;
  onClose: () => void;
  initial?: { date?: string; patient?: { id: string; fullName: string; phone: string } };
}) {
  const qc = useQueryClient();
  const types = (useAvailabilityData().data?.types ?? []).filter((t) => t.active);
  const blank = () => ({
    typeId: '', date: initial?.date ?? practiceNow().date, time: '', fullName: '', phone: '', email: '', staffNotes: '', override: false,
  });
  const [f, setF] = useState(blank);
  const [patient, setPatient] = useState<{ id: string; fullName: string; phone: string } | null>(initial?.patient ?? null);
  const [search, setSearch] = useState('');
  const found = useQuery({
    queryKey: ['admin', 'patient-search', search],
    queryFn: () => get<{ patients: PatientSummary[] }>(`/admin/patients?q=${encodeURIComponent(search)}`),
    enabled: search.trim().length >= 2 && !patient,
  });

  useEffect(() => {
    if (open) { setF(blank()); setPatient(initial?.patient ?? null); setSearch(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => { if (!f.typeId && types[0]) setF((x) => ({ ...x, typeId: types[0].id })); }, [types, f.typeId]);

  const m = useMutation({
    mutationFn: () => post<{ appointment: AdminAppointment }>('/admin/appointments', {
      typeId: f.typeId, date: f.date, time: f.time, override: f.override, staffNotes: f.staffNotes || undefined,
      ...(patient ? { patientId: patient.id } : { fullName: f.fullName, phone: f.phone, email: f.email || undefined }),
    }),
    onSuccess: () => { invalidate(qc); onClose(); },
  });
  const fields = m.error instanceof ApiError ? m.error.fields : {};

  return (
    <Modal open={open} onOpenChange={(v) => !v && onClose()} title="New appointment" wide>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <fieldset className="rounded-lg border border-line p-4 space-y-3">
          <legend className="px-1 text-[13px] font-semibold text-deep">Patient</legend>
          {patient ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px]"><span className="font-semibold text-deep">{patient.fullName}</span> · {patient.phone}</p>
              <Button variant="ghost" onClick={() => setPatient(null)}>Change</Button>
            </div>
          ) : (
            <>
              <Field label="Find an existing patient" hint="Search by name, phone or email — or enter a new patient below.">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Start typing…" />
              </Field>
              {found.data && found.data.patients.length > 0 && (
                <ul className="max-h-40 overflow-y-auto divide-y divide-line border border-line rounded-lg">
                  {found.data.patients.slice(0, 8).map((p) => (
                    <li key={p.id}><button type="button" className="w-full text-left px-3 py-2 text-[14px] hover:bg-ice" onClick={() => setPatient(p)}>{p.fullName} · {p.phone}</button></li>
                  ))}
                </ul>
              )}
              <div className="grid sm:grid-cols-3 gap-3">
                <Field label="Full name" error={fields.fullName}><Input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
                <Field label="Phone" error={fields.phone}><Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
                <Field label="Email (optional)" error={fields.email}><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
              </div>
            </>
          )}
        </fieldset>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Type">
            <Select value={f.typeId} onChange={(e) => setF({ ...f, typeId: e.target.value, time: '' })}>
              {types.map((t) => <option key={t.id} value={t.id}>{t.label} ({t.durationMinutes} min)</option>)}
            </Select>
          </Field>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value, time: '' })} /></Field>
          <Field label="Time" error={fields.time}>
            <TimePicker date={f.date} typeId={f.typeId} value={f.time} override={f.override} onChange={(t) => setF({ ...f, time: t })} />
          </Field>
        </div>
        <Toggle checked={f.override} onChange={(v) => setF({ ...f, override: v, time: '' })} label="Override — allow outside hours or when fully booked" />
        <Field label="Staff notes (optional)"><TextArea value={f.staffNotes} onChange={(e) => setF({ ...f, staffNotes: e.target.value })} maxLength={2000} /></Field>
        <ErrorText error={m.error && !Object.keys(fields).length ? m.error : null} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={m.isPending} disabled={!f.time || !f.typeId}>Book appointment</Button>
        </div>
      </form>
    </Modal>
  );
}

export function AppointmentRow({ a, onOpen, showDate }: { a: AdminAppointment; onOpen: (a: AdminAppointment) => void; showDate?: boolean }) {
  return (
    <button type="button" onClick={() => onOpen(a)} className="w-full text-left grid grid-cols-[88px_1fr_auto] items-center gap-3 px-3 py-2.5 hover:bg-ice rounded-lg">
      <span className="text-[13px] tabular-nums text-deep font-semibold">
        {showDate && <span className="block text-muted font-normal">{a.date.slice(5)}</span>}
        {formatTime12(a.time)}
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-deep truncate">{a.patient.fullName}</span>
        <span className="block text-[12px] text-muted truncate">{a.typeLabel} · {a.durationMinutes} min{a.patientNotes ? ' · has note' : ''}{a.intakeSubmitted ? ' · form ✓' : ''}{a.intakeAlerts ? ' · ⚠ health alert' : ''}</span>
      </span>
      <StatusBadge status={a.status} />
    </button>
  );
}
