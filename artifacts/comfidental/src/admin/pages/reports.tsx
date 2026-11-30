import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { STATUS_LABELS, WEEKDAY_LABELS, addDays, practiceNow, type AdvancedReport, type SummaryReport } from '@workspace/contracts';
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
      <Advanced from={from} to={to} />
    </>
  );
}

const ratio = (a: number, b: number) => (b ? pct(a / b) : '—');

function Advanced({ from, to }: { from: string; to: string }) {
  const q = useQuery({
    queryKey: ['admin', 'reports', 'advanced', from, to],
    queryFn: () => get<{ report: AdvancedReport }>(`/admin/reports/advanced?from=${from}&to=${to}`),
  });
  const r = q.data?.report;
  if (!r) return q.isError ? <ErrorText error={q.error} /> : null;
  const hours = [...new Set(r.heatmap.map((h) => h.hour))].sort((a, b) => a - b);
  const maxHeat = Math.max(1, ...r.heatmap.map((h) => h.count));
  const days = [1, 2, 3, 4, 5, 6, 0];
  return (
    <>
      <div className="mt-10 mb-4 flex items-end justify-between gap-3">
        <h2 className="text-[20px] font-semibold text-deep">Operational detail</h2>
        <a href={`/api/admin/reports/monthly.csv?from=${from}&to=${to}`} className="inline-flex items-center gap-2 min-h-[36px] px-3 rounded-lg border border-line bg-white text-[13px] font-semibold text-deep hover:bg-ice"><Download className="size-4" aria-hidden />Monthly CSV</a>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
        <Stat label="Chair utilisation" value={pct(r.utilisation.rate)} hint={`${Math.round(r.utilisation.bookedMinutes / 60)} of ${Math.round(r.utilisation.openMinutes / 60)} open hours`} />
        <Stat label="Booked online" value={pct(r.onlineShare)} />
        <Stat label="Forms completed" value={ratio(r.intake.submitted, r.intake.eligible)} hint={`${r.intake.submitted} of ${r.intake.eligible}`} />
        <Stat label="Attendance confirmed" value={ratio(r.attendanceConfirmed.confirmed, r.attendanceConfirmed.eligible)} hint={`${r.attendanceConfirmed.byPatient} by patients online`} />
        <Stat label="Average rating" value={r.feedback.averageRating ?? '—'} hint={`${r.feedback.responses} of ${r.feedback.requests} replied · NPS ${r.feedback.nps ?? '—'}`} />
        <Stat label="Waiting list" value={r.waitlist.booked} hint={`booked of ${r.waitlist.joined} joined · ${r.waitlist.waitingNow} waiting`} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Monthly trend">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] tabular-nums">
              <thead><tr className="text-left text-muted"><th className="py-1 pr-3">Month</th><th className="pr-3">Booked</th><th className="pr-3">Attended</th><th className="pr-3">Cancelled</th><th className="pr-3">No-show</th><th>New patients</th></tr></thead>
              <tbody>{r.monthly.map((m) => <tr key={m.month} className="border-t border-line/70"><td className="py-1.5 pr-3 font-semibold text-deep">{m.month}</td><td className="pr-3">{m.booked}</td><td className="pr-3">{m.attended}</td><td className="pr-3">{m.cancelled}</td><td className="pr-3">{m.noShow}</td><td>{m.newPatients}</td></tr>)}</tbody>
            </table>
          </div>
        </Card>
        <Card title="Busiest times (appointments starting)">
          {hours.length === 0 ? <Empty>No data.</Empty> : (
            <div className="overflow-x-auto">
              <table className="text-[12px] tabular-nums">
                <thead><tr><th />{hours.map((h) => <th key={h} className="px-1 font-normal text-muted">{h}:00</th>)}</tr></thead>
                <tbody>{days.map((d) => (
                  <tr key={d}><th className="pr-2 text-left font-normal text-muted">{WEEKDAY_LABELS[d].slice(0, 3)}</th>
                    {hours.map((h) => { const c = r.heatmap.find((x) => x.weekday === d && x.hour === h)?.count ?? 0; return (
                      <td key={h} className="p-0.5"><span title={`${c}`} className="block size-8 rounded text-center leading-8" style={{ background: c ? `rgba(1,86,131,${0.15 + 0.85 * (c / maxHeat)})` : '#f0f6fa', color: c / maxHeat > 0.5 ? '#fff' : '#0b3550' }}>{c || ''}</span></td>
                    ); })}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="How far ahead patients book"><Bars rows={r.leadTimeDays.map((b) => ({ label: b.bucket, value: b.count }))} /></Card>
        <Card title="Notice given for cancellations"><Bars rows={r.cancellationNotice.map((b) => ({ label: b.bucket, value: b.count }))} /></Card>
        <Card title="No-show rate by weekday">
          {r.noShowByWeekday.length === 0 ? <Empty>No completed visits yet.</Empty> : (
            <Bars rows={r.noShowByWeekday.map((d) => ({ label: WEEKDAY_LABELS[d.weekday], value: d.total ? d.noShows / d.total : 0, display: `${d.noShows}/${d.total}` }))} />
          )}
        </Card>
        <Card title="Recalls">
          <dl className="grid grid-cols-3 gap-3 text-center">
            <div><dt className="text-[12px] text-muted">Due now</dt><dd className="text-[24px] font-semibold text-deep">{r.recalls.due}</dd></div>
            <div><dt className="text-[12px] text-muted">Contacted</dt><dd className="text-[24px] font-semibold text-deep">{r.recalls.contacted}</dd></div>
            <div><dt className="text-[12px] text-muted">Logged as booked</dt><dd className="text-[24px] font-semibold text-deep">{r.recalls.booked}</dd></div>
          </dl>
          <p className="mt-3 text-[12px] text-muted">{r.feedback.lowRatings} low feedback ratings (3 stars or fewer) in this period.</p>
        </Card>
      </div>
    </>
  );
}
