import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { STATUS_LABELS, addDays, practiceNow, type SummaryReport } from '@workspace/contracts';
import { get } from '@/lib/api';
import { Card, Empty, ErrorText, Field, Input, PageHeader, Stat, pct } from '../ui';

export function Bars({ rows }: { rows: { label: string; value: number; display?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[150px_1fr_56px] items-center gap-3 text-[13px]">
          <span className="text-slate truncate">{r.label}</span>
          <span className="h-3 rounded-full bg-ice overflow-hidden"><span className="block h-full rounded-full bg-petrol" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="text-right tabular-nums text-deep font-semibold">{r.display ?? r.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function useRange(defaultDays = -30) {
  const today = practiceNow().date;
  const [from, setFrom] = useState(addDays(today, defaultDays));
  const [to, setTo] = useState(today);
  const picker = (
    <div className="flex gap-3 items-end">
      <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
      <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
    </div>
  );
  return { from, to, picker };
}

export default function ReportsPage() {
  const { from, to, picker } = useRange();
  const q = useQuery({
    queryKey: ['admin', 'reports', 'summary', from, to],
    queryFn: () => get<{ report: SummaryReport }>(`/admin/reports/summary?from=${from}&to=${to}`),
  });
  const r = q.data?.report;
  return (
    <>
      <PageHeader title="Reports" description="Appointment activity for the chosen period (by appointment date)."
        actions={<a href={`/api/admin/appointments/export.csv?from=${from}&to=${to}`} className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-line bg-white text-[14px] font-semibold text-deep hover:bg-ice"><Download className="size-4" aria-hidden />Export CSV</a>} />
      <div className="mb-6">{picker}</div>
      {q.isError && <ErrorText error={q.error} />}
      {!r ? <Empty>Loading…</Empty> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
            <Stat label="Appointments" value={r.total} />
            <Stat label="Attended" value={r.byStatus.completed + r.byStatus.arrived} />
            <Stat label="No-show rate" value={pct(r.noShowRate)} hint={`${r.byStatus.no_show} no-shows`} />
            <Stat label="Cancellation rate" value={pct(r.cancellationRate)} hint={`${r.byStatus.cancelled} cancelled`} />
            <Stat label="New patients" value={r.newPatients} />
          </div>
          <div className="grid gap-6 xl:grid-cols-3">
            <Card title="By status"><Bars rows={Object.entries(r.byStatus).map(([k, v]) => ({ label: STATUS_LABELS[k as keyof typeof STATUS_LABELS], value: v }))} /></Card>
            <Card title="By type (excluding cancelled)">{r.byType.length ? <Bars rows={r.byType.map((t) => ({ label: t.label, value: t.count }))} /> : <Empty>No data.</Empty>}</Card>
            <Card title="How patients booked">
              <Bars rows={[{ label: 'Online', value: r.bySource.online }, { label: 'By staff', value: r.bySource.staff }]} />
              <p className="mt-4 text-[13px] text-muted">{r.upcoming7Days} appointments booked for the next 7 days.</p>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
