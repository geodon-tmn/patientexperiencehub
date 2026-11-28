import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, post } from '@/lib/api';
import { Wordmark } from '@/components/primitives';
import { Button, Card, Field, Input } from '../ui';

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-paper flex items-center justify-center p-4">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex justify-center"><Wordmark /></div>
        {children}
      </div>
    </div>
  );
}

export function LoginPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { state } = useLocation() as { state: { from?: string } | null };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post('/auth/login', { email, password });
      await qc.invalidateQueries({ queryKey: ['me'] });
      navigate(state?.from && state.from !== '/admin/login' ? state.from : '/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame>
      <Card title="Staff sign-in">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email"><Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          <Field label="Password"><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
          {error && <p role="alert" className="text-[14px] text-error">{error}</p>}
          <Button type="submit" busy={busy} className="w-full">Sign in</Button>
          <p className="text-[12px] text-muted">Forgotten your password? Ask the practice owner to reset it.</p>
        </form>
      </Card>
    </Frame>
  );
}

export function ChangePasswordPage({ forced = false }: { forced?: boolean }) {
  const qc = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirm) return setErrors({ confirm: 'The new passwords do not match.' });
    setBusy(true);
    setErrors({});
    try {
      await post('/auth/change-password', { currentPassword: current, newPassword: next });
      setDone(true);
      setCurrent(''); setNext(''); setConfirm('');
      await qc.invalidateQueries({ queryKey: ['me'] });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      else setErrors({ _: err instanceof Error ? err.message : 'Could not change password.' });
    } finally {
      setBusy(false);
    }
  };

  const form = (
    <Card title={forced ? 'Choose a new password' : 'Change password'}>
      <form onSubmit={submit} className="space-y-4 max-w-[420px]">
        {forced && <p className="text-[14px] text-muted">For security, please replace the temporary password before continuing.</p>}
        <Field label="Current password" error={errors.currentPassword}><Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></Field>
        <Field label="New password" hint="At least 12 characters, with letters and numbers." error={errors.newPassword}><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required /></Field>
        <Field label="Confirm new password" error={errors.confirm}><Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></Field>
        {errors._ && <p role="alert" className="text-[14px] text-error">{errors._}</p>}
        {done && !forced && <p role="status" className="text-[14px] text-leaf-dark font-semibold">Password changed. Other devices have been signed out.</p>}
        <Button type="submit" busy={busy}>Save new password</Button>
      </form>
    </Card>
  );
  return forced ? <Frame>{form}</Frame> : form;
}
