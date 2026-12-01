import { eq } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { auditEvents, users } from '../schema';
import { loadRootEnv } from './env';

/*
 * Grant or revoke a role:  pnpm db:role <email> <user|moderator|admin>
 * Roles are never settable from the app itself.
 */
loadRootEnv();
const [email, role] = process.argv.slice(2);
const ROLES = ['user', 'moderator', 'admin'] as const;
if (!email || !role || !ROLES.includes(role as (typeof ROLES)[number])) {
  console.error('Usage: pnpm db:role <email> <user|moderator|admin>');
  process.exit(1);
}

const handle = createDatabase(requireDatabaseUrl(), { max: 1, applicationName: 'set-role' });
try {
  const updated = await handle.db
    .update(users)
    .set({ role: role as (typeof ROLES)[number] })
    .where(eq(users.email, email.trim().toLowerCase()))
    .returning({ id: users.id });
  if (updated.length === 0) {
    console.error(`No account with the email ${email}. The person must sign in once first.`);
    process.exitCode = 1;
  } else {
    await handle.db.insert(auditEvents).values({
      action: 'user.role_changed',
      targetType: 'user',
      targetId: updated[0]!.id,
      metadata: { role, via: 'cli' },
    });
    console.log(`${email} is now ${role}.`);
  }
} finally {
  await handle.close();
}
