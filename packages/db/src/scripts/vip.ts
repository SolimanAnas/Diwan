import { and, eq } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { auditEvents, notifications, profiles, userFrames } from '../schema';
import { loadRootEnv } from './env';

/*
 * Give a reader VIP membership for a number of days, or end it:
 *
 *   pnpm --filter @workspace/db vip <handle> <days>     (extends from today, or from the
 *                                                         current end date if it is later)
 *   pnpm --filter @workspace/db vip <handle> off        (ends it now)
 *
 * The VIP frame follows the membership: it is given now and taken back when the date passes.
 * Accounts listed in VIP_EMAILS stay VIP regardless; the app gives their frame back on their
 * next visit.
 */
loadRootEnv();
const [handle, duration] = process.argv.slice(2);
const days = duration === 'off' ? 0 : Number(duration);
if (!handle || !duration || !Number.isInteger(days) || days < 0 || days > 3650) {
  console.error('Usage: pnpm --filter @workspace/db vip <handle> <days (1-3650) | off>');
  process.exit(1);
}

const db = createDatabase(requireDatabaseUrl(), { max: 1, applicationName: 'vip' });
try {
  const [profile] = await db.db
    .select({ userId: profiles.userId, vipUntil: profiles.vipUntil })
    .from(profiles)
    .where(eq(profiles.handle, handle.replace(/^@/u, '').toLowerCase()))
    .limit(1);
  if (!profile) {
    console.error(`No profile with the handle ${handle}.`);
    process.exitCode = 1;
  } else {
    await db.db.transaction(async (tx) => {
      const now = new Date();
      if (days === 0) {
        await tx
          .update(profiles)
          .set({ vipUntil: null })
          .where(eq(profiles.userId, profile.userId));
        await tx
          .delete(userFrames)
          .where(and(eq(userFrames.userId, profile.userId), eq(userFrames.frameKey, 'vip')));
        await tx
          .update(profiles)
          .set({ frameKey: null })
          .where(and(eq(profiles.userId, profile.userId), eq(profiles.frameKey, 'vip')));
        await tx.insert(auditEvents).values({
          action: 'user.vip_ended',
          targetType: 'user',
          targetId: profile.userId,
          metadata: { via: 'cli' },
        });
        console.log(`@${handle} is no longer a VIP.`);
        return;
      }
      const from = profile.vipUntil && profile.vipUntil > now ? profile.vipUntil : now;
      const until = new Date(from.getTime() + days * 86_400_000);
      await tx.update(profiles).set({ vipUntil: until }).where(eq(profiles.userId, profile.userId));
      const added = await tx
        .insert(userFrames)
        .values({ userId: profile.userId, frameKey: 'vip' })
        .onConflictDoNothing()
        .returning({ key: userFrames.frameKey });
      if (added.length > 0) {
        await tx.insert(notifications).values({
          recipientId: profile.userId,
          kind: 'frame',
          data: { frameKey: 'vip' },
        });
      }
      await tx.insert(auditEvents).values({
        action: 'user.vip_granted',
        targetType: 'user',
        targetId: profile.userId,
        metadata: { until: until.toISOString(), days, via: 'cli' },
      });
      console.log(`@${handle} is a VIP until ${until.toISOString().slice(0, 10)}.`);
    });
  }
} finally {
  await db.close();
}
