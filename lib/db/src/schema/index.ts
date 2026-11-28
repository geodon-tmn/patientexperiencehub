import {
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { withTimezone: true });
const created = () => ts('created_at').notNull().defaultNow();
const updated = () => ts('updated_at').notNull().defaultNow();

/* ------------------------------------------------------------------ staff */

export const staffRole = pgEnum('staff_role', ['owner', 'staff']);

export const staffUsers = pgTable('staff_users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: staffRole('role').notNull().default('staff'),
  active: boolean('active').notNull().default(true),
  mustChangePassword: boolean('must_change_password').notNull().default(true),
  failedLogins: integer('failed_logins').notNull().default(0),
  lockedUntil: ts('locked_until'),
  lastLoginAt: ts('last_login_at'),
  createdAt: created(),
  updatedAt: updated(),
});

/** Server-side sessions. `id` is the SHA-256 of the cookie token. */
export const staffSessions = pgTable(
  'staff_sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => staffUsers.id, { onDelete: 'cascade' }),
    expiresAt: ts('expires_at').notNull(),
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: created(),
  },
  (t) => [index('staff_sessions_user_idx').on(t.userId)],
);

/* ---------------------------------------------------------- configuration */

export const appointmentTypes = pgTable('appointment_types', {
  id: text('id').primaryKey(),
  label: text('label').notNull(),
  hint: text('hint').notNull().default(''),
  durationMinutes: integer('duration_minutes').notNull(),
  bookableOnline: boolean('bookable_online').notNull().default(true),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: updated(),
});

/** weekday: 0 = Sunday … 6 = Saturday. Null times = closed. */
export const openingHours = pgTable('opening_hours', {
  weekday: integer('weekday').primaryKey(),
  openTime: text('open_time'),
  closeTime: text('close_time'),
  updatedAt: updated(),
});

/** Full-day (null times) or partial-day closures. */
export const closures = pgTable(
  'closures',
  {
    id: serial('id').primaryKey(),
    date: date('date', { mode: 'string' }).notNull(),
    startTime: text('start_time'),
    endTime: text('end_time'),
    reason: text('reason').notNull(),
    publicLabel: text('public_label'),
    createdBy: uuid('created_by').references(() => staffUsers.id, { onDelete: 'set null' }),
    createdAt: created(),
  },
  (t) => [index('closures_date_idx').on(t.date)],
);

/** Key/value settings: 'booking' (BookingSettings) and 'content' (SiteContent). */
export const siteSettings = pgTable('site_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: uuid('updated_by').references(() => staffUsers.id, { onDelete: 'set null' }),
  updatedAt: updated(),
});

/* ------------------------------------------------------ patients & visits */

export const patients = pgTable(
  'patients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    phoneNormalized: text('phone_normalized').notNull(),
    email: text('email'),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index('patients_phone_idx').on(t.phoneNormalized)],
);

export const appointmentStatus = pgEnum('appointment_status', [
  'booked',
  'confirmed',
  'arrived',
  'completed',
  'cancelled',
  'no_show',
]);
export const appointmentSource = pgEnum('appointment_source', ['online', 'staff']);
export const cancelledBy = pgEnum('cancelled_by', ['patient', 'staff']);

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reference: text('reference').notNull().unique(),
    manageTokenHash: text('manage_token_hash').notNull(),
    patientId: uuid('patient_id').notNull().references(() => patients.id, { onDelete: 'restrict' }),
    typeId: text('type_id').notNull().references(() => appointmentTypes.id),
    startsAt: ts('starts_at').notNull(),
    endsAt: ts('ends_at').notNull(),
    status: appointmentStatus('status').notNull().default('booked'),
    source: appointmentSource('source').notNull(),
    patientNotes: text('patient_notes'),
    staffNotes: text('staff_notes'),
    cancelledAt: ts('cancelled_at'),
    cancelledBy: cancelledBy('cancelled_by'),
    cancelReason: text('cancel_reason'),
    rescheduleCount: integer('reschedule_count').notNull().default(0),
    createdBy: uuid('created_by').references(() => staffUsers.id, { onDelete: 'set null' }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index('appointments_starts_idx').on(t.startsAt),
    index('appointments_patient_idx').on(t.patientId),
    uniqueIndex('appointments_token_idx').on(t.manageTokenHash),
  ],
);

/* ------------------------------------------------------ messages & audit */

/**
 * Every patient notification the system would send. With no messaging
 * provider configured, rows are recorded with status 'disabled' so the
 * history exists and delivery can be switched on later without code changes.
 */
export const notificationOutbox = pgTable(
  'notification_outbox',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    appointmentId: uuid('appointment_id').references(() => appointments.id, { onDelete: 'cascade' }),
    patientId: uuid('patient_id').references(() => patients.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    channel: text('channel').notNull(),
    status: text('status').notNull(),
    dueAt: ts('due_at').notNull().defaultNow(),
    body: text('body').notNull(),
    dedupeKey: text('dedupe_key').unique(),
    sentAt: ts('sent_at'),
    error: text('error'),
    createdAt: created(),
  },
  (t) => [index('outbox_status_due_idx').on(t.status, t.dueAt)],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorType: text('actor_type').notNull(),
    actorId: uuid('actor_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    details: jsonb('details'),
    ip: text('ip'),
    createdAt: created(),
  },
  (t) => [index('audit_created_idx').on(t.createdAt)],
);
