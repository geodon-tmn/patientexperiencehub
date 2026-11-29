import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCheck, Phone, Star } from 'lucide-react';
import {
  ANXIETY_LABELS,
  LAST_VISIT_LABELS,
  MEDICAL_CONDITIONS,
  WEEKDAY_LABELS,
  addDays,
  formatLongDate,
  practiceNow,
  type IntakeInput,
  type ManagedAppointment,
  type PublicFeedbackRequest,
} from '@workspace/contracts';
import { phoneHref, useSite } from '@/hooks/use-site';
import { ApiError, get, post } from '@/lib/api';
import { PageIntro, usePageMeta } from '@/components/primitives';
import { CheckboxField, FormField, Notice, TextAreaField } from '@/components/booking';

const selectCls = 'w-full min-h-[52px] rounded-lg border border-[#c9d5da] bg-white px-4 text-[16px] text-slate';

function Done({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="section bg-paper">
      <div className="container-site max-w-[640px]">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-mist text-petrol"><CheckCheck className="size-6" aria-hidden /></span>
        <h1 className="mt-6 h-section">{title}</h1>
        <div className="mt-4 text-[17px] text-muted space-y-4">{children}</div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------- intake form */

export function IntakePage() {
  usePageMeta('Health questionnaire | ComfiDental');
  const { token = '' } = useParams();
  const { content } = useSite();
  const appt = useQuery({ queryKey: ['manage', token], queryFn: () => get<ManagedAppointment>(`/public/manage/${token}`), retry: false });
  const [f, setF] = useState<Omit<IntakeInput, 'consentTreatment'> & { consentTreatment: boolean }>({
    dateOfBirth: '', address: '', emergencyName: '', emergencyPhone: '', doctorName: '', conditions: [], otherConditions: '',
    medications: '', allergies: '', smoker: 'no', lastDentalVisit: 'unsure', concerns: '', anxiety: 0, consentTreatment: false, signature: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => post<ManagedAppointment>(`/public/manage/${token}/intake`, f),
    onError: (e) => { setErrors(e instanceof ApiError && Object.keys(e.fields).length ? e.fields : { _: e.message }); window.scrollTo({ top: 0 }); },
  });
  const u = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  if (appt.isLoading) return <section className="section"><p className="container-site text-muted">Loading…</p></section>;
  if (!appt.data) return <Done title="We couldn’t open this form.">{appt.error?.message}</Done>;
  if (m.isSuccess) {
    return (
      <Done title="Thank you — your form is saved.">
        <p>Your dentist will review it before your appointment on {formatLongDate(appt.data.date)}. If anything changes before then, you can fill it in again.</p>
        <Link to={`/manage/${token}`} className="btn btn-primary">Back to my booking</Link>
      </Done>
    );
  }
  if (!appt.data.intake.available) {
    return (
      <Done title="The online form isn’t available for this booking.">
        <p>Please arrive a few minutes early to complete it at the practice, or call {content.contact.phoneDisplay}.</p>
        <Link to={`/manage/${token}`} className="btn btn-outline">Back to my booking</Link>
      </Done>
    );
  }

  const toggle = (id: string) => u({ conditions: f.conditions?.includes(id) ? f.conditions.filter((c) => c !== id) : [...(f.conditions ?? []), id] });

  return (
    <>
      <PageIntro eyebrow="Before your visit" title="Health questionnaire"
        intro={`For your ${appt.data.typeLabel.toLowerCase()} on ${formatLongDate(appt.data.date)}. It takes about 3 minutes and helps us care for you safely.`} />
      <section className="section">
        <form className="container-site max-w-[720px] space-y-10" noValidate onSubmit={(e) => { e.preventDefault(); setErrors({}); m.mutate(); }}>
          {appt.data.intake.submittedAt && <Notice>You already sent this form. Submitting again will replace your previous answers.</Notice>}
          <Notice>Your answers are encrypted and only practice staff can read them. Previous answers are never shown here, to protect your privacy.</Notice>
          {errors._ && <p role="alert" className="text-error">{errors._}</p>}

          <fieldset className="space-y-5">
            <legend className="text-[22px] font-semibold text-deep mb-2">About you</legend>
            <FormField id="dateOfBirth" label="Date of birth" type="date" value={f.dateOfBirth} onChange={(v) => u({ dateOfBirth: v })} error={errors.dateOfBirth} autoComplete="bday" />
            <FormField id="address" label="Home address (optional)" value={f.address ?? ''} onChange={(v) => u({ address: v })} autoComplete="street-address" maxLength={200} />
            <div className="grid sm:grid-cols-2 gap-5">
              <FormField id="emergencyName" label="Emergency contact name" value={f.emergencyName} onChange={(v) => u({ emergencyName: v })} error={errors.emergencyName} />
              <FormField id="emergencyPhone" label="Emergency contact phone" type="tel" inputMode="tel" value={f.emergencyPhone} onChange={(v) => u({ emergencyPhone: v })} error={errors.emergencyPhone} maxLength={30} />
            </div>
            <FormField id="doctorName" label="Your doctor (optional)" value={f.doctorName ?? ''} onChange={(v) => u({ doctorName: v })} />
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="text-[22px] font-semibold text-deep mb-2">Medical history</legend>
            <p className="text-[15px] text-muted">Tick any that apply to you.</p>
            <div className="grid sm:grid-cols-2 gap-3">
              {MEDICAL_CONDITIONS.map((c) => (
                <CheckboxField key={c.id} id={`cond-${c.id}`} checked={!!f.conditions?.includes(c.id)} onChange={() => toggle(c.id)}>{c.label}</CheckboxField>
              ))}
            </div>
            <TextAreaField id="otherConditions" label="Any other conditions (optional)" value={f.otherConditions ?? ''} onChange={(v) => u({ otherConditions: v })} />
            <TextAreaField id="medications" label="Medicines you take, including blood thinners (optional)" value={f.medications ?? ''} onChange={(v) => u({ medications: v })} />
            <TextAreaField id="allergies" label="Allergies — medicines, latex, foods (optional)" value={f.allergies ?? ''} onChange={(v) => u({ allergies: v })} />
            <label className="block">
              <span className="block text-[15px] font-semibold text-deep mb-2">Do you smoke or vape?</span>
              <select className={selectCls} value={f.smoker} onChange={(e) => u({ smoker: e.target.value as IntakeInput['smoker'] })}>
                <option value="no">No</option><option value="yes">Yes</option><option value="former">I used to</option>
              </select>
            </label>
          </fieldset>

          <fieldset className="space-y-5">
            <legend className="text-[22px] font-semibold text-deep mb-2">Your teeth</legend>
            <label className="block">
              <span className="block text-[15px] font-semibold text-deep mb-2">When did you last see a dentist?</span>
              <select className={selectCls} value={f.lastDentalVisit} onChange={(e) => u({ lastDentalVisit: e.target.value as IntakeInput['lastDentalVisit'] })}>
                {Object.entries(LAST_VISIT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <TextAreaField id="concerns" label="Anything bothering you, or that you’d like to discuss? (optional)" value={f.concerns ?? ''} onChange={(v) => u({ concerns: v })} maxLength={1000} />
            <div>
              <p className="text-[15px] font-semibold text-deep mb-2">How do you feel about dental visits?</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How do you feel about dental visits?">
                {ANXIETY_LABELS.map((l, i) => (
                  <button key={l} type="button" role="radio" aria-checked={f.anxiety === i} onClick={() => u({ anxiety: i })}
                    className={`min-h-[44px] px-4 rounded-full border text-[14px] ${f.anxiety === i ? 'border-petrol bg-petrol text-white' : 'border-line text-deep hover:border-petrol'}`}>{l}</button>
                ))}
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-5">
            <legend className="text-[22px] font-semibold text-deep mb-2">Confirm</legend>
            <CheckboxField id="consentTreatment" checked={f.consentTreatment} onChange={(v) => u({ consentTreatment: v })} error={errors.consentTreatment}>
              The information I have given is correct to the best of my knowledge, and I will tell the practice if it changes.
            </CheckboxField>
            <FormField id="signature" label="Type your full name to sign" value={f.signature} onChange={(v) => u({ signature: v })} error={errors.signature} autoComplete="name" />
          </fieldset>

          <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
            <Link to={`/manage/${token}`} className="btn btn-outline">Back</Link>
            <button type="submit" className="btn btn-primary sm:min-w-[220px]" disabled={m.isPending}>{m.isPending ? 'Saving…' : 'Send securely'}</button>
          </div>
        </form>
      </section>
    </>
  );
}

/* --------------------------------------------------------------- feedback */

export function FeedbackPage() {
  usePageMeta('Your feedback | ComfiDental');
  const { token = '' } = useParams();
  const q = useQuery({ queryKey: ['feedback', token], queryFn: () => get<PublicFeedbackRequest>(`/public/feedback/${token}`), retry: false });
  const [rating, setRating] = useState(0);
  const [recommend, setRecommend] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [wantsContact, setWantsContact] = useState(false);
  const m = useMutation({ mutationFn: () => post(`/public/feedback/${token}`, { rating, recommend: recommend ?? undefined, comment: comment.trim() || undefined, wantsContact }) });

  if (q.isLoading) return <section className="section"><p className="container-site text-muted">Loading…</p></section>;
  if (!q.data) return <Done title="We couldn’t open this feedback link.">{q.error?.message}</Done>;
  if (q.data.submitted || m.isSuccess) {
    return <Done title={`Thank you, ${q.data.firstName}!`}><p>Your feedback helps {q.data.practiceName} keep improving.</p><Link to="/" className="btn btn-outline">Visit our website</Link></Done>;
  }
  return (
    <>
      <PageIntro eyebrow="Your feedback" title={`How was your visit, ${q.data.firstName}?`} intro={`${q.data.typeLabel} on ${formatLongDate(q.data.date)}`} />
      <section className="section">
        <form className="container-site max-w-[640px] space-y-8" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <fieldset>
            <legend className="text-[18px] font-semibold text-deep mb-3">Overall, how was your experience?</legend>
            <div className="flex gap-2" role="radiogroup">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)}
                  className="size-12 inline-flex items-center justify-center rounded-lg hover:bg-ice">
                  <Star className={`size-8 ${n <= rating ? 'fill-[#f2b705] text-[#f2b705]' : 'text-[#b9c6cc]'}`} aria-hidden />
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-[18px] font-semibold text-deep mb-3">How likely are you to recommend us to friends or family?</legend>
            <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5" role="radiogroup">
              {Array.from({ length: 11 }, (_, n) => (
                <button key={n} type="button" role="radio" aria-checked={recommend === n} onClick={() => setRecommend(n)}
                  className={`min-h-[44px] rounded-lg border text-[15px] tabular-nums ${recommend === n ? 'border-petrol bg-petrol text-white' : 'border-line text-deep hover:border-petrol'}`}>{n}</button>
              ))}
            </div>
            <p className="mt-2 flex justify-between text-[12px] text-muted"><span>Not likely</span><span>Very likely</span></p>
          </fieldset>
          <TextAreaField id="comment" label="Anything you’d like to tell us? (optional)" value={comment} onChange={setComment} maxLength={1500} />
          <CheckboxField id="wantsContact" checked={wantsContact} onChange={setWantsContact}>Please contact me about my feedback.</CheckboxField>
          {m.error && <p role="alert" className="text-error">{m.error.message}</p>}
          <button type="submit" className="btn btn-primary" disabled={!rating || m.isPending}>{m.isPending ? 'Sending…' : 'Send feedback'}</button>
        </form>
      </section>
    </>
  );
}

/* -------------------------------------------------------------- waitlist */

export function WaitlistPage() {
  usePageMeta('Join the waiting list | ComfiDental');
  const { content, types, booking } = useSite();
  const navigate = useNavigate();
  const today = practiceNow().date;
  const online = types.filter((t) => t.bookableOnline);
  const [f, setF] = useState({
    typeId: '', earliestDate: today, latestDate: addDays(today, 14), days: [] as number[], timeOfDay: 'any',
    fullName: '', phone: '', notes: '', consent: false, website: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const m = useMutation({
    mutationFn: () => post('/public/waitlist', { ...f, typeId: f.typeId || online[0]?.id, notes: f.notes || undefined }),
    onSuccess: () => setDone(true),
    onError: (e) => setErrors(e instanceof ApiError && Object.keys(e.fields).length ? e.fields : { _: e.message }),
  });
  const u = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  if (done) {
    return (
      <Done title="You’re on the waiting list.">
        <p>As soon as a time that suits you opens up, we’ll call you on {f.phone}. If you find a time yourself, just book it as normal.</p>
        <div className="flex flex-col sm:flex-row gap-3"><Link to="/book" className="btn btn-primary">See available times</Link><button type="button" onClick={() => navigate('/')} className="btn btn-outline">Homepage</button></div>
      </Done>
    );
  }
  return (
    <>
      <PageIntro eyebrow="Waiting list" title="Can’t find a time that suits you?" intro="Tell us when you could come in. If an appointment opens up — for example after a cancellation — we’ll contact you." />
      <section className="section">
        <form className="container-site max-w-[640px] space-y-6" noValidate onSubmit={(e) => { e.preventDefault(); setErrors({}); m.mutate(); }}>
          <label className="block">
            <span className="block text-[15px] font-semibold text-deep mb-2">Appointment type</span>
            <select className={selectCls} value={f.typeId || online[0]?.id || ''} onChange={(e) => u({ typeId: e.target.value })}>
              {online.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <div className="grid sm:grid-cols-2 gap-5">
            <FormField id="earliestDate" label="Earliest date" type="date" value={f.earliestDate} onChange={(v) => u({ earliestDate: v })} error={errors.earliestDate} />
            <FormField id="latestDate" label="Latest date" type="date" value={f.latestDate} onChange={(v) => u({ latestDate: v })} error={errors.latestDate} hint={`Up to ${Math.max(booking.daysAhead, 90)} days ahead`} />
          </div>
          <fieldset>
            <legend className="text-[15px] font-semibold text-deep mb-2">Days you can come (leave blank for any day)</legend>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6, 0].map((w) => (
                <button key={w} type="button" aria-pressed={f.days.includes(w)} onClick={() => u({ days: f.days.includes(w) ? f.days.filter((d) => d !== w) : [...f.days, w] })}
                  className={`min-h-[44px] px-4 rounded-full border text-[14px] ${f.days.includes(w) ? 'border-petrol bg-petrol text-white' : 'border-line text-deep'}`}>{WEEKDAY_LABELS[w].slice(0, 3)}</button>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="block text-[15px] font-semibold text-deep mb-2">Time of day</span>
            <select className={selectCls} value={f.timeOfDay} onChange={(e) => u({ timeOfDay: e.target.value })}>
              <option value="any">Any time</option><option value="morning">Mornings</option><option value="afternoon">Afternoons</option>
            </select>
          </label>
          <FormField id="fullName" label="Full name" value={f.fullName} onChange={(v) => u({ fullName: v })} error={errors.fullName} autoComplete="name" />
          <FormField id="phone" label="Telephone number" type="tel" inputMode="tel" value={f.phone} onChange={(v) => u({ phone: v })} error={errors.phone} autoComplete="tel" maxLength={30} />
          <FormField id="notes" label="Anything else? (optional)" value={f.notes} onChange={(v) => u({ notes: v })} maxLength={300} />
          <div aria-hidden className="absolute -left-[9999px] w-px h-px overflow-hidden"><input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => u({ website: e.target.value })} /></div>
          <CheckboxField id="consent" checked={f.consent} onChange={(v) => u({ consent: v })} error={errors.consent}>
            I agree that {content.practice.name} may store these details and call me about an appointment.
          </CheckboxField>
          {errors._ && <p role="alert" className="text-error">{errors._}</p>}
          <div className="flex flex-col sm:flex-row gap-3">
            <button type="submit" className="btn btn-primary" disabled={m.isPending}>{m.isPending ? 'Adding…' : 'Join the waiting list'}</button>
            <a href={phoneHref(content)} className="btn btn-outline"><Phone className="size-4" aria-hidden />Or call us</a>
          </div>
        </form>
      </section>
    </>
  );
}
