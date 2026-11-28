import { useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { APPOINTMENT_STATUSES, STATUS_LABELS, addDays, formatShortDate, formatTime12, practiceNow, type AdminAppointment } from '@workspace/contracts';
import { AppointmentDialog, NewAppointmentDialog, useAppointments } from '../appointment-dialogs';
import { Button, Card, Empty, Field, Input, PageHeader, Select, StatusBadge } from '../ui';

export default function AppointmentsPage() {
  const today = practiceNow().date;
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 30));
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<AdminAppointment | null>(null);
  const [creating, setCreating] = useState(false);
  const extra = `${status ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
  const list = useAppointments(from, to, extra);
  const rows = list.data?.appointments ?? [];
  const exportUrl = `/api/admin/appointments/export.csv?from=${from}&to=${to}${extra}`;

  return (
    <>
      <PageHeader title="Appointments" description="Search, filter and export bookings."
        actions={<>
          <a href={exportUrl} className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-line bg-white text-[14px] font-semibold text-deep hover:bg-ice"><Download className="size-4" aria-hidden />Export CSV</a>
          <Button onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden />New appointment</Button>
        </>} />
      <Card>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end mb-4" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()); }}>
          <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {APPOINTMENT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          <Field label="Search"><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, phone or reference" /></Field>
          <Button type="submit" variant="outline">Search</Button>
        </form>
        {list.isLoading ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>No appointments match.</Empty> : (
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-[14px]">
              <thead><tr className="text-left text-[12px] text-muted border-b border-line">
                <th className="px-5 py-2 font-semibold">When</th><th className="px-3 py-2 font-semibold">Patient</th><th className="px-3 py-2 font-semibold">Type</th><th className="px-3 py-2 font-semibold">Status</th><th className="px-3 py-2 font-semibold">Ref</th><th className="px-3 py-2 font-semibold">Source</th>
              </tr></thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-line/70 hover:bg-ice cursor-pointer" onClick={() => setOpen(a)}>
                    <td className="px-5 py-2.5 whitespace-nowrap tabular-nums">{formatShortDate(a.date)} · {formatTime12(a.time)}</td>
                    <td className="px-3 py-2.5"><span className="font-semibold text-deep">{a.patient.fullName}</span><span className="block text-[12px] text-muted">{a.patient.phone}</span></td>
                    <td className="px-3 py-2.5">{a.typeLabel}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={a.status} /></td>
                    <td className="px-3 py-2.5 tabular-nums text-muted">{a.reference}</td>
                    <td className="px-3 py-2.5 text-muted">{a.source === 'online' ? 'Online' : 'Staff'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[12px] text-muted">{rows.length} appointment{rows.length === 1 ? '' : 's'}</p>
      </Card>
      <AppointmentDialog appt={open} onClose={() => setOpen(null)} />
      <NewAppointmentDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
