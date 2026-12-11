import { eq } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { FRAME_KEYS, type FrameKey } from '../rules';
import { auditEvents, notifications, profiles, userFrames } from '../schema';
import { loadRootEnv } from './env';

/*
 * Grant an avatar frame by hand:  pnpm --filter @workspace/db frame:grant <handle> <frame>
 * For frames the team gives (gem, crown); earned frames unlock on their own. The founder's
 * frame is reserved for the accounts in FOUNDER_EMAILS, and the VIP frame for those in
 * VIP_EMAILS; neither can be granted here.
 * Add --wear to put it on for the reader as well.
 */
loadRootEnv();
const args = process.argv.slice(2);
const wear = args.includes('--wear');
const [handle, frameKey] = args.filter((arg) => arg !== '--wear');
if (!handle || !frameKey || !FRAME_KEYS.includes(frameKey as FrameKey)) {
  console.error(
    `Usage: pnpm --filter @workspace/db frame:grant <handle> <${FRAME_KEYS.join('|')}> [--wear]`,
  );
  process.exit(1);
}

if (frameKey === 'founder') {
  console.error('مؤسس ديوان is reserved: it goes to the accounts listed in FOUNDER_EMAILS.');
  process.exit(1);
}
if (frameKey === 'vip') {
  console.error('عضو VIP is reserved: it goes to the accounts listed in VIP_EMAILS.');
  process.exit(1);
}

const db = createDatabase(requireDatabaseUrl(), { max: 1, applicationName: 'grant-frame' });
try {
  const [profile] = await db.db
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(eq(profiles.handle, handle.replace(/^@/u, '').toLowerCase()))
    .limit(1);
  if (!profile) {
    console.error(`No profile with the handle ${handle}.`);
    process.exitCode = 1;
  } else {
    await db.db.transaction(async (tx) => {
      const added = await tx
        .insert(userFrames)
        .values({ userId: profile.userId, frameKey })
        .onConflictDoNothing()
        .returning({ key: userFrames.frameKey });
      if (added.length > 0) {
        await tx.insert(notifications).values({
          recipientId: profile.userId,
          kind: 'frame',
          data: { frameKey },
        });
        await tx.insert(auditEvents).values({
          action: 'user.frame_granted',
          targetType: 'user',
          targetId: profile.userId,
          metadata: { frameKey, via: 'cli' },
        });
      }
      if (wear) {
        await tx.update(profiles).set({ frameKey }).where(eq(profiles.userId, profile.userId));
      }
      console.log(
        added.length > 0
          ? `@${handle} now has ${frameKey}.`
          : `@${handle} already had ${frameKey}.`,
      );
    });
  }
} finally {
  await db.close();
}
