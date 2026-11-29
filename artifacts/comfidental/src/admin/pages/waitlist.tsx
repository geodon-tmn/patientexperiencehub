import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { WEEKDAY_LABELS, addDays, formatShortDate, formatTime12, practiceNow, type PatientSummary, type WaitlistEntry } from '@workspace/contracts';
import { get, patch, post } from '@/lib/api';
import { useAvailabilityData } from '../appointment-dialogs';
import { Button, Card, Empty, ErrorText, Field, Input, Modal, PageHeader, Select } from '../ui';

const tod = { any: 'Any time', morning: 'Mornings', afternoon: 'Afternoons' };

export function useWaitlist(status = 'waiting') {
  return useQuery({ queryKey: ['admin', 'waitlist', status], queryFn: () => get<{ entries: WaitlistEntry[] }>(`/admin/waitlist?status=${status}`), refetchInterval: 120_000 });
}

export default function WaitlistPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('waiting');
  const q = useWaitlist(status);
  const [adding, setAdding] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin', 'waitlist'] }); qc.invalidateQueries({ queryKey: ['admin', 'appointments'] }); };
  const book = useMutation({ mutationFn: ({ id, date, time }: { id: string; date: string; time: string }) => post(`/admin/waitlist/${id}/book`, { date, time }), onSuccess: refresh });
  const update = useMutation({ mutationFn: ({ id, ...b }: { id: string; status?: string; contacted?: boolean }) => patch(`/admin/waitlist/${id}`, b), onSuccess: refresh });
  const entries = q.data?.entries ?? [];

  return (
    <>
      <PageHeader title="Waiting list" description="Free slots that fit each person’s preferences are found automatically. Call them, then book in one click."
        actions={<>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Show">
            <option value="waiting">Waiting</option><option value="booked">Booked</option><option value="removed,expired">Removed / expired</option>
          </Select>
          <Button onClick={() => setAdding(true)}>Add to waiting list</Button>
        </>} />
      <ErrorText error={book.error ?? update.error} />
      {q.isLoading ? <Empty>Loading…</Empty> : entries.length === 0 ? <Card><Empty>Nobody here.</Empty></Card> : (
        <div className="grid gap-4">
          {entries.map((e) => (
            <Card key={e.id}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[16px] font-semibold text-deep"><Link to={`/admin/patients/${e.patient.id}`} className="hover:underline">{e.patient.fullName}</Link> · <a href={`tel:${e.patient.phone.replace(/[^\d+]/g, '')}`} className="text-petrol">{e.patient.phone}</a></p>
                  <p className="text-[13px] text-muted">{e.typeLabel} · {formatShortDate(e.earliestDate)} – {formatShortDate(e.latestDate)} · {e.days.length ? e.days.map((d) => WEEKDAY_LABELS[d].slice(0, 3)).join(', ') : 'any day'} · {tod[e.timeOfDay]} · joined {e.source === 'online' ? 'online' : 'via staff'}{e.lastContactedAt ? ` · last called ${formatShortDate(e.lastContactedAt.slice(0, 10))}` : ''}</p>
                  {e.notes && <p className="mt-1 text-[13px] text-slate">“{e.notes}”</p>}
                </div>
                {e.status === 'waiting' && (
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => update.mutate({ id: e.id, contacted: true })}>Log call</Button>
                    <Button variant="outline" onClick={() => update.mutate({ id: e.id, status: 'removed' })}>Remove</Button>
                  </div>
                )}
              </div>
              {e.status === 'waiting' && (
                <div className="mt-3">
                  {e.matches.length === 0 ? <p className="text-[13px] text-muted">No matching openings yet — this updates automatically.</p> : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-leaf-dark">Openings that fit:</span>
                      {e.matches.map((m) => (
                        <Button key={`${m.date}${m.time}`} variant="outline" busy={book.isPending && book.variables?.id === e.id && book.variables.time === m.time && book.variables.date === m.date}
                          onClick={() => { if (confirm(`Book ${e.patient.fullName} on ${formatShortDate(m.date)} at ${formatTime12(m.time)}?`)) book.mutate({ id: e.id, ...m }); }}>
                          Book {formatShortDate(m.date)} {formatTime12(m.time)}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      <AddDialog open={adding} onClose={() => setAdding(false)} onDone={refresh} />
    </>
  );
}

function AddDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const today = practiceNow().date;
  const types = (useAvailabilityData().data?.types ?? []).filter((t) => t.active);
  const [search, setSearch] = useState('');
  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [f, setF] = useState({ typeId: '', earliestDate: today, latestDate: addDays(today, 21), timeOfDay: 'any', notes: '' });
  const found = useQuery({ queryKey: ['admin', 'patient-search', search], queryFn: () => get<{ patients: PatientSummary[] }>(`/admin/patients?q=${encodeURIComponent(search)}`), enabled: search.length >= 2 && !patient });
  const m = useMutation({
    mutationFn: () => post('/admin/waitlist', { ...f, typeId: f.typeId || types[0]?.id, patientId: patient!.id, notes: f.notes || undefined }),
    onSuccess: () => { onDone(); onClose(); setPatient(null); setSearch(''); },
  });
  return (
    <Modal open={open} onOpenChange={(v) => !v && onClose()} title="Add to waiting list">
      <div className="space-y-3">
        {patient ? <p className="text-[14px]"><strong>{patient.fullName}</strong> · {patient.phone} <Button variant="ghost" onClick={() => setPatient(null)}>Change</Button></p> : (
          <>
            <Field label="Patient" hint="Search existing patients (book them once to create a record)."><Input value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
            {found.data?.patients.slice(0, 6).map((p) => <button key={p.id} type="button" onClick={() => setPatient(p)} className="block w-full text-left px-3 py-2 text-[14px] rounded hover:bg-ice">{p.fullName} · {p.phone}</button>)}
          </>
        )}
        <Field label="Type"><Select value={f.typeId || types[0]?.id} onChange={(e) => setF({ ...f, typeId: e.target.value })}>{types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><Input type="date" value={f.earliestDate} onChange={(e) => setF({ ...f, earliestDate: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={f.latestDate} onChange={(e) => setF({ ...f, latestDate: e.target.value })} /></Field>
        </div>
        <Field label="Time of day"><Select value={f.timeOfDay} onChange={(e) => setF({ ...f, timeOfDay: e.target.value })}><option value="any">Any</option><option value="morning">Mornings</option><option value="afternoon">Afternoons</option></Select></Field>
        <Field label="Notes"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={300} /></Field>
        <ErrorText error={m.error} />
        <Button disabled={!patient} busy={m.isPending} onClick={() => m.mutate()}>Add</Button>
      </div>
    </Modal>
  );
}
