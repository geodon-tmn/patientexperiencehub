import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Navigation, Phone } from 'lucide-react';
import { site } from '@/config/site';
import { phoneHref, useSite } from '@/hooks/use-site';
import { AppointmentCta, ContactInfo, OpeningHours, PageIntro, PrimaryButton, SectionHeading, TextLink, UpcomingClosures, usePageMeta } from '@/components/primitives';
import { MapPlaceholder } from './home';

export function ServicesPage() {
  usePageMeta('Dental services | ComfiDental');
  const services = useSite().content.services.filter((x) => x.visible);
  return (
    <>
      <PageIntro eyebrow="Our services" title="Care for every stage of life." intro="Simple, gentle dental care for children, teens and adults. Choose a service to learn what to expect." />
      <section className="section">
        <ul className="container-site divide-y divide-line border-y border-line">
          {services.map((s) => (
            <li key={s.slug}>
              <Link to={`/services/${s.slug}`} className="group grid md:grid-cols-12 gap-2 md:gap-8 py-8 md:py-10 items-center" data-testid={`link-service-${s.slug}`}>
                <h2 className="md:col-span-4 text-[24px] font-semibold text-deep tracking-[-0.01em] group-hover:text-petrol transition-colors duration-200">{s.name}</h2>
                <p className="md:col-span-6 text-[16px] text-muted leading-relaxed">{s.intro}</p>
                <span className="md:col-span-2 md:justify-self-end inline-flex items-center gap-2 text-petrol font-semibold text-[15px] mt-2 md:mt-0">
                  Learn more <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <AppointmentCta />
    </>
  );
}

export function ServiceDetailPage() {
  const { slug } = useParams();
  const { content, isLive } = useSite();
  const services = content.services.filter((x) => x.visible);
  const s = services.find((x) => x.slug === slug);
  usePageMeta(s ? `${s.name} | ComfiDental` : 'Service not found | ComfiDental');
  if (!s) return isLive ? <NotFoundPage /> : null;
  return (
    <>
      <section className="bg-paper border-b border-line">
        <div className="container-site py-[clamp(48px,7vw,88px)]">
          <nav aria-label="Breadcrumb" className="text-[14px] text-muted mb-6">
            <Link to="/services" className="hover:text-petrol inline-flex min-h-[44px] items-center">Services</Link> <span aria-hidden>/</span> <span aria-current="page" className="text-slate">{s.name}</span>
          </nav>
          <SectionHeading as="h1" title={s.name} intro={s.intro} />
          {s.urgent && (
            <div role="note" className="mt-8 max-w-[640px] flex gap-3 rounded-lg border border-teal-soft bg-white p-5">
              <AlertCircle className="size-5 text-petrol shrink-0 mt-0.5" aria-hidden />
              <p className="text-[15px] text-slate">For urgent concerns please call <a href={phoneHref(content)} className="text-petrol font-semibold underline underline-offset-4">{content.contact.phoneDisplay}</a> to confirm availability.</p>
            </div>
          )}
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            {s.urgent ? (
              <a href={phoneHref(content)} className="btn btn-primary"><Phone className="size-4" aria-hidden />Call the practice</a>
            ) : (
              <PrimaryButton to={s.bookingType ? `/book?type=${s.bookingType}` : '/book'} />
            )}
            <Link to="/contact" className="btn btn-outline">Contact us</Link>
          </div>
        </div>
      </section>
      <section className="section">
        <div className="container-site grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-14">
            <div>
              <h2 className="text-[26px] font-semibold text-deep">What to expect</h2>
              <ul className="mt-6 space-y-4">
                {s.expect.map((e) => (
                  <li key={e} className="flex gap-4 text-[17px] text-slate leading-relaxed"><span className="mt-[11px] size-1.5 rounded-full bg-petrol shrink-0" aria-hidden />{e}</li>
                ))}
              </ul>
            </div>
            {s.prepare.length > 0 && (
              <div>
                <h2 className="text-[26px] font-semibold text-deep">How to prepare</h2>
                <ul className="mt-6 space-y-4">
                  {s.prepare.map((e) => (
                    <li key={e} className="flex gap-4 text-[17px] text-slate leading-relaxed"><span className="mt-[11px] size-1.5 rounded-full bg-petrol shrink-0" aria-hidden />{e}</li>
                  ))}
                </ul>
              </div>
            )}
            {s.faqs.length > 0 && <div>
              <h2 className="text-[26px] font-semibold text-deep">Frequently asked questions</h2>
              <div className="mt-6 divide-y divide-line border-y border-line">
                {s.faqs.map((f) => (
                  <details key={f.q} className="group py-2">
                    <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold text-deep [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <ArrowRight className="size-4 text-petrol shrink-0 transition-transform duration-200 group-open:rotate-90" aria-hidden />
                    </summary>
                    <p className="pb-4 text-[16px] text-muted leading-relaxed">{f.a}</p>
                  </details>
                ))}
              </div>
            </div>}
            <p className="text-[13px] text-muted">This information is general and may not apply to everyone. Your dentist will discuss what is suitable for you.</p>
          </div>
          <aside className="lg:col-span-4 lg:col-start-9">
            <div className="rounded-xl bg-ice p-6 md:p-8 lg:sticky lg:top-[calc(var(--header-h)+24px)]">
              <h2 className="text-[20px] font-semibold text-deep">Other services</h2>
              <ul className="mt-4 space-y-1">
                {services.filter((o) => o.slug !== s.slug).map((o) => (
                  <li key={o.slug}><Link to={`/services/${o.slug}`} className="flex min-h-[44px] items-center justify-between text-[15px] text-slate hover:text-petrol transition-colors duration-200">{o.name}<ArrowRight className="size-4" aria-hidden /></Link></li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}

export function AboutPage() {
  usePageMeta('About the practice | ComfiDental');
  const { content } = useSite();
  return (
    <>
      <PageIntro eyebrow="About the practice" title={content.about.title} intro={content.about.intro} />
      <section className="section">
        <div className="container-site grid gap-12 lg:grid-cols-12 items-start">
          <img src={site.photography.comfort.src} alt={site.photography.comfort.alt} loading="lazy" width={1536} height={1024} className="lg:col-span-6 w-full aspect-[4/3] object-cover rounded-xl bg-mist" />
          <dl className="lg:col-span-5 lg:col-start-8 space-y-10">
            {content.about.values.map((v) => (
              <div key={v.title}><dt className="text-[22px] font-semibold text-deep">{v.title}</dt><dd className="mt-2 text-[16px] text-muted leading-relaxed">{v.body}</dd></div>
            ))}
          </dl>
        </div>
      </section>
      <AppointmentCta />
    </>
  );
}

export function ContactPage() {
  usePageMeta('Contact | ComfiDental');
  const { content } = useSite();
  return (
    <>
      <PageIntro eyebrow="Contact" title="We’re here to help." intro="Call us, find us in Belleville, or book an appointment online." />
      <section className="section">
        <div className="container-site grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-10">
            <ContactInfo />
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3">
              <a href={phoneHref(content)} className="btn btn-primary"><Phone className="size-4" aria-hidden />Call the practice</a>
              <a href={content.contact.directionsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><Navigation className="size-4" aria-hidden />Get directions<span className="sr-only"> (opens in a new tab)</span></a>
            </div>
            <div className="rounded-xl bg-ice p-6">
              <h2 className="text-[18px] font-semibold text-deep">Book or manage online</h2>
              <p className="mt-2 text-[15px] text-muted">Choose a time online, or change an existing booking with your reference.</p>
              <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-2">
                <TextLink to="/book">Book an appointment</TextLink>
                <TextLink to="/manage">Change or cancel</TextLink>
              </div>
            </div>
          </div>
          <div className="lg:col-span-6 lg:col-start-7 space-y-8">
            <div className="rounded-xl border border-line p-6 md:p-8">
              <h2 className="text-[20px] font-semibold text-deep mb-2">Opening hours</h2>
              <OpeningHours />
              <UpcomingClosures />
            </div>
            <MapPlaceholder />
          </div>
        </div>
      </section>
    </>
  );
}

export function PrivacyPage() {
  usePageMeta('Privacy notice | ComfiDental');
  const { content } = useSite();
  return (
    <>
      <PageIntro eyebrow="Privacy" title="Privacy notice" intro={`How ${content.practice.name} looks after the information you share with us.`} />
      <section className="section">
        <div className="container-site max-w-[760px] space-y-6 text-[17px] text-slate leading-relaxed">
          {content.privacy.paragraphs.map((p) => <p key={p}>{p}</p>)}
          <p className="text-muted">Questions about your information? Call <a href={phoneHref(content)} className="text-petrol font-semibold underline underline-offset-4">{content.contact.phoneDisplay}</a>.</p>
        </div>
      </section>
    </>
  );
}

export function NotFoundPage() {
  usePageMeta('Page not found | ComfiDental');
  return (
    <section className="section">
      <div className="container-site max-w-[640px]">
        <p className="eyebrow">Page not found</p>
        <h1 className="h-section mt-4">We couldn’t find that page.</h1>
        <p className="mt-4 text-muted text-[17px]">It may have moved. These links might help.</p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <Link to="/" className="btn btn-primary">Return to homepage</Link>
          <Link to="/services" className="btn btn-outline">View services</Link>
        </div>
      </div>
    </section>
  );
}
