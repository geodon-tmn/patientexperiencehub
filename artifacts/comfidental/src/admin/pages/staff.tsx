import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatShortDate, instantToLocal, type StaffUser } from '@workspace/contracts';
import { get, patch, post } from '@/lib/api';
import type { Me } from '../AdminApp';
import { Button, Card, Empty, ErrorText, Field, Input, Modal, PageHeader, Select } from '../ui';

export default function StaffPage({ me }: { me: Me }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'staff'], queryFn: () => get<{ staff: StaffUser[] }>('/admin/staff') });
  const [f, setF] = useState({ name: '', email: '', role: 'staff' as 'staff' | 'owner' });
  const [secret, setSecret] = useState<{ email: string; password: string } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'staff'] });
  const add = useMutation({
    mutationFn: () => post<{ staff: StaffUser; temporaryPassword: string }>('/admin/staff', f),
    onSuccess: (r) => { setSecret({ email: r.staff.email, password: r.temporaryPassword }); setF({ name: '', email: '', role: 'staff' }); refresh(); },
  });
  const update = useMutation({ mutationFn: ({ id, ...body }: { id: string; active?: boolean; role?: string }) => patch(`/admin/staff/${id}`, body), onSuccess: refresh });
  const reset = useMutation({
    mutationFn: (u: StaffUser) => post<{ staff: StaffUser; temporaryPassword: string }>(`/admin/staff/${u.id}/reset-password`),
    onSuccess: (r) => { setSecret({ email: r.staff.email, password: r.temporaryPassword }); refresh(); },
  });

  return (
    <>
      <PageHeader title="Staff accounts" description="Give each person their own sign-in. Owners can change booking rules, manage staff and see the activity log." />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card title="Team">
          {!q.data ? <Empty>Loading…</Empty> : (
            <ul className="divide-y divide-line">
              {q.data.staff.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span>
                    <span className={`font-semibold ${u.active ? 'text-deep' : 'text-muted line-through'}`}>{u.name}</span>
                    <span className="block text-[12px] text-muted">{u.email} · {u.role === 'owner' ? 'Owner' : 'Staff'} · {u.lastLoginAt ? `last signed in ${formatShortDate(instantToLocal(u.lastLoginAt).date)}` : 'never signed in'}{u.mustChangePassword ? ' · must set password' : ''}</span>
                  </span>
                  {u.id !== me.id && (
                    <span className="flex flex-wrap gap-2">
                      <Select value={u.role} onChange={(e) => update.mutate({ id: u.id, role: e.target.value })} className="w-auto" aria-label={`Role for ${u.name}`}>
                        <option value="staff">Staff</option><option value="owner">Owner</option>
                      </Select>
                      <Button variant="outline" onClick={() => reset.mutate(u)}>Reset password</Button>
                      <Button variant="outline" onClick={() => update.mutate({ id: u.id, active: !u.active })}>{u.active ? 'Deactivate' : 'Reactivate'}</Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <ErrorText error={update.error ?? reset.error} />
        </Card>
        <Card title="Add a staff member">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
            <Field label="Full name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
            <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
            <Field label="Role">
              <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as 'staff' | 'owner' })}><option value="staff">Staff</option><option value="owner">Owner</option></Select>
            </Field>
            <ErrorText error={add.error} />
            <Button type="submit" busy={add.isPending}>Create account</Button>
          </form>
        </Card>
      </div>
      <Modal open={!!secret} onOpenChange={(v) => !v && setSecret(null)} title="Temporary password">
        {secret && (
          <div className="space-y-3 text-[14px]">
            <p>Give this to <strong>{secret.email}</strong> in person or by phone. It is shown only once, and they will be asked to choose their own password at first sign-in.</p>
            <p className="rounded-lg bg-ice px-4 py-3 font-mono text-[18px] tracking-wide text-deep select-all">{secret.password}</p>
            <Button onClick={() => setSecret(null)}>Done</Button>
          </div>
        )}
      </Modal>
    </>
  );
}
