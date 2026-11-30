import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { addDays, formatLongDate, practiceNow, type AdminAppointment } from '@workspace/contracts';
import { AppointmentDialog, AppointmentRow, NewAppointmentDialog, useAppointments } from '../appointment-dialogs';
import { Button, Card, Empty, PageHeader, Stat } from '../ui';
import { useWaitlist } from './waitlist';
import { useMessages } from './messages';
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/api';
import type { FeedbackItem, RecallItem } from '@workspace/contracts';

export default function Dashboard() {
  const today = practiceNow().date;
  const week = useAppointments(today, addDays(today, 7));
  const [open, setOpen] = useState<AdminAppointment | null>(null);
  const [creating, setCreating] = useState(false);
  const all = week.data?.appointments ?? [];
  const live = all.filter((a) => a.status !== 'cancelled');
  const todays = all.filter((a) => a.date === today);
  const tomorrow = live.filter((a) => a.date === addDays(today, 1));
  const unconfirmedTomorrow = tomorrow.filter((a) => a.status === 'booked');
  const waiting = todays.filter((a) => a.status === 'arrived');
  const wl = useWaitlist().data?.entries ?? [];
  const msgs = useMessages().data?.items ?? [];
  const fb = useQuery({ queryKey: ['admin', 'feedback', 'attention'], queryFn: () => get<{ items: FeedbackItem[] }>('/admin/feedback?filter=attention') }).data?.items ?? [];
  const recalls = useQuery({ queryKey: ['admin', 'recalls', 0], queryFn: () => get<{ items: RecallItem[] }>('/admin/recalls?ahead=0') }).data?.items ?? [];
  const todo = [
    { to: '/admin/messages', n: msgs.length, label: 'patient messages to send' },
    { to: '/admin/waitlist', n: wl.filter((e) => e.matches.length).length, label: 'waiting-list patients with a matching opening' },
    { to: '/admin/feedback', n: fb.length, label: 'feedback responses needing follow-up' },
    { to: '/admin/recalls', n: recalls.length, label: 'patients due a recall' },
    { to: '/admin/appointments', n: todays.filter((a) => a.intakeAlerts).length, label: 'patients today with health alerts on their form' },
  ].filter((t) => t.n > 0);

  return (
    <>
      <PageHeader title="Today" description={formatLongDate(today)}
        actions={<Button onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden />New appointment</Button>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Stat label="Today" value={todays.filter((a) => a.status !== 'cancelled').length} hint="appointments" />
        <Stat label="Checked in" value={waiting.length} hint="waiting now" />
        <Stat label="Tomorrow" value={tomorrow.length} hint={`${unconfirmedTomorrow.length} not yet confirmed`} />
        <Stat label="Next 7 days" value={live.length} hint="booked" />
      </div>
      {todo.length > 0 && (
        <Card title="Needs attention" className="mb-6">
          <ul className="grid gap-2 sm:grid-cols-2">
            {todo.map((t) => (
              <li key={t.to + t.label}><Link to={t.to} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 hover:bg-ice text-[14px]"><span className="inline-flex min-w-8 h-8 px-2 items-center justify-center rounded-full bg-petrol text-white font-semibold tabular-nums">{t.n}</span>{t.label}</Link></li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Card title="Today’s schedule" actions={<Link to="/admin/calendar" className="text-[13px] text-petrol font-semibold">Open calendar</Link>}>
          {week.isLoading ? <Empty>Loading…</Empty> : todays.length === 0 ? <Empty>No appointments today.</Empty> : (
            <div className="-mx-2">{todays.map((a) => <AppointmentRow key={a.id} a={a} onOpen={setOpen} />)}</div>
          )}
        </Card>
        <Card title="Tomorrow — to confirm by phone">
          {unconfirmedTomorrow.length === 0 ? <Empty>Everyone tomorrow is confirmed, or nothing is booked.</Empty> : (
            <div className="-mx-2">{unconfirmedTomorrow.map((a) => <AppointmentRow key={a.id} a={a} onOpen={setOpen} />)}</div>
          )}
        </Card>
      </div>
      <AppointmentDialog appt={open} onClose={() => setOpen(null)} />
      <NewAppointmentDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
