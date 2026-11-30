import { db, notificationOutbox } from '@workspace/db';
import { formatLongDate, formatTime12 } from '@workspace/contracts';
import { logger } from './logger';

/**
 * Notification layer. No delivery channel is configured in Release 1, so
 * every message is recorded with status 'disabled'. To enable delivery
 * later, implement a provider (e.g. WhatsApp Business via Twilio) and set
 * NOTIFY_PROVIDER — the calling code does not change.
 */
export type NotificationKind =
  | 'booking_confirmation'
  | 'booking_rescheduled'
  | 'booking_cancelled'
  | 'reminder'
  | 'attendance_request'
  | 'feedback_request'
  | 'recall_reminder'
  | 'waitlist_offer';

export interface Provider {
  channel: string;
  send(to: string, body: string): Promise<void>;
}

const providers: Record<string, Provider | undefined> = {};

export function activeProvider(): Provider | null {
  const name = process.env['NOTIFY_PROVIDER'];
  if (!name || name === 'none') return null;
  const p = providers[name];
  if (!p) logger.warn({ name }, 'NOTIFY_PROVIDER is set but no provider is registered; messages stay disabled');
  return p ?? null;
}

interface Ctx {
  practiceName: string;
  firstName: string;
  typeLabel: string;
  date: string;
  time: string;
  reference: string;
  manageUrl: string | null;
}

export function renderMessage(kind: NotificationKind, c: Ctx) {
  const when = `${formatLongDate(c.date)} at ${formatTime12(c.time)}`;
  const link = c.manageUrl ? `\nManage your booking: ${c.manageUrl}` : '';
  switch (kind) {
    case 'booking_confirmation':
      return `Hi ${c.firstName}, your ${c.typeLabel} appointment at ${c.practiceName} is booked for ${when}. Reference ${c.reference}.${link}`;
    case 'booking_rescheduled':
      return `Hi ${c.firstName}, your ${c.practiceName} appointment has moved to ${when}. Reference ${c.reference}.${link}`;
    case 'booking_cancelled':
      return `Hi ${c.firstName}, your ${c.practiceName} appointment on ${when} has been cancelled. Call us any time to rebook.`;
    case 'reminder':
    case 'attendance_request':
      return `Hi ${c.firstName}, a reminder of your ${c.typeLabel} appointment at ${c.practiceName} on ${when}. Please confirm you can make it, or let us know if you need to change it.${link}`;
    default:
      return '';
  }
}

export async function enqueue(params: {
  kind: NotificationKind;
  appointmentId: string | null;
  patientId: string;
  to: string;
  body: string;
  dueAt?: Date;
  dedupeKey?: string;
}) {
  const provider = activeProvider();
  const [row] = await db
    .insert(notificationOutbox)
    .values({
      appointmentId: params.appointmentId,
      patientId: params.patientId,
      kind: params.kind,
      channel: provider?.channel ?? 'none',
      status: provider ? 'pending' : 'disabled',
      dueAt: params.dueAt ?? new Date(),
      body: params.body,
      dedupeKey: params.dedupeKey ?? null,
    })
    .onConflictDoNothing()
    .returning();
  return row ?? null;
}
