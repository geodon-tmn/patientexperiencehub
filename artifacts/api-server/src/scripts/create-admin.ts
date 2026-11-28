/**
 * Create or reset a staff owner account from the command line.
 *   pnpm --filter @workspace/api-server run create-admin -- owner@example.com "Dr Name"
 * Prints a temporary password that must be changed at first sign-in.
 */
import { eq, sql } from 'drizzle-orm';
import { db, pool, staffUsers } from '@workspace/db';
import { hashPassword, temporaryPassword } from '../lib/crypto';

async function main() {
  const [email, name = 'Practice Owner'] = process.argv.slice(2).filter((a) => a !== '--');
  if (!email || !email.includes('@')) {
    console.error('Usage: create-admin <email> [name]');
    process.exit(1);
  }
  const password = temporaryPassword();
  const hash = await hashPassword(password);
  const lower = email.toLowerCase();
  const [existing] = await db.select().from(staffUsers).where(eq(staffUsers.email, lower));
  if (existing) {
    await db
      .update(staffUsers)
      .set({ passwordHash: hash, role: 'owner', active: true, mustChangePassword: true, failedLogins: 0, lockedUntil: null, updatedAt: sql`now()` })
      .where(eq(staffUsers.id, existing.id));
    console.log(`Reset ${lower} to owner.`);
  } else {
    await db.insert(staffUsers).values({ email: lower, name, passwordHash: hash, role: 'owner', mustChangePassword: true });
    console.log(`Created owner ${lower}.`);
  }
  console.log(`Temporary password: ${password}`);
  console.log('You will be asked to change it when you first sign in.');
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
