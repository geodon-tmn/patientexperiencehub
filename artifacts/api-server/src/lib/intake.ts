import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { ALERT_CONDITIONS, type IntakeAnswers } from '@workspace/contracts';

/**
 * AES-256-GCM encryption for intake answers. INTAKE_ENCRYPTION_KEY may be a
 * base64-encoded 32-byte key (recommended: `openssl rand -base64 32`) or any
 * long passphrase, which is stretched with SHA-256. Losing the key means
 * stored intake forms can no longer be read — back it up securely.
 */
function key(): Buffer | null {
  const raw = process.env['INTAKE_ENCRYPTION_KEY'];
  if (!raw || raw.length < 16) return null;
  const b = Buffer.from(raw, 'base64');
  return b.length === 32 ? b : createHash('sha256').update(raw).digest();
}

export const intakeAvailable = () => key() !== null;

export function encryptIntake(answers: IntakeAnswers) {
  const k = key();
  if (!k) throw new Error('INTAKE_ENCRYPTION_KEY is not configured');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', k, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(answers), 'utf8'), c.final()]);
  return { ciphertext: ct.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64') };
}

export function decryptIntake(row: { ciphertext: string; iv: string; tag: string }): IntakeAnswers {
  const k = key();
  if (!k) throw new Error('INTAKE_ENCRYPTION_KEY is not configured');
  const d = createDecipheriv('aes-256-gcm', k, Buffer.from(row.iv, 'base64'));
  d.setAuthTag(Buffer.from(row.tag, 'base64'));
  const pt = Buffer.concat([d.update(Buffer.from(row.ciphertext, 'base64')), d.final()]);
  return JSON.parse(pt.toString('utf8'));
}

/** Flag answers staff should notice before treatment (not a clinical assessment). */
export const intakeHasAlerts = (a: IntakeAnswers) =>
  a.conditions.some((c) => ALERT_CONDITIONS.includes(c)) || a.allergies.trim().length > 0 || a.otherConditions.trim().length > 0;
