import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Phone } from 'lucide-react';
import { STATUS_LABELS, formatLongDate, formatTime12, type ManagedAppointment } from '@workspace/contracts';
import { phoneHref, useSite } from '@/hooks/use-site';
import { ApiError, get, post } from '@/lib/api';
import { downloadIcs } from '@/lib/ics';
import { PageIntro, usePageMeta } from '@/components/primitives';
import { BookingSummary, DateTimePicker, FormField, Notice } from '@/components/booking';

export function LookupPage() {
  usePageMeta('Manage a booking | ComfiDental');
  const navigate = useNavigate();
  const [reference, setReference] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const { manageToken } = await post<{ manageToken: string }>('/public/manage/lookup', { reference, phone });
      navigate(`/manage/${manageToken}`);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      else setErrors({ _: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageIntro eyebrow="Manage a booking" title="Find your appointment." intro="Enter the booking reference you received when you booked, and the phone number you used." />
      <section className="section">
        <form onSubmit={submit} className="container-site max-w-[520px] space-y-6" noValidate>
          <FormField id="reference" label="Booking reference" value={reference} onChange={(v) => setReference(v.toUpperCase())} error={errors.reference} hint="For example CD-7KQ2MX" autoComplete="off" maxLength={9} />
          <FormField id="phone" label="Telephone number" type="tel" inputMode="tel" value={phone} onChange={setPhone} error={errors.phone} autoComplete="tel" maxLength={30} />
          {errors._ && <p role="alert" className="text-[15px] text-error">{errors._}</p>}
          <button type="submit" disabled={busy} className="btn btn-primary w-full sm:w-auto">{busy ? 'Searching…' : 'Find my booking'}</button>
        </form>
      </section>
    </>
  );
}

export function ManagePage() {
  usePageMeta('Your appointment | ComfiDental');
  const { token = '' } = useParams();
  const { content, booking } = useSite();
  const qc = useQueryClient();
  const key = ['manage', token];
  const q = useQuery({ queryKey: key, queryFn: () => get<ManagedAppointment>(`/public/manage/${token}`), retry: false });
  const [mode, setMode] = useState<'view' | 'reschedule' | 'cancel'>('view');
  const [pick, setPick] = useState<{ date: string | null; time: string | null }>({ date: null, time: null });
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const onSuccess = (a: ManagedAppointment, msg: string) => {
    qc.setQueryData(key, a);
    qc.invalidateQueries({ queryKey: ['availability'] });
    setMode('view');
    setError(null);
    setDone(msg);
  };
  const reschedule = useMutation({
    mutationFn: () => post<ManagedAppointment>(`/public/manage/${token}/reschedule`, pick),
    onSuccess: (a) => onSuccess(a, 'Your appointment has been moved.'),
    onError: (e) => { setError(e.message); if (e instanceof ApiError && e.code === 'slot_unavailable') qc.invalidateQueries({ queryKey: ['availability'] }); },
  });
  const confirmAttend = useMutation({
    mutationFn: () => post<ManagedAppointment>(`/public/manage/${token}/confirm`),
    onSuccess: (a) => onSuccess(a, 'Thank you — we’ve noted that you’ll be there.'),
    onError: (e) => setError(e.message),
  });
  const cancel = useMutation({
    mutationFn: () => post<ManagedAppointment>(`/public/manage/${token}/cancel`, { reason: reason.trim() || undefined }),
    onSuccess: (a) => onSuccess(a, 'Your appointment has been cancelled.'),
    onError: (e) => setError(e.message),
  });

  if (q.isLoading) return <section className="section"><p className="container-site text-muted">Loading your booking…</p></section>;
  if (q.isError || !q.data) {
    return (
      <section className="section bg-paper">
        <div className="container-site max-w-[640px]">
          <h1 className="h-section">We couldn’t open that booking.</h1>
          <p className="mt-4 text-muted text-[17px]">{q.error?.message ?? 'The link may be out of date.'} If you looked up your booking again, only the newest link works.</p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link to="/manage" className="btn btn-primary">Find my booking</Link>
            <a href={phoneHref(content)} className="btn btn-outline"><Phone className="size-4" aria-hidden />Call the practice</a>
          </div>
        </div>
      </section>
    );
  }

  const a = q.data;
  const cancelled = a.status === 'cancelled';
  const manageUrl = `${window.location.origin}/manage/${token}`;

  return (
    <section className="bg-paper min-h-[calc(100dvh-var(--header-h))]">
      <div className="container-site max-w-[880px] py-10 md:py-16">
        <p className="eyebrow">Your appointment</p>
        <h1 className="mt-4 text-[clamp(28px,3.4vw,40px)] font-semibold tracking-[-0.02em] text-deep">
          {cancelled ? 'This appointment is cancelled.' : `Hi ${a.firstName}, here are your booking details.`}
        </h1>
        {done && <p role="status" className="mt-4 rounded-lg bg-mist px-4 py-3 text-[15px] text-deep font-semibold">{done}</p>}

        <div className="mt-8 rounded-xl bg-white border border-line p-5 sm:p-8">
          <BookingSummary rows={[
            { label: 'Reference', value: a.reference },
            { label: 'Appointment type', value: a.typeLabel },
            { label: 'Date', value: formatLongDate(a.date) },
            { label: 'Time', value: `${formatTime12(a.time)} (Barbados time)` },
            { label: 'Status', value: STATUS_LABELS[a.status] },
          ]} />

          {mode === 'view' && !cancelled && (
            <div className="mt-6 space-y-4">
              {a.canConfirmAttendance && (
                <div className="rounded-lg border border-teal-soft bg-ice p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[15px] text-deep"><span className="font-semibold">Will you be there?</span> Let us know so we can plan your visit.</p>
                  <button type="button" className="btn btn-primary" disabled={confirmAttend.isPending} onClick={() => confirmAttend.mutate()} data-testid="button-confirm-attendance">{confirmAttend.isPending ? 'Saving…' : 'Yes, I’ll be there'}</button>
                </div>
              )}
              {a.intake.available && (
                <Link to={`/manage/${token}/intake`} className="flex items-center justify-between gap-3 rounded-lg border border-line p-4 hover:bg-ice">
                  <span className="text-[15px]"><span className="font-semibold text-deep">Health questionnaire</span><span className="block text-muted">{a.intake.submittedAt ? 'Received — thank you. Open to update your answers.' : 'Please complete before your visit (about 3 minutes).'}</span></span>
                  <span className="link-text">{a.intake.submittedAt ? 'Update' : 'Start'}</span>
                </Link>
              )}
              {!a.canChange && a.changeBlockedReason && <Notice>{a.changeBlockedReason}</Notice>}
              <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                {a.canChange && (
                  <>
                    <button type="button" className="btn btn-primary" onClick={() => { setMode('reschedule'); setDone(null); setPick({ date: null, time: null }); }} data-testid="button-reschedule">Change date or time</button>
                    <button type="button" className="btn btn-outline" onClick={() => { setMode('cancel'); setDone(null); }} data-testid="button-cancel">Cancel appointment</button>
                  </>
                )}
                <button type="button" className="btn btn-outline" onClick={() => downloadIcs({
                  uid: a.reference, title: `${a.typeLabel} — ${content.practice.name}`, date: a.date, time: a.time,
                  durationMinutes: a.durationMinutes, location: content.contact.addressLines.join(', '),
                  description: `Booking reference ${a.reference}. Manage your booking: ${manageUrl}`,
                })}><CalendarPlus className="size-4" aria-hidden />Add to calendar</button>
                <a href={phoneHref(content)} className="btn btn-outline"><Phone className="size-4" aria-hidden />Call us</a>
              </div>
            </div>
          )}

          {mode === 'reschedule' && (
            <div className="mt-8 space-y-6">
              <h2 className="text-[22px] font-semibold text-deep">Choose a new time</h2>
              <DateTimePicker path={`/public/manage/${token}/availability`} daysAhead={booking.daysAhead} date={pick.date} time={pick.time} onChange={(v) => { setPick(v); setError(null); }} />
              {error && <p role="alert" className="text-[15px] text-error">{error}</p>}
              <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
                <button type="button" className="btn btn-outline" onClick={() => { setMode('view'); setError(null); }}>Keep current time</button>
                <button type="button" className="btn btn-primary" disabled={!pick.date || !pick.time || reschedule.isPending} onClick={() => reschedule.mutate()} data-testid="button-confirm-reschedule">
                  {reschedule.isPending ? 'Moving…' : pick.date && pick.time ? `Move to ${formatTime12(pick.time)}, ${formatLongDate(pick.date)}` : 'Choose a time'}
                </button>
              </div>
            </div>
          )}

          {mode === 'cancel' && (
            <div className="mt-8 space-y-5">
              <h2 className="text-[22px] font-semibold text-deep">Cancel this appointment?</h2>
              <FormField id="reason" label="Reason (optional)" value={reason} onChange={setReason} maxLength={300} hint="This helps us improve — you don’t have to tell us." />
              {error && <p role="alert" className="text-[15px] text-error">{error}</p>}
              <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
                <button type="button" className="btn btn-outline" onClick={() => { setMode('view'); setError(null); }}>Keep my appointment</button>
                <button type="button" className="btn btn-primary bg-error hover:bg-[#8f1f18]" disabled={cancel.isPending} onClick={() => cancel.mutate()} data-testid="button-confirm-cancel">
                  {cancel.isPending ? 'Cancelling…' : 'Yes, cancel it'}
                </button>
              </div>
            </div>
          )}

          {a.feedbackToken && (
            <div className="mt-6 rounded-lg border border-teal-soft bg-ice p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[15px] text-deep"><span className="font-semibold">How was your visit?</span> We’d love your feedback.</p>
              <Link to={`/feedback/${a.feedbackToken}`} className="btn btn-primary">Leave feedback</Link>
            </div>
          )}
          {error && mode === 'view' && <p role="alert" className="mt-4 text-[15px] text-error">{error}</p>}

          {cancelled && (
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <Link to="/book" className="btn btn-primary">Book a new appointment</Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
