import { z } from 'zod';
import { dateStr } from './api';

/* ---------------------------------------------------------------- intake */

export const MEDICAL_CONDITIONS = [
  { id: 'heart', label: 'Heart condition or pacemaker' },
  { id: 'blood_pressure', label: 'High or low blood pressure' },
  { id: 'diabetes', label: 'Diabetes' },
  { id: 'asthma', label: 'Asthma or breathing problems' },
  { id: 'bleeding', label: 'Bleeding disorder or take blood thinners' },
  { id: 'joint_replacement', label: 'Joint replacement' },
  { id: 'epilepsy', label: 'Epilepsy or seizures' },
  { id: 'hepatitis_hiv', label: 'Hepatitis or HIV' },
  { id: 'pregnant', label: 'Pregnant or breastfeeding' },
  { id: 'cancer', label: 'Cancer treatment (current or past)' },
] as const;
export const ALERT_CONDITIONS = ['heart', 'bleeding', 'joint_replacement', 'epilepsy', 'pregnant'];

const opt = (max: number) => z.string().trim().max(max).optional().default('');

export const intakeSchema = z.object({
  dateOfBirth: dateStr,
  address: opt(200),
  emergencyName: z.string().trim().min(2, 'Please give an emergency contact.').max(120),
  emergencyPhone: z.string().trim().min(7, 'Please give a phone number for your emergency contact.').max(30),
  doctorName: opt(120),
  conditions: z.array(z.enum(MEDICAL_CONDITIONS.map((c) => c.id) as [string, ...string[]])).max(20).default([]),
  otherConditions: opt(500),
  medications: opt(500),
  allergies: opt(500),
  smoker: z.enum(['no', 'yes', 'former']).default('no'),
  lastDentalVisit: z.enum(['under_1_year', '1_to_3_years', 'over_3_years', 'never', 'unsure']).default('unsure'),
  concerns: opt(1000),
  anxiety: z.number().int().min(0).max(4).default(0),
  consentTreatment: z.literal(true, { error: 'Please confirm the information is accurate.' }),
  signature: z.string().trim().min(2, 'Please type your full name to sign.').max(120),
});
export type IntakeAnswers = z.infer<typeof intakeSchema>;
export type IntakeInput = z.input<typeof intakeSchema>;

export const ANXIETY_LABELS = ['Relaxed', 'A little nervous', 'Nervous', 'Very nervous', 'Extremely anxious'];
export const LAST_VISIT_LABELS: Record<IntakeAnswers['lastDentalVisit'], string> = {
  under_1_year: 'Within the last year',
  '1_to_3_years': '1–3 years ago',
  over_3_years: 'More than 3 years ago',
  never: 'Never',
  unsure: 'Not sure',
};

export interface IntakeRecord {
  appointmentId: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedByName: string | null;
  hasAlerts: boolean;
  answers: IntakeAnswers;
}

/* -------------------------------------------------------------- waitlist */

export const TIME_OF_DAY = ['any', 'morning', 'afternoon'] as const;
const waitBase = {
  typeId: z.string().min(1).max(40),
  earliestDate: dateStr,
  latestDate: dateStr,
  days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  timeOfDay: z.enum(TIME_OF_DAY).default('any'),
  notes: z.string().trim().max(300).optional(),
};
const windowCheck = (v: { earliestDate: string; latestDate: string }) => v.latestDate >= v.earliestDate;

export const joinWaitlistSchema = z
  .object({
    ...waitBase,
    fullName: z.string().trim().min(2, 'Please enter a full name.').max(120),
    phone: z.string().trim().max(30).refine((v) => { const n = v.replace(/\D/g, '').length; return n >= 7 && n <= 15; }, 'Please enter a telephone number with 7 to 15 digits.'),
    consent: z.literal(true, { error: 'Please agree so we can contact you.' }),
    website: z.string().max(0).optional(),
  })
  .refine(windowCheck, { message: 'The latest date must be on or after the earliest date.', path: ['latestDate'] });

export const adminWaitlistSchema = z
  .object({ ...waitBase, patientId: z.string().uuid() })
  .refine(windowCheck, { message: 'The latest date must be on or after the earliest date.', path: ['latestDate'] });

export const WAITLIST_STATUSES = ['waiting', 'booked', 'removed', 'expired'] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

export interface WaitlistEntry {
  id: string;
  patient: { id: string; fullName: string; phone: string };
  typeId: string;
  typeLabel: string;
  earliestDate: string;
  latestDate: string;
  days: number[];
  timeOfDay: (typeof TIME_OF_DAY)[number];
  notes: string | null;
  status: WaitlistStatus;
  source: 'online' | 'staff';
  createdAt: string;
  lastContactedAt: string | null;
  /** First free slots that fit this entry's preferences (computed live). */
  matches: { date: string; time: string }[];
}

/* -------------------------------------------------------------- feedback */

export const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  recommend: z.number().int().min(0).max(10).optional(),
  comment: z.string().trim().max(1500).optional(),
  wantsContact: z.boolean().default(false),
});

export interface PublicFeedbackRequest {
  practiceName: string;
  firstName: string;
  typeLabel: string;
  date: string;
  submitted: boolean;
}

export interface FeedbackItem {
  id: string;
  appointmentId: string;
  patient: { id: string; fullName: string; phone: string };
  typeLabel: string;
  date: string;
  rating: number | null;
  recommend: number | null;
  comment: string | null;
  wantsContact: boolean;
  respondedAt: string | null;
  resolvedAt: string | null;
  link: string;
}

/* --------------------------------------------------------------- recalls */

export const RECALL_OUTCOMES = ['left_message', 'no_answer', 'will_call_back', 'declined', 'booked', 'snoozed'] as const;
export const RECALL_OUTCOME_LABELS: Record<(typeof RECALL_OUTCOMES)[number], string> = {
  left_message: 'Left a message',
  no_answer: 'No answer',
  will_call_back: 'Will call back',
  declined: 'Declined',
  booked: 'Booked',
  snoozed: 'Snoozed',
};
export const recallContactSchema = z.object({
  dueDate: dateStr,
  outcome: z.enum(RECALL_OUTCOMES),
  note: z.string().trim().max(300).optional(),
  snoozeUntil: dateStr.optional(),
});

export interface RecallItem {
  patient: { id: string; fullName: string; phone: string; email: string | null };
  lastVisit: string;
  lastTypeLabel: string;
  dueDate: string;
  overdueDays: number;
  lastContact: { at: string; outcome: string; note: string | null } | null;
  contactAttempts: number;
  message: string;
}

/* ------------------------------------------------------------- messages */

export interface OutboxMessage {
  id: string;
  kind: string;
  status: string;
  channel: string;
  dueAt: string;
  body: string;
  patient: { id: string; fullName: string; phone: string } | null;
  appointmentRef: string | null;
  handledAt: string | null;
  handledByName: string | null;
}

/* ------------------------------------------------------------- reporting */

export interface AdvancedReport {
  from: string;
  to: string;
  utilisation: { openMinutes: number; bookedMinutes: number; rate: number };
  monthly: { month: string; booked: number; attended: number; cancelled: number; noShow: number; newPatients: number }[];
  heatmap: { weekday: number; hour: number; count: number }[];
  noShowByWeekday: { weekday: number; total: number; noShows: number }[];
  leadTimeDays: { bucket: string; count: number }[];
  cancellationNotice: { bucket: string; count: number }[];
  onlineShare: number;
  intake: { eligible: number; submitted: number };
  attendanceConfirmed: { eligible: number; confirmed: number; byPatient: number };
  waitlist: { joined: number; booked: number; waitingNow: number };
  feedback: { requests: number; responses: number; averageRating: number | null; nps: number | null; lowRatings: number };
  recalls: { due: number; contacted: number; booked: number };
}
