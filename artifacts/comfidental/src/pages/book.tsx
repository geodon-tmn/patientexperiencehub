import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarPlus, CheckCheck, Copy, Phone } from 'lucide-react';
import { formatLongDate, formatTime12, type BookingResult } from '@workspace/contracts';
import { phoneHref, useSite } from '@/hooks/use-site';
import { ApiError, post } from '@/lib/api';
import { downloadIcs } from '@/lib/ics';
import { usePageMeta } from '@/components/primitives';
import {
  AppointmentSelector,
  BookingSummary,
  CheckboxField,
  DateTimePicker,
  FormField,
  Notice,
  ProgressIndicator,
  TextAreaField,
} from '@/components/booking';

interface Draft {
  type: string | null;
  date: string | null;
  time: string | null;
  fullName: string;
  phone: string;
  email: string;
  notes: string;
  consent: boolean;
  website: string;
}
const empty: Draft = { type: null, date: null, time: null, fullName: '', phone: '', email: '', notes: '', consent: false, website: '' };

export function BookPage() {
  usePageMeta('Book an appointment | ComfiDental');
  const { content, types, booking, isLive } = useSite();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [data, setData] = useState<Draft>(() => ({ ...empty, type: params.get('type') }));
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const update = (p: Partial<Draft>) => setData((d) => ({ ...d, ...p }));
  const type = types.find((t) => t.id === data.type);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const go = (n: number) => { setErrors({}); setStep(n); };

  const next = () => {
    const e: Record<string, string> = {};
    if (step === 1 && (!type || !type.bookableOnline)) e.type = 'Please choose an appointment type to continue.';
    if (step === 2) {
      if (!data.date) e.date = 'Please choose a date.';
      else if (!data.time) e.date = 'Please choose an available time.';
    }
    if (step === 3) {
      if (data.fullName.trim().length < 2) e.fullName = 'Please enter a full name.';
      const digits = data.phone.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) e.phone = 'Please enter a telephone number with 7 to 15 digits.';
      if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) e.email = 'Please enter a valid email address.';
      if (!data.consent) e.consent = 'Please agree so we can contact you about your appointment.';
    }
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], #type-error, #date-error')?.focus?.());
      return;
    }
    setStep(step + 1);
  };

  const onConfirm = async () => {
    setSubmitting(true);
    setErrors({});
    try {
      const result = await post<BookingResult>('/public/appointments', {
        typeId: data.type,
        date: data.date,
        time: data.time,
        fullName: data.fullName.trim(),
        phone: data.phone.trim(),
        email: data.email.trim() || undefined,
        notes: data.notes.trim() || undefined,
        consent: data.consent,
        website: data.website,
      });
      qc.invalidateQueries({ queryKey: ['availability'] });
      navigate('/book/confirmation', { replace: true, state: { result, name: data.fullName.trim() } });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slot_unavailable') {
        qc.invalidateQueries({ queryKey: ['availability'] });
        update({ time: null });
        setStep(2);
        setErrors({ date: err.message });
      } else if (err instanceof ApiError && Object.keys(err.fields).length) {
        setErrors(err.fields);
        setStep(3);
      } else {
        setErrors({ submit: err instanceof Error ? err.message : 'Something went wrong.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const titles = ['What can we help you with?', 'Select a date and time', 'Your details', 'Review and confirm'];
  const online = types.filter((t) => t.bookableOnline);
  const callOnly = types.filter((t) => !t.bookableOnline);

  if (isLive && !booking.enabled) {
    return (
      <section className="section bg-paper">
        <div className="container-site max-w-[640px]">
          <h1 className="h-section">Online booking is paused.</h1>
          <p className="mt-4 text-muted text-[17px]">Please call us and we’ll find a time that suits you.</p>
          <a href={phoneHref(content)} className="btn btn-primary mt-8"><Phone className="size-4" aria-hidden />Call {content.contact.phoneDisplay}</a>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-paper min-h-[calc(100dvh-var(--header-h))]">
      <div className="container-site max-w-[880px] py-10 md:py-16">
        <div className="flex items-center justify-between gap-4 mb-8">
          <p className="eyebrow">Book an appointment</p>
          <Link to="/manage" className="text-[14px] text-muted hover:text-petrol min-h-[44px] inline-flex items-center px-1 transition-colors duration-200">Change an existing booking</Link>
        </div>
        <ProgressIndicator step={step} />

        <div key={step} className="step-enter mt-10 rounded-xl bg-white border border-line p-5 sm:p-8 md:p-10">
          <h1 ref={headingRef} tabIndex={-1} className="text-[clamp(26px,3vw,34px)] font-semibold tracking-[-0.02em] text-deep focus:outline-none">{titles[step - 1]}</h1>

          {step === 1 && (
            <div className="mt-8 space-y-6">
              {content.booking.intro && <p className="text-[16px] text-muted">{content.booking.intro}</p>}
              {!isLive ? (
                <p className="text-muted">Loading appointment options…</p>
              ) : (
                <AppointmentSelector types={online} value={data.type} onChange={(v) => { update({ type: v, date: null, time: null }); setErrors({}); }} error={errors.type} />
              )}
              {callOnly.length > 0 && (
                <div className="rounded-lg border border-teal-soft bg-ice p-5 text-[15px] text-slate">
                  <p className="font-semibold text-deep">Need {callOnly.map((t) => t.label.toLowerCase()).join(' or ')}?</p>
                  <p className="mt-1">Please call the practice so we can confirm urgent availability with you directly.</p>
                  <a href={phoneHref(content)} className="btn btn-primary mt-4"><Phone className="size-4" aria-hidden />Call {content.contact.phoneDisplay}</a>
                </div>
              )}
            </div>
          )}

          {step === 2 && type && (
            <div className="mt-6 space-y-4">
              <DateTimePicker
                path={`/public/availability?typeId=${encodeURIComponent(type.id)}`}
                daysAhead={booking.daysAhead}
                date={data.date}
                time={data.time}
                onChange={(v) => { update(v); setErrors({}); }}
                error={errors.date}
              />
              <p className="text-[13px] text-muted">Estimated length: {type.durationMinutes} minutes. All times shown in Barbados time (AST).</p>
              <p className="text-[14px] text-slate">Can’t find a time that suits you? <Link to="/waitlist" className="text-petrol font-semibold underline underline-offset-4">Join the waiting list</Link> and we’ll call you if one opens up.</p>
            </div>
          )}

          {step === 3 && (
            <div className="mt-6 space-y-6">
              <FormField id="fullName" label="Full name" value={data.fullName} onChange={(v) => update({ fullName: v })} error={errors.fullName} autoComplete="name" />
              <FormField id="phone" label="Telephone number" type="tel" inputMode="tel" value={data.phone} onChange={(v) => update({ phone: v })} error={errors.phone} autoComplete="tel" hint="We’ll call this number if we need to reach you about your appointment." maxLength={30} />
              <FormField id="email" label="Email (optional)" type="email" inputMode="email" value={data.email} onChange={(v) => update({ email: v })} error={errors.email} autoComplete="email" />
              <TextAreaField id="notes" label="Anything we should know? (optional)" value={data.notes} onChange={(v) => update({ notes: v })} error={errors.notes}
                hint="For example, if you are a new patient or feel nervous about visits. Please don’t include detailed medical information." />
              {/* Honeypot: hidden from people, tempting to bots. */}
              <div aria-hidden className="absolute -left-[9999px] w-px h-px overflow-hidden">
                <label>Website<input tabIndex={-1} autoComplete="off" value={data.website} onChange={(e) => update({ website: e.target.value })} /></label>
              </div>
              <CheckboxField id="consent" checked={data.consent} onChange={(v) => update({ consent: v })} error={errors.consent}>
                I agree that {content.practice.name} may store these details and contact me about this appointment, as described in the <Link to="/privacy" className="text-petrol underline underline-offset-4" target="_blank">privacy notice</Link>.
              </CheckboxField>
            </div>
          )}

          {step === 4 && data.date && data.time && (
            <div className="mt-6 space-y-6">
              <BookingSummary onEdit={go} rows={[
                { label: 'Appointment type', value: type?.label ?? '', step: 1 },
                { label: 'Date', value: formatLongDate(data.date), step: 2 },
                { label: 'Time', value: `${formatTime12(data.time)} (Barbados time)`, step: 2 },
                { label: 'Name', value: data.fullName, step: 3 },
                { label: 'Telephone', value: data.phone, step: 3 },
                ...(data.email ? [{ label: 'Email', value: data.email, step: 3 }] : []),
              ]} />
              {content.booking.policy && <Notice>{content.booking.policy}</Notice>}
              {errors.submit && <p role="alert" className="text-[15px] text-error">{errors.submit}</p>}
            </div>
          )}

          <div className="mt-10 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            {step > 1 ? (
              <button type="button" onClick={() => go(step - 1)} className="btn btn-outline" data-testid="button-back"><ArrowLeft className="size-4" aria-hidden />Back</button>
            ) : (
              <Link to="/" className="btn btn-outline">Cancel</Link>
            )}
            {step < 4 ? (
              <button type="button" onClick={next} className="btn btn-primary sm:min-w-[180px]" data-testid="button-continue">Continue</button>
            ) : (
              <button type="button" onClick={onConfirm} disabled={submitting} aria-busy={submitting} className="btn btn-primary sm:min-w-[240px]" data-testid="button-confirm">
                {submitting ? 'Booking…' : 'Confirm appointment'}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function ConfirmationPage() {
  usePageMeta('Appointment confirmed | ComfiDental');
  const { content } = useSite();
  const { state } = useLocation() as { state: { result: BookingResult; name: string } | null };
  const [copied, setCopied] = useState(false);

  if (!state?.result) {
    return (
      <section className="section bg-paper">
        <div className="container-site max-w-[640px]">
          <h1 className="h-section">Looking for your booking?</h1>
          <p className="mt-4 text-muted text-[17px]">Use your booking reference and phone number to view, change or cancel an appointment.</p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link to="/manage" className="btn btn-primary">Find my booking</Link>
            <Link to="/book" className="btn btn-outline">Book an appointment</Link>
          </div>
        </div>
      </section>
    );
  }

  const r = state.result;
  const manageUrl = `${window.location.origin}/manage/${r.manageToken}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(manageUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <section className="bg-paper">
      <div className="container-site max-w-[760px] py-12 md:py-20">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-mist text-petrol"><CheckCheck className="size-6" aria-hidden /></span>
        <h1 className="mt-6 text-[clamp(32px,4vw,44px)] font-semibold tracking-[-0.025em] text-deep">You’re booked, {state.name.split(/\s+/)[0]}!</h1>
        <p className="mt-3 text-[17px] text-muted">We look forward to seeing you. {content.booking.confirmationNote}</p>
        <Link to={`/manage/${state.result.manageToken}/intake`} className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-teal-soft bg-white p-5 hover:bg-ice">
          <span><span className="block text-[16px] font-semibold text-deep">Save time at the practice</span><span className="block text-[14px] text-muted">Complete your health questionnaire online now — about 3 minutes.</span></span>
          <span className="btn btn-primary shrink-0">Start</span>
        </Link>

        <div className="mt-8 rounded-xl bg-white border border-line p-6 md:p-8">
          <p className="text-[13px] text-muted">Booking reference</p>
          <p className="text-[28px] font-semibold tracking-[0.06em] text-deep tabular-nums" data-testid="text-reference">{r.reference}</p>
          <div className="mt-6">
            <BookingSummary rows={[
              { label: 'Appointment type', value: r.typeLabel },
              { label: 'Date', value: formatLongDate(r.date) },
              { label: 'Time', value: `${formatTime12(r.time)} (Barbados time)` },
              { label: 'Location', value: content.contact.addressLines.join(', ') },
            ]} />
          </div>
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button type="button" className="btn btn-primary" onClick={() => downloadIcs({
              uid: r.reference,
              title: `${r.typeLabel} — ${content.practice.name}`,
              date: r.date,
              time: r.time,
              durationMinutes: r.durationMinutes,
              location: content.contact.addressLines.join(', '),
              description: `Booking reference ${r.reference}. Manage your booking: ${manageUrl}`,
            })}><CalendarPlus className="size-4" aria-hidden />Add to my calendar</button>
            <Link to={`/manage/${r.manageToken}`} className="btn btn-outline">View or change booking</Link>
          </div>
        </div>

        <div className="mt-6 rounded-xl bg-ice p-6">
          <h2 className="text-[17px] font-semibold text-deep">Save your booking link</h2>
          <p className="mt-1 text-[15px] text-muted">Use this private link to reschedule or cancel. You can also find your booking any time with your reference and phone number.</p>
          <div className="mt-4 flex flex-col sm:flex-row gap-2">
            <input readOnly value={manageUrl} aria-label="Your private booking link" onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-h-[48px] rounded-lg border border-line bg-white px-3 text-[14px] text-slate" />
            <button type="button" onClick={copy} className="btn btn-outline"><Copy className="size-4" aria-hidden />{copied ? 'Copied' : 'Copy link'}</button>
          </div>
        </div>

        <div className="mt-8">
          <Link to="/" className="link-text">Return to homepage</Link>
        </div>
      </div>
    </section>
  );
}
