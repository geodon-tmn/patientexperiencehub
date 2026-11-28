import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus } from 'lucide-react';
import { formatShortDate, formatTime12, instantToLocal, type AdminAppointment, type PatientSummary } from '@workspace/contracts';
import { get, patch } from '@/lib/api';
import { AppointmentDialog, NewAppointmentDialog } from '../appointment-dialogs';
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, StatusBadge } from '../ui';

const short = (iso: string | null) => (iso ? formatShortDate(instantToLocal(iso).date) : '—');

export default function PatientsPage() {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const list = useQuery({
    queryKey: ['admin', 'patients', q],
    queryFn: () => get<{ patients: PatientSummary[] }>(`/admin/patients${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  });
  const rows = list.data?.patients ?? [];
  return (
    <>
      <PageHeader title="Patients" description="Patients are added automatically when they book. Search by name, phone or email." />
      <Card>
        <form className="flex gap-2 mb-4" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()); }}>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search patients" className="max-w-[360px]" />
          <Button type="submit" variant="outline">Search</Button>
        </form>
        {list.isLoading ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>No patients found.</Empty> : (
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-[14px]">
              <thead><tr className="text-left text-[12px] text-muted border-b border-line">
                <th className="px-5 py-2 font-semibold">Name</th><th className="px-3 py-2 font-semibold">Phone</th><th className="px-3 py-2 font-semibold">Visits</th><th className="px-3 py-2 font-semibold">Last visit</th><th className="px-3 py-2 font-semibold">Next appointment</th>
              </tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-b border-line/70 hover:bg-ice">
                    <td className="px-5 py-2.5"><Link to={`/admin/patients/${p.id}`} className="font-semibold text-petrol">{p.fullName}</Link><span className="block text-[12px] text-muted">{p.email}</span></td>
                    <td className="px-3 py-2.5">{p.phone}</td>
                    <td className="px-3 py-2.5 tabular-nums">{p.appointmentCount}</td>
                    <td className="px-3 py-2.5">{short(p.lastVisit)}</td>
                    <td className="px-3 py-2.5">{short(p.nextAppointment)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

interface PatientDetail {
  patient: { id: string; fullName: string; phone: string; email: string | null; createdAt: string };
  appointments: AdminAppointment[];
}

export function PatientDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'patient', id], queryFn: () => get<PatientDetail>(`/admin/patients/${id}`) });
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '', email: '' });
  const [open, setOpen] = useState<AdminAppointment | null>(null);
  const [booking, setBooking] = useState(false);
  const save = useMutation({
    mutationFn: () => patch(`/admin/patients/${id}`, { fullName: form.fullName, phone: form.phone, email: form.email || null }),
    onSuccess: () => { setEditing(false); qc.invalidateQueries({ queryKey: ['admin', 'patient', id] }); qc.invalidateQueries({ queryKey: ['admin', 'patients'] }); },
  });

  if (q.isLoading) return <Empty>Loading…</Empty>;
  if (!q.data) return <ErrorText error={q.error} />;
  const { patient, appointments } = q.data;

  return (
    <>
      <Link to="/admin/patients" className="inline-flex items-center gap-1 text-[13px] text-petrol font-semibold mb-3"><ArrowLeft className="size-4" />All patients</Link>
      <PageHeader title={patient.fullName} description={`Patient since ${short(patient.createdAt)}`}
        actions={<Button onClick={() => setBooking(true)}><Plus className="size-4" aria-hidden />Book for this patient</Button>} />
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <Card title="Contact details" actions={!editing && <Button variant="ghost" onClick={() => { setForm({ fullName: patient.fullName, phone: patient.phone, email: patient.email ?? '' }); setEditing(true); }}>Edit</Button>}>
          {editing ? (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
              <Field label="Full name"><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
              <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <ErrorText error={save.error} />
              <div className="flex gap-2"><Button type="submit" busy={save.isPending}>Save</Button><Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button></div>
            </form>
          ) : (
            <dl className="space-y-3 text-[14px]">
              <div><dt className="text-[12px] text-muted">Phone</dt><dd>{patient.phone}</dd></div>
              <div><dt className="text-[12px] text-muted">Email</dt><dd>{patient.email ?? '—'}</dd></div>
            </dl>
          )}
        </Card>
        <Card title={`Appointments (${appointments.length})`}>
          {appointments.length === 0 ? <Empty>No appointments yet.</Empty> : (
            <ul className="divide-y divide-line -my-2">
              {appointments.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => setOpen(a)} className="w-full text-left flex items-center justify-between gap-3 py-2.5 hover:bg-ice px-2 rounded-lg">
                    <span><span className="font-semibold text-deep tabular-nums">{formatShortDate(a.date)} · {formatTime12(a.time)}</span><span className="block text-[12px] text-muted">{a.typeLabel} · {a.reference}{a.staffNotes ? ' · has staff note' : ''}</span></span>
                    <StatusBadge status={a.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <AppointmentDialog appt={open} onClose={() => setOpen(null)} />
      <NewAppointmentDialog open={booking} onClose={() => setBooking(false)} initial={{ patient }} />
    </>
  );
}
