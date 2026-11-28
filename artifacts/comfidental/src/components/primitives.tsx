import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { formatShortDate, formatTime12 } from '@workspace/contracts';
import { useSite, hoursRows, hoursSummary, phoneHref } from '@/hooks/use-site';
import logo from '@/assets/brand/comfidental-logo.png';
import wordmark from '@/assets/brand/comfidental-wordmark.png';
import logoWhite from '@/assets/brand/comfidental-logo-white.png';

export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    document.title = title;
    if (description) document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [title, description]);
}

export function Wordmark({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  if (light) {
    return <img src={logoWhite} alt="ComfiDental" width={300} height={90} className="h-[72px] w-auto" />;
  }
  return (
    <img
      src={compact ? wordmark : logo}
      alt="ComfiDental"
      width={compact ? 168 : 200}
      height={compact ? 41 : 60}
      className={compact ? 'h-[34px] w-auto' : 'h-[48px] lg:h-[54px] w-auto'}
    />
  );
}

export function PrimaryButton({ to = '/book', children = 'Book an appointment', className = '', icon = true, testId }: { to?: string; children?: ReactNode; className?: string; icon?: boolean; testId?: string }) {
  return (
    <Link to={to} className={`btn btn-primary ${className}`} data-testid={testId ?? 'button-book'}>
      {icon && <CalendarDays className="size-[18px]" aria-hidden />}
      {children}
    </Link>
  );
}

export function TextLink({ to, children, className = '' }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={`link-text ${className}`}>
      {children} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

export function SectionHeading({ eyebrow, title, intro, as: H = 'h2', id }: { eyebrow?: string; title: ReactNode; intro?: ReactNode; as?: 'h1' | 'h2'; id?: string }) {
  return (
    <div className="max-w-[640px]">
      {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
      <H id={id} className={H === 'h1' ? 'text-[clamp(36px,4.6vw,56px)] leading-[1.08] font-semibold tracking-[-0.025em] text-deep' : 'h-section'}>{title}</H>
      {intro && <p className="mt-5 text-[17px] leading-relaxed text-muted">{intro}</p>}
    </div>
  );
}

export function OpeningHours({ className = '' }: { className?: string }) {
  const { hours } = useSite();
  return (
    <dl className={`divide-y divide-line ${className}`}>
      {hoursRows(hours).map((h) => (
        <div key={h.weekday} className="flex justify-between gap-4 py-3 text-[15px]">
          <dt className="text-slate">{h.label}</dt>
          <dd className={h.open ? 'text-slate font-medium tabular-nums' : 'text-muted'}>{h.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function UpcomingClosures() {
  const { closures } = useSite();
  if (!closures.length) return null;
  return (
    <div className="mt-4 rounded-lg bg-ice px-4 py-3 text-[14px] text-slate">
      <p className="font-semibold text-deep mb-1">Upcoming changes to our hours</p>
      <ul className="space-y-0.5">
        {closures.slice(0, 5).map((c) => (
          <li key={`${c.date}-${c.start}`}>
            {formatShortDate(c.date)}: {c.allDay ? c.label : `${c.label} ${formatTime12(c.start!)} – ${formatTime12(c.end!)}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ContactInfo() {
  const { content, hours } = useSite();
  return (
    <ul className="space-y-5 text-[16px]">
      <li className="flex gap-4">
        <MapPin className="size-5 mt-0.5 text-petrol shrink-0" aria-hidden />
        <div><p className="text-[13px] text-muted mb-0.5">Location</p>{content.contact.addressLines.map((l) => <p key={l} className="text-slate">{l}</p>)}</div>
      </li>
      <li className="flex gap-4">
        <Phone className="size-5 mt-0.5 text-petrol shrink-0" aria-hidden />
        <div><p className="text-[13px] text-muted mb-0.5">Telephone</p>
          <a href={phoneHref(content)} className="text-slate hover:text-petrol transition-colors duration-200 inline-flex min-h-[28px] items-center" data-testid="link-phone">{content.contact.phoneDisplay}</a>
        </div>
      </li>
      {content.contact.email && (
        <li className="flex gap-4">
          <Mail className="size-5 mt-0.5 text-petrol shrink-0" aria-hidden />
          <div><p className="text-[13px] text-muted mb-0.5">Email</p>
            <a href={`mailto:${content.contact.email}`} className="text-slate hover:text-petrol inline-flex min-h-[28px] items-center">{content.contact.email}</a>
          </div>
        </li>
      )}
      <li className="flex gap-4">
        <Clock className="size-5 mt-0.5 text-petrol shrink-0" aria-hidden />
        <div><p className="text-[13px] text-muted mb-0.5">Hours</p><p className="text-slate">{hoursSummary(hours)}</p></div>
      </li>
    </ul>
  );
}

export function PageIntro({ eyebrow, title, intro }: { eyebrow: string; title: ReactNode; intro: ReactNode }) {
  return (
    <section className="bg-paper border-b border-line">
      <div className="container-site py-[clamp(56px,8vw,96px)]">
        <SectionHeading as="h1" eyebrow={eyebrow} title={title} intro={intro} />
      </div>
    </section>
  );
}

export function AppointmentCta({ title = 'Ready when you are.', copy = 'Choose a time that suits you, or call us if you would rather talk it through.' }: { title?: string; copy?: string }) {
  const { content } = useSite();
  return (
    <section className="section">
      <div className="container-site">
        <div className="rounded-xl bg-ice px-6 py-12 md:px-14 md:py-14 flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="max-w-[520px]">
            <h2 className="text-[clamp(26px,2.6vw,34px)] font-semibold tracking-[-0.02em] text-deep">{title}</h2>
            <p className="mt-3 text-muted text-[17px]">{copy}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <PrimaryButton />
            <a href={phoneHref(content)} className="btn btn-outline"><Phone className="size-4" aria-hidden />Call the practice</a>
          </div>
        </div>
      </div>
    </section>
  );
}
