import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ALERT_CONDITIONS,
  ANXIETY_LABELS,
  LAST_VISIT_LABELS,
  MEDICAL_CONDITIONS,
  formatLongDate,
  instantToLocal,
  type IntakeRecord,
} from '@workspace/contracts';
import { get, post } from '@/lib/api';
import { Button, Empty, ErrorText, Modal } from './ui';

const age = (dob: string) => {
  const t = new Date();
  const [y, m, d] = dob.split('-').map(Number);
  let a = t.getFullYear() - y;
  if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) a--;
  return a;
};

export function IntakeModal({ appointmentId, onClose }: { appointmentId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['admin', 'intake', appointmentId],
    queryFn: () => get<{ intake: IntakeRecord }>(`/admin/appointments/${appointmentId}/intake`),
    enabled: !!appointmentId,
    gcTime: 0,
    staleTime: 0,
  });
  const review = useMutation({
    mutationFn: () => post(`/admin/appointments/${appointmentId}/intake/review`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'intake', appointmentId] }),
  });
  const r = q.data?.intake;
  const a = r?.answers;
  const row = (label: string, value: React.ReactNode) => (
    <div className="grid sm:grid-cols-[200px_1fr] gap-1 py-2 border-b border-line/70 text-[14px]">
      <dt className="text-muted">{label}</dt><dd className="text-deep whitespace-pre-wrap">{value || '—'}</dd>
    </div>
  );
  return (
    <Modal open={!!appointmentId} onOpenChange={(v) => !v && onClose()} title="Health questionnaire" wide>
      {q.isLoading ? <Empty>Decrypting…</Empty> : !r || !a ? <ErrorText error={q.error} /> : (
        <div>
          {r.hasAlerts && <p className="mb-3 rounded-lg bg-[#fbe4e2] px-3 py-2 text-[14px] text-error font-semibold">Check alerts before treatment: {[
            ...a.conditions.filter((c) => ALERT_CONDITIONS.includes(c)).map((c) => MEDICAL_CONDITIONS.find((m) => m.id === c)?.label),
            a.allergies && `Allergies: ${a.allergies}`,
          ].filter(Boolean).join(' · ')}</p>}
          <dl>
            {row('Date of birth', `${formatLongDate(a.dateOfBirth)} (age ${age(a.dateOfBirth)})`)}
            {row('Address', a.address)}
            {row('Emergency contact', `${a.emergencyName} · ${a.emergencyPhone}`)}
            {row('Doctor', a.doctorName)}
            {row('Conditions', a.conditions.map((c) => MEDICAL_CONDITIONS.find((m) => m.id === c)?.label ?? c).join(', '))}
            {row('Other conditions', a.otherConditions)}
            {row('Medicines', a.medications)}
            {row('Allergies', a.allergies)}
            {row('Smoking / vaping', { no: 'No', yes: 'Yes', former: 'Former' }[a.smoker])}
            {row('Last dental visit', LAST_VISIT_LABELS[a.lastDentalVisit])}
            {row('Concerns', a.concerns)}
            {row('Feelings about visits', ANXIETY_LABELS[a.anxiety])}
            {row('Signed', `${a.signature} — ${formatLongDate(instantToLocal(r.submittedAt).date)}`)}
          </dl>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-[13px] text-muted">{r.reviewedAt ? `Reviewed by ${r.reviewedByName ?? 'staff'} on ${formatLongDate(instantToLocal(r.reviewedAt).date)}` : 'Not yet reviewed'}</p>
            {!r.reviewedAt && <Button busy={review.isPending} onClick={() => review.mutate()}>Mark as reviewed</Button>}
          </div>
          <p className="mt-3 text-[12px] text-muted">Viewing this form is recorded in the activity log.</p>
        </div>
      )}
    </Modal>
  );
}
