import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { CalendarDays, Menu, MessageCircle, Phone, X } from 'lucide-react';
import { navLinks, site } from '@/config/site';
import { services } from '@/config/services';
import { useUi } from '@/context/ui';
import { useBooking } from '@/context/booking';
import { Wordmark } from './primitives';

function Header() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-[2px] border-b border-line">
      <div className="container-site flex items-center justify-between h-[var(--header-h)]">
        <Link to="/" aria-label={`${site.practice.name} home`} className="inline-flex items-center min-h-[44px]" data-testid="link-logo">
          <span className="hidden md:inline"><Wordmark /></span>
          <span className="md:hidden"><Wordmark compact /></span>
        </Link>

        <nav aria-label="Main" className="hidden lg:flex items-center gap-10">
          <ul className="flex items-center gap-9">
            {navLinks.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.to === '/'}
                  className={({ isActive }) =>
                    `relative inline-flex items-center min-h-[44px] text-[15px] transition-colors duration-200 after:absolute after:left-0 after:right-0 after:bottom-1.5 after:h-[2px] after:bg-petrol after:origin-left after:transition-transform after:duration-200 ${isActive ? 'text-petrol font-semibold after:scale-x-100' : 'text-slate hover:text-petrol after:scale-x-0 hover:after:scale-x-100'}`
                  }
                  data-testid={`link-nav-${l.label.toLowerCase()}`}
                >
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <Link to="/book" className="btn btn-primary" data-testid="button-header-book">
            <CalendarDays className="size-[18px]" aria-hidden /> Book an appointment
          </Link>
        </nav>

        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild>
            <button type="button" className="lg:hidden inline-flex items-center justify-center size-11 rounded-lg text-deep hover:bg-ice transition-colors duration-200" aria-label="Open menu" data-testid="button-menu">
              <Menu className="size-6" aria-hidden />
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-slate/30 data-[state=open]:animate-[fadeIn_200ms_ease]" />
            <Dialog.Content className="fixed inset-y-0 right-0 z-50 w-full max-w-[400px] bg-white flex flex-col data-[state=open]:animate-[slideIn_220ms_ease]" aria-describedby={undefined}>
              <div className="flex items-center justify-between px-5 h-16 border-b border-line">
                <Dialog.Title asChild><span><Wordmark compact /></span></Dialog.Title>
                <Dialog.Close className="inline-flex items-center justify-center size-11 rounded-lg text-deep hover:bg-ice" aria-label="Close menu" data-testid="button-menu-close">
                  <X className="size-6" aria-hidden />
                </Dialog.Close>
              </div>
              <nav aria-label="Mobile" className="px-5 py-6 flex-1 overflow-y-auto">
                <ul className="space-y-1">
                  {navLinks.map((l) => (
                    <li key={l.to}>
                      <NavLink to={l.to} end={l.to === '/'} onClick={() => setOpen(false)}
                        className={({ isActive }) => `flex items-center min-h-[52px] px-3 rounded-lg text-[18px] transition-colors duration-200 ${isActive ? 'bg-ice text-petrol font-semibold' : 'text-slate hover:bg-paper'}`}
                        aria-current={undefined}
                      >{l.label}</NavLink>
                    </li>
                  ))}
                </ul>
                <Link to="/book" onClick={() => setOpen(false)} className="btn btn-primary w-full mt-8"><CalendarDays className="size-[18px]" aria-hidden /> Book an appointment</Link>
                <a href={site.contact.phoneHref} className="btn btn-outline w-full mt-3"><Phone className="size-4" aria-hidden /> {site.contact.phoneDisplay}</a>
              </nav>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </header>
  );
}

function Footer() {
  const { setPrototypeOpen } = useUi();
  return (
    <footer className="bg-deep text-white/80 on-dark">
      <div className="container-site pt-20 pb-10">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <Wordmark light />
            <p className="mt-5 max-w-[320px] text-[15px] leading-relaxed">{site.practice.description}</p>
          </div>
          <nav aria-label="Footer" className="md:col-span-2">
            <h2 className="text-white text-[13px] tracking-[0.18em] uppercase font-semibold mb-4">Practice</h2>
            <ul className="space-y-1 text-[15px]">
              {[...navLinks, { to: '/book', label: 'Book an appointment' }].map((l) => (
                <li key={l.to}><Link to={l.to} className="inline-flex min-h-[40px] items-center hover:text-white transition-colors duration-200">{l.label}</Link></li>
              ))}
            </ul>
          </nav>
          <div className="md:col-span-3">
            <h2 className="text-white text-[13px] tracking-[0.18em] uppercase font-semibold mb-4">Services</h2>
            <ul className="space-y-1 text-[15px]">
              {services.map((s) => (
                <li key={s.slug}><Link to={`/services/${s.slug}`} className="inline-flex min-h-[40px] items-center hover:text-white transition-colors duration-200">{s.name}</Link></li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-3">
            <h2 className="text-white text-[13px] tracking-[0.18em] uppercase font-semibold mb-4">Visit</h2>
            <p className="text-[15px]">{site.contact.address.short}</p>
            <a href={site.contact.phoneHref} className="inline-flex min-h-[44px] items-center text-white text-[15px] hover:underline underline-offset-4">{site.contact.phoneDisplay}</a>
            {site.social.length > 0 && (
              <ul className="flex gap-4 mt-2">{site.social.map((s) => <li key={s.url}><a href={s.url} className="hover:text-white">{s.label}</a></li>)}</ul>
            )}
          </div>
        </div>
        <div className="mt-16 pt-6 border-t border-white/15 flex flex-col sm:flex-row gap-2 sm:gap-6 sm:items-center justify-between text-[13px] text-white/65">
          <p>© {new Date().getFullYear()} {site.practice.name}</p>
          <div className="flex flex-wrap gap-x-6">
            <Link to="/privacy" className="inline-flex min-h-[44px] items-center hover:text-white">Privacy information</Link>
            <button type="button" onClick={() => setPrototypeOpen(true)} className="inline-flex min-h-[44px] items-center hover:text-white" data-testid="button-prototype-info">About this prototype</button>
          </div>
        </div>
      </div>
    </footer>
  );
}

function Modal({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; children: React.ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate/35 data-[state=open]:animate-[fadeIn_200ms_ease]" />
        <Dialog.Content aria-describedby={undefined} className="fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-32px)] max-w-[460px] max-h-[88dvh] overflow-y-auto bg-white rounded-xl border border-line p-6 sm:p-8 shadow-[0_12px_40px_-12px_rgba(16,61,77,0.25)]">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-[22px] font-semibold text-deep tracking-[-0.01em]">{title}</Dialog.Title>
            <Dialog.Close className="-mt-2 -mr-2 inline-flex items-center justify-center size-11 rounded-lg text-muted hover:bg-ice" aria-label="Close"><X className="size-5" aria-hidden /></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function WhatsAppPanel() {
  const { whatsappOpen, setWhatsappOpen } = useUi();
  return (
    <Modal open={whatsappOpen} onOpenChange={setWhatsappOpen} title="WhatsApp contact (demonstration)">
      <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-muted">
        <p>When the live service is in place, patients could message the practice on WhatsApp to ask a question, request an appointment, and receive confirmations and reminders.</p>
        <div className="rounded-lg bg-ice p-4 text-slate">
          <p className="text-[13px] font-semibold text-deep mb-1">In this prototype</p>
          <p>No WhatsApp chat is opened and no messages are sent. The practice’s WhatsApp number is still to be confirmed.</p>
        </div>
        <p>For now, please call <a href={site.contact.phoneHref} className="text-petrol font-semibold underline underline-offset-4">{site.contact.phoneDisplay}</a>.</p>
      </div>
      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <Link to="/book" onClick={() => setWhatsappOpen(false)} className="btn btn-primary flex-1">Try the booking demo</Link>
        <Dialog.Close className="btn btn-outline flex-1">Close</Dialog.Close>
      </div>
    </Modal>
  );
}

function PrototypePanel() {
  const { prototypeOpen, setPrototypeOpen } = useUi();
  return (
    <Modal open={prototypeOpen} onOpenChange={setPrototypeOpen} title="About this prototype">
      <ul className="mt-4 space-y-2.5 text-[15px] text-muted list-disc pl-5 marker:text-teal-soft">
        <li>This website is a proposed client demonstration.</li>
        <li>Photography and branding are placeholders. Photographs are conceptual and do not show the actual Comfidental team or patients.</li>
        <li>Service descriptions remain subject to client approval.</li>
        <li>Appointment availability is simulated.</li>
        <li>No real appointments are booked.</li>
        <li>No WhatsApp messages are transmitted.</li>
        <li>No patient information is stored.</li>
        <li>Live integrations are outside the current prototype scope.</li>
      </ul>
      <Dialog.Close className="btn btn-outline w-full mt-6">Close</Dialog.Close>
    </Modal>
  );
}

function FloatingWhatsApp({ raised }: { raised: boolean }) {
  const { setWhatsappOpen } = useUi();
  return (
    <button
      type="button"
      onClick={() => setWhatsappOpen(true)}
      aria-label="WhatsApp the practice (demonstration)"
      data-testid="button-whatsapp-float"
      className={`fixed right-4 md:right-6 z-30 inline-flex items-center justify-center size-12 md:size-[52px] rounded-full bg-wa text-white shadow-[0_2px_8px_rgba(16,61,77,0.18)] hover:brightness-95 transition-[filter] duration-200 ${raised ? 'bottom-[calc(84px+env(safe-area-inset-bottom))]' : 'bottom-[calc(16px+env(safe-area-inset-bottom))] md:bottom-6'}`}
    >
      <MessageCircle className="size-6" aria-hidden />
    </button>
  );
}

function MobileBookBar() {
  return (
    <div className="lg:hidden fixed inset-x-0 bottom-0 z-20 bg-white/97 border-t border-line px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
      <Link to="/book" className="btn btn-primary w-[calc(100%-64px)]" data-testid="button-mobile-book">
        <CalendarDays className="size-[18px]" aria-hidden /> Book an appointment
      </Link>
    </div>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  const { reset, confirmed } = useBooking();
  const inBooking = pathname.startsWith('/book');
  const onHome = pathname === '/';
  const showBar = !inBooking && !onHome; // home hero already shows a full-width booking button

  // Clear temporary booking data whenever the visitor leaves the booking journey.
  useEffect(() => {
    if (!inBooking) reset();
  }, [inBooking, reset]);
  useEffect(() => {
    if (pathname === '/book' && confirmed) reset();
  }, [pathname, confirmed, reset]);

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:bg-white focus:px-4 focus:py-3 focus:rounded-lg focus:text-petrol">Skip to content</a>
      <Header />
      <main id="main" className={`flex-1 ${showBar ? 'pb-[76px] lg:pb-0' : ''}`}>
        <Outlet />
      </main>
      <Footer />
      {showBar && <MobileBookBar />}
      {!inBooking && <FloatingWhatsApp raised={false} />}
      <WhatsAppPanel />
      <PrototypePanel />
    </div>
  );
}
