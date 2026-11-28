import { useInfiniteQuery } from '@tanstack/react-query';
import { instantToLocal, formatShortDate, formatTime12, type AuditEntry } from '@workspace/contracts';
import { get } from '@/lib/api';
import { Button, Card, Empty, PageHeader } from '../ui';

const LABELS: Record<string, string> = {
  'auth.login': 'Signed in',
  'auth.logout': 'Signed out',
  'auth.login_failed': 'Failed sign-in',
  'auth.locked': 'Account locked after failed sign-ins',
  'auth.password_changed': 'Changed password',
  'appointment.create': 'Booked appointment',
  'appointment.update': 'Updated appointment',
  'appointment.cancel': 'Cancelled appointment (patient)',
  'appointment.reschedule': 'Rescheduled appointment (patient)',
  'appointment.lookup': 'Looked up booking (patient)',
  'appointments.export': 'Exported appointments',
  'patient.view': 'Viewed patient record',
  'patient.update': 'Edited patient details',
  'hours.update': 'Changed opening hours',
  'closure.create': 'Added closure',
  'closure.delete': 'Removed closure',
  'settings.booking': 'Changed booking rules',
  'type.create': 'Added appointment type',
  'type.update': 'Edited appointment type',
  'content.update': 'Published website content',
  'staff.create': 'Added staff member',
  'staff.update': 'Changed staff member',
  'staff.reset_password': 'Reset a staff password',
};

export default function AuditPage() {
  const q = useInfiniteQuery({
    queryKey: ['admin', 'audit'],
    queryFn: ({ pageParam }) => get<{ entries: AuditEntry[] }>(`/admin/audit${pageParam ? `?before=${pageParam}` : ''}`),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.entries.length === 100 ? last.entries.at(-1)!.id : undefined),
  });
  const entries = q.data?.pages.flatMap((p) => p.entries) ?? [];
  return (
    <>
      <PageHeader title="Activity log" description="Who did what, and when. Patient actions on the website appear as “Patient”." />
      <Card>
        {q.isLoading ? <Empty>Loading…</Empty> : (
          <ul className="divide-y divide-line text-[14px]">
            {entries.map((e) => {
              const l = instantToLocal(e.at);
              const ref = (e.details?.['reference'] as string | undefined) ?? '';
              return (
                <li key={e.id} className="grid sm:grid-cols-[150px_160px_1fr] gap-1 sm:gap-3 py-2">
                  <span className="text-muted tabular-nums">{formatShortDate(l.date)} {formatTime12(l.time)}</span>
                  <span className="font-semibold text-deep">{e.actorName ?? (e.actorType === 'patient' ? 'Patient' : e.actorType)}</span>
                  <span>{LABELS[e.action] ?? e.action}{ref ? ` · ${ref}` : ''}</span>
                </li>
              );
            })}
          </ul>
        )}
        {q.hasNextPage && <div className="mt-4"><Button variant="outline" busy={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>Load older</Button></div>}
      </Card>
    </>
  );
}
