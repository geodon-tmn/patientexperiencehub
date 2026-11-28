import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCheck, Phone } from 'lucide-react';
import { site, formatTime12 } from '@/config/site';
import { bookingTypes } from '@/config/services';
import { useBooking } from '@/context/booking';
import { formatLongDate, isDateBookable, slotsFor } from '@/lib/availability';
import { usePageMeta } from '@/components/primitives';
import { AppointmentSelector, BookingSummary, Calendar, DemoNotice, FormField, ProgressIndicator, TimeSlots } from '@/components/booking';

const SAMPLE = { name: 'Sample Patient', phone: '+1 (246) 555-0123' };
const typeLabel = (id: string | null) => bookingTypes.find((t) => t.id === id)?.label ?? '';

export function BookPage() {
  usePageMeta('Book an appointment | Comfidental Inc.');
  const { data, step, update, setStep, confirm, reset } = useBooking();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  // If a stored date/time becomes invalid (e.g. type changed), clear it.
  useEffect(() => {
    if (data.type && data.date && !isDateBookable(data.date, data.type)) update({ date: null, time: null });
    else if (data.type && data.date && data.time && !slotsFor(data.date, data.type).some((s) => s.time === data.time && s.available)) update({ time: null });
  }, [data.type, data.date, data.time, update]);

  const go = (n: number) => { setErrors({}); setStep(n); };

  const next = () => {
    const e: Record<string, string> = {};
    if (step === 1 && !data.type) e.type = 'Please choose an appointment type to continue.';
    if (step === 2) {
      if (!data.date) e.date = 'Please choose a date.';
      else if (!data.time) e.date = 'Please choose an available time.';
    }
    if (step === 3) {
      if (data.name.trim().length < 2) e.name = 'Please enter a full name.';
      const digits = data.phone.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) e.phone = 'Please enter a telephone number with 7 to 15 digits.';
    }
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], #type-error, #date-error')?.focus?.());
      return;
    }
    setStep(step + 1);
  };

  const onConfirm = () => {
    setSubmitting(true);
    window.setTimeout(() => { confirm(); navigate('/book/confirmation', { replace: true }); }, 700);
  };

  const titles = ['What can we help you with?', 'Select a date and time', 'Your details', 'Review and confirm'];

  return (
    <section className="bg-paper min-h-[calc(100dvh-var(--header-h))]">
      <div className="container-site max-w-[880px] py-10 md:py-16">
        <div className="flex items-center justify-between gap-4 mb-8">
          <p className="eyebrow">Book an appointment</p>
          <button type="button" onClick={() => { reset(); setErrors({}); }} className="text-[14px] text-muted hover:text-petrol min-h-[44px] px-1 transition-colors duration-200" data-testid="button-reset">Start over</button>
        </div>
        <ProgressIndicator step={step} />

        <div key={step} className="step-enter mt-10 rounded-xl bg-white border border-line p-5 sm:p-8 md:p-10">
          <h1 ref={headingRef} tabIndex={-1} className="text-[clamp(26px,3vw,34px)] font-semibold tracking-[-0.02em] text-deep focus:outline-none">{titles[step - 1]}</h1>

          {step === 1 && (
            <div className="mt-8 space-y-6">
              <AppointmentSelector value={data.type} onChange={(v) => { update({ type: v }); setErrors({}); }} error={errors.type} />
              {data.type === 'emergency' && (
                <div role="alert" className="rounded-lg border border-teal-soft bg-ice p-5 text-[15px] text-slate">
                  <p className="font-semibold text-deep">For urgent dental concerns, please call the practice directly.</p>
                  <p className="mt-1">We can confirm urgent availability with you by phone.</p>
                  <a href={site.contact.phoneHref} className="btn btn-primary mt-4"><Phone className="size-4" aria-hidden />Call {site.contact.phoneDisplay}</a>
                </div>
              )}
            </div>
          )}

          {step === 2 && data.type && (
            <div className="mt-6 space-y-6">
              <DemoNotice>Demonstration availability — no live appointments are being reserved.</DemoNotice>
              <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
                <Calendar value={data.date} typeId={data.type} onSelect={(d) => { update({ date: d, time: null }); setErrors({}); }} />
                <div>
                  {data.date ? (
                    <>
                      <p className="text-[14px] text-muted mb-4">{formatLongDate(data.date)}</p>
                      <TimeSlots date={data.date} typeId={data.type} value={data.time} onSelect={(t) => { update({ time: t }); setErrors({}); }} />
                    </>
                  ) : (
                    <div className="h-full min-h-[160px] rounded-xl border border-dashed border-line flex items-center justify-center text-center p-6 text-[15px] text-muted">Choose a date to see available times.</div>
                  )}
                </div>
              </div>
              {errors.date && <p id="date-error" tabIndex={-1} role="alert" className="text-[14px] text-error">{errors.date}</p>}
              <p className="text-[13px] text-muted">Estimated length: {site.booking.durations[data.type]} minutes. All times shown in Barbados time (AST).</p>
            </div>
          )}

          {step === 3 && (
            <div className="mt-6 space-y-6">
              <DemoNotice>This is a demonstration. Please use sample details — do not enter real personal or health information. Nothing is stored or sent.</DemoNotice>
              <button type="button" onClick={() => { update(SAMPLE); setErrors({}); }} className="btn btn-outline w-full sm:w-auto" data-testid="button-sample">Use sample patient information</button>
              <FormField id="name" label="Full name" value={data.name} onChange={(v) => update({ name: v })} error={errors.name} autoComplete="off" />
              <FormField id="phone" label="Telephone number" type="tel" inputMode="tel" value={data.phone} onChange={(v) => update({ phone: v })} error={errors.phone} autoComplete="off" hint="Used only to show how a WhatsApp confirmation would look." />
            </div>
          )}

          {step === 4 && data.date && data.time && (
            <div className="mt-6 space-y-6">
              <DemoNotice>No real appointment is being made. Confirming will only show a demonstration confirmation.</DemoNotice>
              <BookingSummary onEdit={go} rows={[
                { label: 'Appointment type', value: typeLabel(data.type), step: 1 },
                { label: 'Date', value: formatLongDate(data.date), step: 2 },
                { label: 'Time', value: `${formatTime12(data.time)} (Barbados time)`, step: 2 },
                { label: 'Demonstration patient name', value: data.name, step: 3 },
                { label: 'Demonstration telephone number', value: data.phone, step: 3 },
              ]} />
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
                {submitting ? 'Confirming…' : 'Confirm demo appointment'}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function ConfirmationPage() {
  usePageMeta('Appointment confirmed (demo) | Comfidental Inc.');
  const { confirmed, reset } = useBooking();
  const navigate = useNavigate();

  if (!confirmed?.date || !confirmed.time) {
    return (
      <section className="section bg-paper">
        <div className="container-site max-w-[640px]">
          <h1 className="h-section">No demonstration booking to show.</h1>
          <p className="mt-4 text-muted text-[17px]">Booking details are kept only in memory and are cleared when you leave or refresh.</p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link to="/book" className="btn btn-primary">Start a demo booking</Link>
            <Link to="/" className="btn btn-outline">Return to homepage</Link>
          </div>
        </div>
      </section>
    );
  }

  const date = formatLongDate(confirmed.date);
  const time = formatTime12(confirmed.time);
  const finish = (to: string) => { reset(); navigate(to); };

  return (
    <section className="bg-paper">
      <div className="container-site max-w-[1040px] py-12 md:py-20 grid gap-12 lg:grid-cols-[1.1fr_1fr] items-start">
        <div>
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-mist text-petrol"><CheckCheck className="size-6" aria-hidden /></span>
          <h1 className="mt-6 text-[clamp(32px,4vw,44px)] font-semibold tracking-[-0.025em] text-deep">You’re all set!</h1>
          <p className="mt-3 text-[17px] text-muted">Your demonstration appointment has been successfully completed.</p>
          <div className="mt-8">
            <BookingSummary rows={[
              { label: 'Appointment type', value: typeLabel(confirmed.type) },
              { label: 'Date', value: date },
              { label: 'Time', value: `${time} (Barbados time)` },
              { label: 'Demonstration patient name', value: confirmed.name },
              { label: 'Demonstration telephone number', value: confirmed.phone },
            ]} />
          </div>
          <div className="mt-6"><DemoNotice>No appointment has been booked and no message has been sent. These details are cleared when you leave this page.</DemoNotice></div>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <button type="button" onClick={() => finish('/')} className="btn btn-primary" data-testid="button-home">Return to homepage</button>
            <button type="button" onClick={() => finish('/book')} className="btn btn-outline">Start a new demo</button>
          </div>
        </div>

        <figure aria-label="Preview of a WhatsApp confirmation message" className="rounded-2xl border border-line bg-white overflow-hidden">
          <div className="flex items-center gap-3 bg-[#075e54] px-4 py-3 text-white">
            <span className="inline-flex size-9 items-center justify-center rounded-full bg-white/20 text-[13px] font-semibold" aria-hidden>CI</span>
            <div><p className="text-[15px] font-semibold">{site.practice.name}</p><p className="text-[12px] text-white/75">WhatsApp preview</p></div>
          </div>
          <div className="bg-[#efeae2] px-4 py-6 min-h-[240px]">
            <div className="max-w-[88%] rounded-lg rounded-tl-none bg-white px-4 py-3 text-[15px] text-[#1f2c33] leading-relaxed shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]">
              <p>Hello! Your demonstration appointment with {site.practice.name} has been scheduled for {date} at {time}.</p>
              <p className="mt-2">Appointment: {typeLabel(confirmed.type)}</p>
              <p className="mt-1 text-right text-[11px] text-[#667781]">Demo</p>
            </div>
          </div>
          <figcaption className="px-5 py-4 text-[13px] text-muted border-t border-line">This is an example of the confirmation message patients could receive when the live appointment system is implemented.</figcaption>
        </figure>
      </div>
    </section>
  );
}
