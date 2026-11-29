import { z } from 'zod';
import { DATE_RE, TIME_RE } from './time';

export const dateStr = z.string().regex(DATE_RE, 'Expected YYYY-MM-DD');
export const timeStr = z.string().regex(TIME_RE, 'Expected HH:MM');
const name = z.string().trim().min(2, 'Please enter a full name.').max(120);
const phone = z
  .string()
  .trim()
  .max(30)
  .refine((v) => {
    const n = v.replace(/\D/g, '').length;
    return n >= 7 && n <= 15;
  }, 'Please enter a telephone number with 7 to 15 digits.');
const email = z.string().trim().max(120).email('Please enter a valid email address.');

export const APPOINTMENT_STATUSES = ['booked', 'confirmed', 'arrived', 'completed', 'cancelled', 'no_show'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const ACTIVE_STATUSES: AppointmentStatus[] = ['booked', 'confirmed', 'arrived', 'completed'];

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  booked: 'Booked',
  confirmed: 'Confirmed',
  arrived: 'Arrived',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};

/* ---------------------------------------------------------------- public */

export const createBookingSchema = z.object({
  typeId: z.string().min(1).max(40),
  date: dateStr,
  time: timeStr,
  fullName: name,
  phone,
  email: email.optional().or(z.literal('').transform(() => undefined)),
  notes: z.string().trim().max(500).optional(),
  consent: z.literal(true, { error: 'Please agree so we can contact you about your appointment.' }),
  /** Honeypot — must be empty. */
  website: z.string().max(0).optional(),
});
export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const rescheduleSchema = z.object({ date: dateStr, time: timeStr });
export const cancelSchema = z.object({ reason: z.string().trim().max(300).optional() });
export const lookupSchema = z.object({
  reference: z.string().trim().toUpperCase().regex(/^CD-[A-Z0-9]{6}$/, 'Enter the reference in the form CD-XXXXXX.'),
  phone,
});

export interface PublicAppointmentType {
  id: string;
  label: string;
  hint: string;
  durationMinutes: number;
  bookableOnline: boolean;
}

export interface WeeklyHours {
  weekday: number;
  open: string | null;
  close: string | null;
}

export interface PublicBookingRules {
  daysAhead: number;
  minNoticeMinutes: number;
  changeCutoffHours: number;
}

export interface PublicClosure {
  date: string;
  allDay: boolean;
  start: string | null;
  end: string | null;
  label: string;
}

export interface AvailabilityDay {
  date: string;
  slots: string[];
}

export interface BookingResult {
  reference: string;
  manageToken: string;
  date: string;
  time: string;
  typeLabel: string;
  durationMinutes: number;
}

export interface ManagedAppointment {
  reference: string;
  typeId: string;
  typeLabel: string;
  date: string;
  time: string;
  durationMinutes: number;
  status: AppointmentStatus;
  firstName: string;
  canChange: boolean;
  changeBlockedReason: string | null;
  /** Release 2 */
  attendanceConfirmed: boolean;
  canConfirmAttendance: boolean;
  intake: { available: boolean; submittedAt: string | null };
  feedbackToken: string | null;
}

/* ----------------------------------------------------------------- admin */

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(1).max(200),
});

export const passwordSchema = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(200)
  .refine((p) => /[a-zA-Z]/.test(p) && /[0-9]/.test(p), 'Include letters and numbers.');

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

export const STAFF_ROLES = ['owner', 'staff'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(120),
  role: z.enum(STAFF_ROLES),
});
export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(STAFF_ROLES).optional(),
  active: z.boolean().optional(),
});

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export const adminCreateAppointmentSchema = z.object({
  typeId: z.string().min(1).max(40),
  date: dateStr,
  time: timeStr,
  patientId: z.string().uuid().optional(),
  fullName: name.optional(),
  phone: phone.optional(),
  email: email.optional().or(z.literal('').transform(() => undefined)),
  staffNotes: z.string().trim().max(2000).optional(),
  /** Allow booking even if outside hours or capacity is reached. */
  override: z.boolean().optional(),
}).refine((v) => v.patientId || (v.fullName && v.phone), {
  message: 'Choose an existing patient or enter a name and phone number.',
});

export const adminUpdateAppointmentSchema = z.object({
  typeId: z.string().min(1).max(40).optional(),
  date: dateStr.optional(),
  time: timeStr.optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  staffNotes: z.string().trim().max(2000).optional(),
  cancelReason: z.string().trim().max(300).optional(),
  override: z.boolean().optional(),
});

export interface AdminAppointment {
  id: string;
  reference: string;
  typeId: string;
  typeLabel: string;
  date: string;
  time: string;
  endTime: string;
  durationMinutes: number;
  status: AppointmentStatus;
  source: 'online' | 'staff';
  patient: { id: string; fullName: string; phone: string; email: string | null };
  patientNotes: string | null;
  staffNotes: string | null;
  cancelReason: string | null;
  cancelledBy: 'patient' | 'staff' | null;
  confirmedBy: string | null;
  intakeSubmitted: boolean;
  intakeAlerts: boolean;
  createdAt: string;
}

export const weeklyHoursSchema = z
  .array(
    z.object({
      weekday: z.number().int().min(0).max(6),
      open: timeStr.nullable(),
      close: timeStr.nullable(),
    }),
  )
  .length(7)
  .refine((rows) => rows.every((r) => (r.open === null) === (r.close === null) && (!r.open || r.open < r.close!)), {
    message: 'Each open day needs an opening time before its closing time.',
  });

export const closureSchema = z
  .object({
    date: dateStr,
    endDate: dateStr.optional(),
    start: timeStr.nullable().optional(),
    end: timeStr.nullable().optional(),
    reason: z.string().trim().min(1).max(120),
    publicLabel: z.string().trim().max(120).optional(),
  })
  .refine((c) => (c.start == null) === (c.end == null) && (!c.start || c.start < c.end!), {
    message: 'For a partial closure give a start time before the end time.',
  })
  .refine((c) => !c.endDate || c.endDate >= c.date, { message: 'End date must be on or after the start date.' });

export const bookingSettingsSchema = z.object({
  slotMinutes: z.number().int().refine((n) => [10, 15, 20, 30, 60].includes(n)),
  daysAhead: z.number().int().min(1).max(365),
  minNoticeMinutes: z.number().int().min(0).max(7 * 24 * 60),
  chairs: z.number().int().min(1).max(20),
  changeCutoffHours: z.number().int().min(0).max(168),
  onlineBookingEnabled: z.boolean(),
});
export type BookingSettings = z.infer<typeof bookingSettingsSchema>;

export const appointmentTypeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/).min(2).max(40),
  label: z.string().trim().min(2).max(80),
  hint: z.string().trim().max(120),
  durationMinutes: z.number().int().min(5).max(480),
  recallMonths: z.number().int().min(1).max(60).nullable().default(null),
  bookableOnline: z.boolean(),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
});
export type AppointmentTypeInput = z.infer<typeof appointmentTypeSchema>;

export interface AdminClosure {
  id: number;
  date: string;
  start: string | null;
  end: string | null;
  reason: string;
  publicLabel: string | null;
}

export interface SummaryReport {
  from: string;
  to: string;
  total: number;
  byStatus: Record<AppointmentStatus, number>;
  byType: { typeId: string; label: string; count: number }[];
  bySource: { online: number; staff: number };
  noShowRate: number;
  cancellationRate: number;
  newPatients: number;
  upcoming7Days: number;
}

export interface AuditEntry {
  id: number;
  at: string;
  actorType: string;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
}

export interface PatientSummary {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  createdAt: string;
  lastVisit: string | null;
  nextAppointment: string | null;
  appointmentCount: number;
}

export const updatePatientSchema = z.object({
  fullName: name.optional(),
  phone: phone.optional(),
  email: email.nullable().optional(),
});
