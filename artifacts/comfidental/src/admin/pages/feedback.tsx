import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { formatShortDate, instantToLocal, type FeedbackItem } from '@workspace/contracts';
import { get, post } from '@/lib/api';
import { Button, Card, Empty, PageHeader, Select } from '../ui';
import { CopyButton } from './messages';

export default function FeedbackPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('attention');
  const q = useQuery({ queryKey: ['admin', 'feedback', filter], queryFn: () => get<{ items: FeedbackItem[] }>(`/admin/feedback?filter=${filter}`) });
  const resolve = useMutation({ mutationFn: (id: string) => post(`/admin/feedback/${id}/resolve`), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'feedback'] }) });
  const items = q.data?.items ?? [];
  return (
    <>
      <PageHeader title="Patient feedback" description="Requests are created automatically when a visit is marked completed. Low ratings and contact requests need a follow-up."
        actions={<Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-auto" aria-label="Show">
          <option value="attention">Needs follow-up</option><option value="responses">All responses</option><option value="pending">Awaiting response</option>
        </Select>} />
      <Card>
        {q.isLoading ? <Empty>Loading…</Empty> : items.length === 0 ? <Empty>{filter === 'attention' ? 'Nothing needs follow-up.' : 'Nothing here yet.'}</Empty> : (
          <ul className="divide-y divide-line">
            {items.map((f) => (
              <li key={f.id} className="py-3 grid gap-2 lg:grid-cols-[1fr_auto]">
                <div>
                  <p className="text-[14px]"><Link to={`/admin/patients/${f.patient.id}`} className="font-semibold text-deep hover:underline">{f.patient.fullName}</Link> <span className="text-muted">· {f.typeLabel} · {formatShortDate(f.date)}</span></p>
                  {f.rating ? (
                    <p className="mt-1 flex items-center gap-1" aria-label={`${f.rating} out of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`size-4 ${n <= f.rating! ? 'fill-[#f2b705] text-[#f2b705]' : 'text-[#c9d5da]'}`} aria-hidden />)}
                      {f.recommend != null && <span className="ml-2 text-[13px] text-muted">Recommend: {f.recommend}/10</span>}
                      {f.wantsContact && <span className="ml-2 text-[12px] font-semibold text-error">Wants a call · {f.patient.phone}</span>}
                    </p>
                  ) : <p className="text-[13px] text-muted">Not answered yet</p>}
                  {f.comment && <p className="mt-1 text-[14px] text-slate">“{f.comment}”</p>}
                  {f.resolvedAt && <p className="text-[12px] text-leaf-dark">Followed up {formatShortDate(instantToLocal(f.resolvedAt).date)}</p>}
                </div>
                <div className="flex gap-2 items-start">
                  {!f.respondedAt && <CopyButton text={`${window.location.origin}${f.link}`} label="Copy link" />}
                  {f.respondedAt && !f.resolvedAt && <Button onClick={() => resolve.mutate(f.id)}>Mark followed up</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
