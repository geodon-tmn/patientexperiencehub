import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RECALL_OUTCOMES, RECALL_OUTCOME_LABELS, addDays, formatShortDate, instantToLocal, practiceNow, type RecallItem } from '@workspace/contracts';
import { get, post } from '@/lib/api';
import { NewAppointmentDialog } from '../appointment-dialogs';
import { Button, Card, Empty, ErrorText, Field, Input, Modal, PageHeader, Select } from '../ui';
import { CopyButton } from './messages';

export default function RecallsPage() {
  const qc = useQueryClient();
  const [ahead, setAhead] = useState(30);
  const q = useQuery({ queryKey: ['admin', 'recalls', ahead], queryFn: () => get<{ items: RecallItem[] }>(`/admin/recalls?ahead=${ahead}`) });
  const [booking, setBooking] = useState<RecallItem | null>(null);
  const [logging, setLogging] = useState<RecallItem | null>(null);
  const items = q.data?.items ?? [];
  return (
    <>
      <PageHeader title="Recalls" description="Patients due for a routine visit (based on each appointment type’s recall interval) who have nothing booked."
        actions={<Select value={ahead} onChange={(e) => setAhead(Number(e.target.value))} className="w-auto" aria-label="Show">
          <option value={0}>Due now</option><option value={30}>Due in the next 30 days</option><option value={60}>Next 60 days</option>
        </Select>} />
      <Card>
        {q.isLoading ? <Empty>Loading…</Empty> : items.length === 0 ? <Empty>No recalls due. Set recall intervals under Availability → Appointment types.</Empty> : (
          <ul className="divide-y divide-line">
            {items.map((r) => (
              <li key={r.patient.id} className="py-3 grid gap-2 lg:grid-cols-[1fr_auto] items-start">
                <div>
                  <p className="text-[15px] font-semibold text-deep"><Link to={`/admin/patients/${r.patient.id}`} className="hover:underline">{r.patient.fullName}</Link> · <a href={`tel:${r.patient.phone.replace(/[^\d+]/g, '')}`} className="text-petrol">{r.patient.phone}</a></p>
                  <p className="text-[13px] text-muted">
                    Last {r.lastTypeLabel.toLowerCase()} {formatShortDate(r.lastVisit)} · due {formatShortDate(r.dueDate)}
                    {r.overdueDays > 0 ? <span className="text-error font-semibold"> · {r.overdueDays} days overdue</span> : ` · in ${-r.overdueDays} days`}
                    {r.lastContact ? ` · ${r.contactAttempts} contact${r.contactAttempts > 1 ? 's' : ''}, last: ${RECALL_OUTCOME_LABELS[r.lastContact.outcome as keyof typeof RECALL_OUTCOME_LABELS] ?? r.lastContact.outcome} (${formatShortDate(instantToLocal(r.lastContact.at).date)})` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={r.message} label="Copy message" />
                  <Button variant="outline" onClick={() => setLogging(r)}>Log contact</Button>
                  <Button onClick={() => setBooking(r)}>Book</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <NewAppointmentDialog open={!!booking} onClose={() => { setBooking(null); qc.invalidateQueries({ queryKey: ['admin', 'recalls'] }); }}
        initial={booking ? { patient: booking.patient, date: practiceNow().date } : undefined} />
      <LogDialog item={logging} onClose={() => setLogging(null)} onDone={() => qc.invalidateQueries({ queryKey: ['admin', 'recalls'] })} />
    </>
  );
}

function LogDialog({ item, onClose, onDone }: { item: RecallItem | null; onClose: () => void; onDone: () => void }) {
  const [outcome, setOutcome] = useState<(typeof RECALL_OUTCOMES)[number]>('left_message');
  const [note, setNote] = useState('');
  const [snooze, setSnooze] = useState(addDays(practiceNow().date, 30));
  const m = useMutation({
    mutationFn: () => post(`/admin/recalls/${item!.patient.id}/contact`, { dueDate: item!.dueDate, outcome, note: note || undefined, snoozeUntil: outcome === 'snoozed' ? snooze : undefined }),
    onSuccess: () => { onDone(); onClose(); setNote(''); },
  });
  return (
    <Modal open={!!item} onOpenChange={(v) => !v && onClose()} title={`Log contact — ${item?.patient.fullName ?? ''}`}>
      <div className="space-y-3">
        <Field label="Outcome"><Select value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>{RECALL_OUTCOMES.map((o) => <option key={o} value={o}>{RECALL_OUTCOME_LABELS[o]}</option>)}</Select></Field>
        {outcome === 'snoozed' && <Field label="Remind me again on"><Input type="date" value={snooze} onChange={(e) => setSnooze(e.target.value)} /></Field>}
        <Field label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
        <p className="text-[12px] text-muted">“Declined” removes them from this recall. Booking any appointment for them also removes them from the list.</p>
        <ErrorText error={m.error} />
        <Button busy={m.isPending} onClick={() => m.mutate()}>Save</Button>
      </div>
    </Modal>
  );
}
