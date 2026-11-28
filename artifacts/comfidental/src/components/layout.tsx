import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { CalendarDays, Info, Menu, Phone, X } from 'lucide-react';
import { navLinks } from '@/config/site';
import { phoneHref, useSite } from '@/hooks/use-site';
import { Wordmark } from './primitives';

function Announcement() {
  const { content } = useSite();
  if (!content.announcement.enabled || !content.announcement.text) return null;
  return (
    <div role="region" aria-label="Practice announcement" className="bg-deep text-white on-dark">
      <p className="container-site flex items-center gap-2.5 py-2.5 text-[14px]">
        <Info className="size-4 shrink-0 text-teal-soft" aria-hidden />
        {content.announcement.text}
      </p>
    </div>
  );
}

function Header() {
  const { content } = useSite();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-[2px] border-b border-line">
      <div className="container-site flex items-center justify-between h-[var(--header-h)]">
        <Link to="/" aria-label={`${content.practice.name} home`} className="inline-flex items-center min-h-[44px]" data-testid="link-logo">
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
                <a href={phoneHref(content)} className="btn btn-outline w-full mt-3"><Phone className="size-4" aria-hidden /> {content.contact.phoneDisplay}</a>
                <Link to="/manage" onClick={() => setOpen(false)} className="flex items-center min-h-[52px] px-3 mt-4 rounded-lg text-[16px] text-petrol hover:bg-paper">Change or cancel a booking</Link>
              </nav>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </header>
  );
}

function Footer() {
  const { content } = useSite();
  const services = content.services.filter((x) => x.visible);
  return (
    <footer className="bg-deep text-white/80 on-dark">
      <div className="container-site pt-20 pb-10">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <Wordmark light />
            <p className="mt-5 max-w-[320px] text-[15px] leading-relaxed">{content.practice.description}</p>
          </div>
          <nav aria-label="Footer" className="md:col-span-2">
            <h2 className="text-white text-[13px] tracking-[0.18em] uppercase font-semibold mb-4">Practice</h2>
            <ul className="space-y-1 text-[15px]">
              {[...navLinks, { to: '/book', label: 'Book an appointment' }, { to: '/manage', label: 'Manage a booking' }].map((l) => (
                <li key={l.to}><Link to={l.to} className="inline-flex min-h-[40px] items-center hover:text-white transition-colors duration-200">{l.label}</Link></li>
              ))}
            </ul>
          </nav>
          <div className="md:col-span-3">
            <h2 className="text-white text-[13px] tracking-[0.18em] uppercase font-semibold mb-4">Services</h2>
            <ul className="space-y-1 text-[15px]">
              {services.map((x) => (
                <li key={x.slug}><Link to={`/services/${x.slug}`} className="inline-flex min-h-[40px] items-center hover:text-white transition-colors duration-200">{x.name}</Link></li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-3">
            <h2 className="text-white text-[13px] tracking-[0.18em] uppercase font-semibold mb-4">Visit</h2>
            {content.contact.addressLines.map((l) => <p key={l} className="text-[15px]">{l}</p>)}
            <a href={phoneHref(content)} className="inline-flex min-h-[44px] items-center text-white text-[15px] hover:underline underline-offset-4">{content.contact.phoneDisplay}</a>
            {content.contact.email && (
              <a href={`mailto:${content.contact.email}`} className="block text-[15px] hover:text-white">{content.contact.email}</a>
            )}
          </div>
        </div>
        <div className="mt-16 pt-6 border-t border-white/15 flex flex-col sm:flex-row gap-2 sm:gap-6 sm:items-center justify-between text-[13px] text-white/65">
          <p>© {new Date().getFullYear()} {content.practice.legalName || content.practice.name}</p>
          <div className="flex flex-wrap gap-x-6">
            <Link to="/privacy" className="inline-flex min-h-[44px] items-center hover:text-white">Privacy notice</Link>
            <Link to="/admin" className="inline-flex min-h-[44px] items-center hover:text-white">Staff sign-in</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

function MobileBookBar() {
  return (
    <div className="lg:hidden fixed inset-x-0 bottom-0 z-20 bg-white/97 border-t border-line px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
      <Link to="/book" className="btn btn-primary w-full" data-testid="button-mobile-book">
        <CalendarDays className="size-[18px]" aria-hidden /> Book an appointment
      </Link>
    </div>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  const inBooking = pathname.startsWith('/book') || pathname.startsWith('/manage');
  const onHome = pathname === '/';
  const showBar = !inBooking && !onHome; // home hero already shows a full-width booking button

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:bg-white focus:px-4 focus:py-3 focus:rounded-lg focus:text-petrol">Skip to content</a>
      <Announcement />
      <Header />
      <main id="main" className={`flex-1 ${showBar ? 'pb-[76px] lg:pb-0' : ''}`}>
        <Outlet />
      </main>
      <Footer />
      {showBar && <MobileBookBar />}
    </div>
  );
}
