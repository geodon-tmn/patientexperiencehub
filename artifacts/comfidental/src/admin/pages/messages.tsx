import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { formatShortDate, formatTime12, instantToLocal, type OutboxMessage } from '@workspace/contracts';
import { get, post } from '@/lib/api';
import { Button, Card, Empty, ErrorText, PageHeader, Select } from '../ui';

const KIND: Record<string, string> = {
  attendance_request: 'Attendance check',
  feedback_request: 'Feedback request',
  recall_reminder: 'Recall reminder',
  waitlist_offer: 'Waiting-list opening',
  booking_confirmation: 'Booking confirmation',
  booking_rescheduled: 'Rescheduled',
  booking_cancelled: 'Cancelled',
};

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* ignore */ } }}>
      {done ? <Check className="size-4" /> : <Copy className="size-4" />}{done ? 'Copied' : label}
    </Button>
  );
}

const withOrigin = (body: string) => body.replace(/(^|\s)\/(feedback|manage)\//g, `$1${window.location.origin}/$2/`);

export function useMessages(show = 'todo') {
  return useQuery({ queryKey: ['admin', 'messages', show], queryFn: () => get<{ items: OutboxMessage[] }>(`/admin/messages?show=${show}`), refetchInterval: 120_000 });
}

export default function MessagesPage() {
  const qc = useQueryClient();
  const [show, setShow] = useState('todo');
  const q = useMessages(show);
  const handled = useMutation({ mutationFn: ({ id, h }: { id: string; h: boolean }) => post(`/admin/messages/${id}/handled`, { handled: h }), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'messages'] }) });
  const run = useMutation({ mutationFn: () => post<{ result: Record<string, number> }>('/admin/automation/run'), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }) });
  const items = q.data?.items ?? [];
  return (
    <>
      <PageHeader title="Patient messages"
        description="The system prepares these automatically. WhatsApp and email aren’t connected yet, so copy each message, send it from the practice phone, then tick it off."
        actions={<>
          <Select value={show} onChange={(e) => setShow(e.target.value)} className="w-auto" aria-label="Show"><option value="todo">To send</option><option value="all">All messages</option></Select>
          <Button variant="outline" busy={run.isPending} onClick={() => run.mutate()}><RefreshCw className="size-4" />Check now</Button>
        </>} />
      {run.data && <p className="mb-3 text-[13px] text-muted">Checked: {Object.entries(run.data.result).map(([k, v]) => `${v} ${k}`).join(', ')}.</p>}
      <ErrorText error={handled.error ?? run.error} />
      <Card>
        {q.isLoading ? <Empty>Loading…</Empty> : items.length === 0 ? <Empty>Nothing to send right now.</Empty> : (
          <ul className="divide-y divide-line">
            {items.map((m) => {
              const l = instantToLocal(m.dueAt);
              const body = withOrigin(m.body);
              return (
                <li key={m.id} className="py-3 grid gap-2 lg:grid-cols-[1fr_auto]">
                  <div>
                    <p className="text-[13px] text-muted"><span className="font-semibold text-deep">{KIND[m.kind] ?? m.kind}</span> · {m.patient ? `${m.patient.fullName} · ${m.patient.phone}` : '—'}{m.appointmentRef ? ` · ${m.appointmentRef}` : ''} · {formatShortDate(l.date)} {formatTime12(l.time)}</p>
                    <p className="mt-1 text-[14px] text-slate whitespace-pre-wrap">{body}</p>
                    {m.handledAt && <p className="text-[12px] text-leaf-dark">Sent by {m.handledByName ?? 'staff'}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2 items-start">
                    {body && <CopyButton text={body} />}
                    {m.patient && <a className="inline-flex items-center min-h-[40px] px-4 rounded-lg border border-line text-[14px] font-semibold text-deep hover:bg-ice" href={`tel:${m.patient.phone.replace(/[^\d+]/g, '')}`}>Call</a>}
                    {m.handledAt
                      ? <Button variant="ghost" onClick={() => handled.mutate({ id: m.id, h: false })}>Undo</Button>
                      : <Button onClick={() => handled.mutate({ id: m.id, h: true })}>Mark sent</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
