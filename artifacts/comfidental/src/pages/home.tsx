import { Link } from 'react-router-dom';
import { ArrowRight, Check, MapPin, Navigation, Phone } from 'lucide-react';
import { site } from '@/config/site';
import { services } from '@/config/services';
import { OpeningHours, PrimaryButton, SectionHeading, TextLink, WhatsAppTextLink, usePageMeta } from '@/components/primitives';

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative bg-white overflow-hidden">
      <div className="lg:grid lg:grid-cols-12 lg:min-h-[min(calc(100dvh-80px),760px)]">
        <div className="container-site lg:max-w-none lg:col-span-5 lg:pr-0 lg:pl-[max(64px,calc((100vw-1280px)/2+64px))] relative z-10 flex flex-col justify-center pt-12 pb-10 lg:py-24">
          <p className="eyebrow">Your family dentist in Barbados</p>
          <h1 id="hero-title" className="mt-5 text-[clamp(34px,9.4vw,44px)] lg:text-[clamp(52px,4.4vw,66px)] leading-[1.06] font-semibold tracking-[-0.03em] text-deep lg:whitespace-nowrap">
            A healthier smile<br /> starts with <span className="text-petrol">comfort.</span>
          </h1>
          <p className="mt-6 text-[18px] leading-relaxed text-muted max-w-[400px]">Gentle, personalised dental care for you and your family.</p>
          <div className="mt-9 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
            <PrimaryButton className="w-full sm:w-auto" testId="button-hero-book" />
            <WhatsAppTextLink className="self-start sm:self-auto text-[16px]" />
          </div>
          <p className="mt-6 flex items-center gap-2.5 text-[13.5px] text-muted">
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-mist text-petrol"><Check className="size-3" strokeWidth={3} aria-hidden /></span>
            Appointment confirmation and reminders via WhatsApp.
          </p>
        </div>
        <div className="hero-photo lg:col-span-7 lg:-ml-[12%] h-[clamp(300px,70vw,520px)] lg:h-auto">
          <img
            src={site.photography.hero.src}
            alt={site.photography.hero.alt}
            className="absolute inset-0 size-full object-cover object-[65%_30%]"
            fetchPriority="high"
            decoding="async"
            width={1536}
            height={1024}
          />
        </div>
      </div>
    </section>
  );
}

function TrustStrip() {
  const items = [`Serving Barbados since ${site.practice.since}`, 'Care for the whole family', 'Gentle, personalised dentistry'];
  return (
    <section aria-label="About our practice" className="container-site">
      <ul className="bg-ice rounded-xl grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-teal-soft/70 py-2 sm:py-5">
        {items.map((t) => (
          <li key={t} className="text-center text-[15px] text-slate py-3 sm:py-1 px-4">{t}</li>
        ))}
      </ul>
    </section>
  );
}

function ServicePreview() {
  return (
    <section className="section" aria-labelledby="services-title">
      <div className="container-site grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <SectionHeading id="services-title" eyebrow="Our services" title={<>Care for every<br className="hidden lg:block" /> stage of life.</>}
            intro="From routine check-ups to restorative care, we provide trusted, personalised care for children, teens and adults." />
          <TextLink to="/services" className="mt-6">View all services</TextLink>
        </div>
        <ul className="lg:col-span-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {services.map((s) => (
            <li key={s.slug}>
              <Link to={`/services/${s.slug}`} data-testid={`card-service-${s.slug}`}
                className="group h-full flex items-start justify-between gap-4 rounded-xl bg-paper border border-line/70 p-6 hover:bg-ice hover:border-teal-soft transition-colors duration-200">
                <span>
                  <span className="block text-[19px] font-semibold text-deep leading-snug">{s.name}</span>
                  <span className="block mt-2 text-[15px] text-muted leading-relaxed">{s.summary}</span>
                </span>
                <span className="shrink-0 mt-1 inline-flex size-9 items-center justify-center rounded-full bg-mist text-petrol transition-transform duration-200 group-hover:translate-x-0.5">
                  <ArrowRight className="size-4" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Comfort() {
  return (
    <section className="section bg-paper" aria-labelledby="comfort-title">
      <div className="container-site grid gap-12 lg:gap-20 lg:grid-cols-12 items-center">
        <div className="lg:col-span-6 order-2 lg:order-1">
          <img src={site.photography.comfort.src} alt={site.photography.comfort.alt} loading="lazy" decoding="async" width={1536} height={1024}
            className="w-full aspect-[4/3] object-cover rounded-xl bg-mist" />
        </div>
        <div className="lg:col-span-5 lg:col-start-8 order-1 lg:order-2">
          <SectionHeading id="comfort-title" eyebrow="The Comfidental experience" title="Your comfort comes first."
            intro="We understand that visiting the dentist can sometimes feel overwhelming. Our approach is centred on gentle care, clear communication and helping you feel comfortable throughout your visit." />
          <TextLink to="/about" className="mt-6">Learn about our practice</TextLink>
        </div>
      </div>
    </section>
  );
}

function Steps() {
  const steps = [
    ['01', 'Choose your appointment', 'Select the type of care and a date and time that works for you.'],
    ['02', 'Receive confirmation', 'Receive your appointment details through WhatsApp.'],
    ['03', 'We’ll remind you', 'Receive a reminder before your scheduled visit.'],
  ];
  return (
    <section className="section" aria-labelledby="steps-title">
      <div className="container-site">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
          <SectionHeading id="steps-title" eyebrow="Booking" title="Your next appointment, made simple." />
          <PrimaryButton className="self-start md:self-auto" testId="button-steps-book" />
        </div>
        <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-12">
          {steps.map(([n, t, c]) => (
            <li key={n} className="border-t border-line pt-6">
              <span className="text-[14px] font-semibold text-petrol tabular-nums">{n}</span>
              <h3 className="mt-3 text-[22px] font-semibold text-deep tracking-[-0.01em]">{t}</h3>
              <p className="mt-2 text-[16px] text-muted leading-relaxed max-w-[340px]">{c}</p>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-[13px] text-muted">Online booking and WhatsApp notifications shown here are proposed features, demonstrated in this prototype.</p>
      </div>
    </section>
  );
}

function Testimonials() {
  if (!site.showTestimonials) return null;
  return (
    <section className="section bg-paper" aria-labelledby="reviews-title">
      <div className="container-site">
        <SectionHeading id="reviews-title" eyebrow="Patient experiences" title="In their words." />
        <ul className="mt-12 grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <li key={i} className="rounded-xl border border-dashed border-teal-soft p-6 text-muted text-[15px]">Patient review — awaiting verified content</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Location() {
  return (
    <section className="section bg-ice/60" aria-labelledby="visit-title">
      <div className="container-site grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SectionHeading id="visit-title" eyebrow="Location & hours" title="Visit us in Belleville." />
          <dl className="mt-10 space-y-6">
            <div><dt className="text-[13px] text-muted">Location</dt><dd className="mt-1 text-[17px] text-slate">{site.contact.address.short}</dd></div>
            <div><dt className="text-[13px] text-muted">Telephone</dt><dd className="mt-1"><a href={site.contact.phoneHref} className="text-[17px] text-petrol font-semibold hover:underline underline-offset-4">{site.contact.phoneDisplay}</a></dd></div>
          </dl>
          <div className="mt-10 flex flex-col sm:flex-row flex-wrap gap-3">
            <PrimaryButton testId="button-visit-book" />
            <a href={site.contact.phoneHref} className="btn btn-outline"><Phone className="size-4" aria-hidden />Call the practice</a>
            <a href={site.contact.directionsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><Navigation className="size-4" aria-hidden />Get directions<span className="sr-only"> (opens in a new tab)</span></a>
          </div>
        </div>
        <div className="lg:col-span-6 lg:col-start-7 grid gap-8">
          <div className="rounded-xl bg-white border border-line p-6 md:p-8">
            <h3 className="text-[20px] font-semibold text-deep mb-2">Opening hours</h3>
            <OpeningHours />
          </div>
          <MapPlaceholder />
        </div>
      </div>
    </section>
  );
}

export function MapPlaceholder() {
  return (
    <a href={site.contact.directionsUrl} target="_blank" rel="noopener noreferrer"
      className="relative block rounded-xl overflow-hidden border border-line bg-mist aspect-[16/7] group"
      aria-label="Search Belleville, St Michael on Google Maps (opens in a new tab)">
      <svg className="absolute inset-0 size-full text-teal-soft" aria-hidden preserveAspectRatio="none" viewBox="0 0 400 175">
        <g stroke="currentColor" fill="none" strokeWidth="1.2">
          <path d="M0 120 C80 100 140 140 220 110 S340 60 400 80" />
          <path d="M60 0 L90 175" /><path d="M250 0 C240 60 270 120 260 175" />
          <path d="M0 40 L400 55" opacity=".6" /><path d="M150 0 L170 175" opacity=".5" />
        </g>
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-4">
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-petrol text-white"><MapPin className="size-5" aria-hidden /></span>
        <span className="text-[14px] font-semibold text-deep group-hover:underline underline-offset-4">Belleville, St Michael</span>
        <span className="text-[12px] text-muted">Illustrative map · opens a general map search</span>
      </span>
    </a>
  );
}

export default function HomePage() {
  usePageMeta('Comfidental Inc. | Family Dentistry in Barbados', 'Gentle, personalised family dental care in Belleville, St Michael, Barbados. Discover dental services and a simpler appointment experience.');
  return (
    <>
      <Hero />
      <TrustStrip />
      <ServicePreview />
      <Comfort />
      <Steps />
      <Testimonials />
      <Location />
    </>
  );
}
