import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Avatar } from '@/components/avatar';
import { AvatarFrame, FrameBadge } from '@/components/avatar-frame';
import { avatarUrlFor } from '@/lib/avatar';
import { getDb } from '@/lib/db';
import { formatDate, formatInteger } from '@/lib/format';
import { FRAMES, isFrameKey, type FrameDef } from '@/lib/frames';
import { frameProgress, getEarnedFrames, syncFrames } from '@/lib/frames-server';
import { getViewer } from '@/lib/viewer';
import { WearButton } from './wear-button';

export const metadata: Metadata = {
  title: 'الأوسمة',
  description: 'أوسمة ديوان: أطر تزيّن صورة القارئ، تُنال بالقراءة والسجال والمشاركة.',
};
export const dynamic = 'force-dynamic';

const AWARD_NOTE: Record<FrameDef['award'], string> = {
  earned: '',
  granted: 'يمنحه فريق ديوان',
  soon: 'قريبًا',
};

export default async function BadgesPage() {
  const viewer = await getViewer();
  const userId = viewer?.profile ? viewer.user.id : null;

  let progress: Awaited<ReturnType<typeof frameProgress>> = {};
  let earned = new Map<string, Date>();
  let worn: string | null = null;
  let feminine = false;
  let vipUntil: Date | null = null;
  if (userId) {
    const db = getDb();
    await syncFrames(db, userId).catch((error: unknown) => console.error('syncFrames', error));
    const [frames, current, [profile]] = await Promise.all([
      getEarnedFrames(userId),
      frameProgress(db, userId),
      db
        .select({
          frameKey: schema.profiles.frameKey,
          gender: schema.profiles.gender,
          vipUntil: schema.profiles.vipUntil,
        })
        .from(schema.profiles)
        .where(eq(schema.profiles.userId, userId))
        .limit(1),
    ]);
    earned = new Map(frames.map((frame) => [frame.key, frame.earnedAt]));
    progress = current;
    worn = isFrameKey(profile?.frameKey) && earned.has(profile.frameKey) ? profile.frameKey : null;
    feminine = profile?.gender === 'female';
    vipUntil = profile?.vipUntil ?? null;
  }
  const avatarUrl = viewer?.profile
    ? avatarUrlFor(viewer.user.id, viewer.profile.avatarUpdatedAt)
    : null;
  const displayName = viewer?.profile?.displayName ?? 'ديوان';

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold">الأوسمة</h1>
      <p className="mt-2 max-w-[60ch] text-ink-soft">
        أطر تزيّن صورتك في ملفك، تُنال بالقراءة والسجال والمشاركة في المجلس. يُرتدى منها واحد، ويرى
        زوّار ملفك كل أوسمتك.
      </p>
      {!userId ? (
        <p className="mt-4">
          <Link
            href="/sign-in?next=/badges"
            className="font-medium text-rubric underline decoration-rubric/40 underline-offset-4"
          >
            ادخل إلى حسابك
          </Link>{' '}
          لترى تقدّمك نحو كل وسام.
        </p>
      ) : null}

      <ul
        data-testid="frames"
        className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {FRAMES.map((frame) => {
          const has = earned.has(frame.key);
          const count = progress[frame.key] ?? 0;
          const target = frame.target ?? 0;
          const showProgress = userId && !has && frame.award === 'earned' && target > 0;
          return (
            <li
              key={frame.key}
              data-frame-card={frame.key}
              className={`flex flex-col items-center rounded-2xl border p-5 text-center ${
                worn === frame.key
                  ? 'border-gilt bg-gilt/10'
                  : has
                    ? 'border-gilt/40 bg-surface/60'
                    : 'border-line bg-surface/30'
              }`}
            >
              {has ? (
                <span className="[--avatar-size:4.5rem]">
                  <AvatarFrame frame={frame.key} avatarPx={72} reserve>
                    <Avatar
                      displayName={displayName}
                      avatarUrl={avatarUrl}
                      sizeClass="size-18 text-3xl"
                    />
                  </AvatarFrame>
                </span>
              ) : (
                <FrameBadge frame={frame.key} sizeClass="size-36" locked />
              )}
              <h2 className="mt-3 font-verse text-xl font-bold">{frame.titleAr}</h2>
              <p className="text-xs text-ink-soft" dir="ltr" lang="en">
                {frame.titleEn}
              </p>
              <p className="mt-2 text-sm leading-relaxed">{frame.ruleAr}</p>
              {showProgress ? (
                <div className="mt-3 w-full">
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={target}
                    aria-valuenow={Math.min(count, target)}
                    aria-label={`التقدّم نحو ${frame.titleAr}`}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-line/60"
                  >
                    <div
                      className="h-full rounded-full bg-gilt"
                      style={{ width: `${Math.min(100, (count / target) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-ink-soft tabular-nums">
                    {formatInteger(Math.min(count, target))} / {formatInteger(target)}
                  </p>
                </div>
              ) : null}
              {!has && AWARD_NOTE[frame.award] ? (
                <p className="mt-3 rounded-full border border-line px-3 py-0.5 text-xs text-ink-soft">
                  {AWARD_NOTE[frame.award]}
                </p>
              ) : null}
              {frame.key === 'vip' && has && vipUntil && vipUntil > new Date() ? (
                <p className="mt-3 rounded-full border border-line px-3 py-0.5 text-xs text-ink-soft">
                  عضويتك سارية حتى {formatDate(vipUntil)}
                </p>
              ) : null}
              {frame.key === 'ambassador' && !has ? (
                <Link
                  href="/invite"
                  className="mt-3 text-sm font-medium text-rubric underline underline-offset-4"
                >
                  ادعُ أصدقاءك
                </Link>
              ) : null}
              {has ? (
                <div className="mt-4">
                  <WearButton frameKey={frame.key} worn={worn === frame.key} feminine={feminine} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
