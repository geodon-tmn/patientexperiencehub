import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  Clock,
  FileText,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MessageSquareText,
  RotateCcw,
  Smile,
  Menu,
  ScrollText,
  Shield,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { ApiError, get, post } from '@/lib/api';
import { Wordmark } from '@/components/primitives';
import { LoginPage, ChangePasswordPage } from './pages/auth';
import Dashboard from './pages/dashboard';
import CalendarPage from './pages/calendar';
import AppointmentsPage from './pages/appointments';
import PatientsPage, { PatientDetailPage } from './pages/patients';
import AvailabilityPage from './pages/availability';
import ContentPage from './pages/content';
import ReportsPage from './pages/reports';
import StaffPage from './pages/staff';
import AuditPage from './pages/audit';
import WaitlistPage from './pages/waitlist';
import RecallsPage from './pages/recalls';
import FeedbackPage from './pages/feedback';
import MessagesPage from './pages/messages';

export interface Me {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'staff';
  mustChangePassword: boolean;
}

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => get<{ user: Me | null }>('/auth/me'), staleTime: 60_000 });
}

type NavItem = { to: string; label: string; icon: typeof CalendarDays; end?: boolean };
const nav: NavItem[] = [
  { to: '/admin', label: 'Today', icon: LayoutDashboard, end: true },
  { to: '/admin/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/admin/appointments', label: 'Appointments', icon: ClipboardList },
  { to: '/admin/patients', label: 'Patients', icon: Users },
  { to: '/admin/messages', label: 'Patient messages', icon: MessageSquareText },
  { to: '/admin/waitlist', label: 'Waiting list', icon: ListChecks },
  { to: '/admin/recalls', label: 'Recalls', icon: RotateCcw },
  { to: '/admin/feedback', label: 'Feedback', icon: Smile },
  { to: '/admin/availability', label: 'Availability', icon: Clock },
  { to: '/admin/content', label: 'Website content', icon: FileText },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
];
const ownerNav: NavItem[] = [
  { to: '/admin/staff', label: 'Staff accounts', icon: UserCog },
  { to: '/admin/audit', label: 'Activity log', icon: ScrollText },
];

function Shell({ me, children }: { me: Me; children: React.ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const logout = async () => {
    await post('/auth/logout').catch(() => undefined);
    qc.clear();
    navigate('/admin/login', { replace: true });
  };
  const items = me.role === 'owner' ? [...nav, ...ownerNav] : nav;

  const sidebar = (
    <nav aria-label="Staff" className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-line"><Wordmark compact /><p className="mt-1 text-[12px] text-muted">Staff area</p></div>
      <ul className="flex-1 overflow-y-auto p-3 space-y-0.5">
        {items.map((i) => (
          <li key={i.to}>
            <NavLink to={i.to} end={i.end}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 min-h-[40px] text-[14px] ${isActive ? 'bg-ice text-petrol font-semibold' : 'text-slate hover:bg-paper'}`}>
              <i.icon className="size-4" aria-hidden />{i.label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="p-3 border-t border-line">
        <p className="px-3 text-[13px] font-semibold text-deep truncate">{me.name}</p>
        <p className="px-3 text-[12px] text-muted truncate flex items-center gap-1">{me.role === 'owner' && <Shield className="size-3" aria-hidden />}{me.email}</p>
        <NavLink to="/admin/account" className="mt-2 flex items-center gap-3 rounded-lg px-3 min-h-[36px] text-[13px] text-slate hover:bg-paper">Change password</NavLink>
        <button type="button" onClick={logout} className="w-full flex items-center gap-3 rounded-lg px-3 min-h-[36px] text-[13px] text-slate hover:bg-paper"><LogOut className="size-4" aria-hidden />Sign out</button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-[100dvh] bg-paper lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden lg:block sticky top-0 h-[100dvh] bg-white border-r border-line">{sidebar}</aside>
      <div className="lg:hidden flex items-center justify-between px-4 h-14 bg-white border-b border-line sticky top-0 z-30">
        <Wordmark compact />
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="size-10 inline-flex items-center justify-center rounded-lg hover:bg-ice"><Menu className="size-5" /></button>
      </div>
      {open && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-slate/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[260px] bg-white">
            <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="absolute top-3 right-3 size-9 inline-flex items-center justify-center rounded-lg hover:bg-ice"><X className="size-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <main className="p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full">{children}</main>
    </div>
  );
}

export default function AdminApp() {
  const me = useMe();
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = 'Staff area | ComfiDental';
    const robots = document.querySelector('meta[name="robots"]');
    robots?.setAttribute('content', 'noindex, nofollow');
  }, []);

  if (me.isLoading) return <p className="p-8 text-muted">Loading…</p>;
  if (me.isError && !(me.error instanceof ApiError)) return <p className="p-8 text-error">Could not reach the server. Please refresh.</p>;
  const user = me.data?.user ?? null;

  if (pathname === '/admin/login') return user && !user.mustChangePassword ? <Navigate to="/admin" replace /> : <LoginPage />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: pathname }} />;
  if (user.mustChangePassword) return <ChangePasswordPage forced />;

  return (
    <Shell me={user}>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="appointments" element={<AppointmentsPage />} />
        <Route path="patients" element={<PatientsPage />} />
        <Route path="patients/:id" element={<PatientDetailPage />} />
        <Route path="availability" element={<AvailabilityPage me={user} />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="waitlist" element={<WaitlistPage />} />
        <Route path="recalls" element={<RecallsPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
        <Route path="content" element={<ContentPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="account" element={<ChangePasswordPage />} />
        {user.role === 'owner' && <Route path="staff" element={<StaffPage me={user} />} />}
        {user.role === 'owner' && <Route path="audit" element={<AuditPage />} />}
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </Shell>
  );
}
