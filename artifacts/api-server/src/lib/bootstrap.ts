import { count, lt } from 'drizzle-orm';
import { db, staffSessions, staffUsers } from '@workspace/db';
import { passwordSchema } from '@workspace/contracts';
import { hashPassword } from './crypto';
import { logger } from './logger';
import { seedDefaults } from './settings';

/**
 * Runs at startup. Seeds default settings and, if no staff account exists,
 * creates the first owner from ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD.
 * The owner must change that password at first sign-in.
 */
export async function bootstrap() {
  await seedDefaults();
  const [{ n }] = await db.select({ n: count() }).from(staffUsers);
  if (n === 0) {
    const email = process.env['ADMIN_BOOTSTRAP_EMAIL']?.trim().toLowerCase();
    const password = process.env['ADMIN_BOOTSTRAP_PASSWORD'];
    if (email && password) {
      const ok = passwordSchema.safeParse(password);
      if (!ok.success) {
        logger.error('ADMIN_BOOTSTRAP_PASSWORD must be at least 12 characters with letters and numbers');
      } else {
        await db.insert(staffUsers).values({
          email,
          name: process.env['ADMIN_BOOTSTRAP_NAME'] ?? 'Practice Owner',
          passwordHash: await hashPassword(password),
          role: 'owner',
          mustChangePassword: true,
        });
        logger.info({ email }, 'Created first owner account from bootstrap secrets — remove them now');
      }
    } else {
      logger.warn('No staff accounts exist. Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD or run create-admin.');
    }
  }
}

export function scheduleMaintenance() {
  const sweep = async () => {
    try {
      await db.delete(staffSessions).where(lt(staffSessions.expiresAt, new Date()));
    } catch (err) {
      logger.error({ err }, 'Session sweep failed');
    }
  };
  setInterval(sweep, 60 * 60_000).unref();
}
