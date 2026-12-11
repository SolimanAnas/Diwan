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
    <div className="mx-auto w-full max-w-4xl px-4 py-5 sm:px-6 sm:py-10">
      <h1 className="font-verse text-2xl font-bold sm:text-3xl">الأوسمة</h1>
      <p className="mt-1.5 max-w-[60ch] text-sm leading-relaxed text-ink-soft sm:text-base">
        أطر تزيّن صورتك في ملفك، تُنال بالقراءة والسجال والمشاركة في المجلس. يُرتدى منها واحد، ويرى
        زوّار ملفك كل أوسمتك.
      </p>
      {!userId ? (
        <p className="mt-3 text-sm sm:text-base">
          <Link
            href="/sign-in?next=/badges"
            className="font-medium text-rubric underline decoration-rubric/40 underline-offset-4"
          >
            ادخل إلى حسابك
          </Link>{' '}
          لترى تقدّمك نحو كل وسام.
        </p>
      ) : null}

      <ul data-testid="frames" className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
        {FRAMES.map((frame) => {
          const has = earned.has(frame.key);
          const count = progress[frame.key] ?? 0;
          const target = frame.target ?? 0;
          const showProgress = userId && !has && frame.award === 'earned' && target > 0;
          return (
            <li
              key={frame.key}
              data-frame-card={frame.key}
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                worn === frame.key
                  ? 'border-gilt bg-gilt/10'
                  : has
                    ? 'border-gilt/40 bg-surface/60'
                    : 'border-line bg-surface/30'
              }`}
            >
              <div className="flex w-22 shrink-0 items-center justify-center">
                {has ? (
                  <span className="[--avatar-size:3.25rem]">
                    <AvatarFrame frame={frame.key} avatarPx={52} reserve>
                      <Avatar
                        displayName={displayName}
                        avatarUrl={avatarUrl}
                        sizeClass="size-13 text-xl"
                      />
                    </AvatarFrame>
                  </span>
                ) : (
                  <FrameBadge frame={frame.key} sizeClass="size-20" />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1 text-start">
                <h2 className="font-verse text-lg leading-tight font-bold">
                  {frame.titleAr}
                  <span
                    className="ms-2 font-sans text-[11px] font-normal text-ink-soft"
                    dir="ltr"
                    lang="en"
                  >
                    {frame.titleEn}
                  </span>
                </h2>
                <p className="text-[13px] leading-snug text-ink-soft">{frame.ruleAr}</p>
                {showProgress ? (
                  <div className="flex w-full items-center gap-2">
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={target}
                      aria-valuenow={Math.min(count, target)}
                      aria-label={`التقدّم نحو ${frame.titleAr}`}
                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/60"
                    >
                      <div
                        className="h-full rounded-full bg-gilt"
                        style={{ width: `${Math.min(100, (count / target) * 100)}%` }}
                      />
                    </div>
                    <p className="text-xs text-ink-soft tabular-nums">
                      {formatInteger(Math.min(count, target))} / {formatInteger(target)}
                    </p>
                  </div>
                ) : null}
                {!has && AWARD_NOTE[frame.award] ? (
                  <p className="rounded-full border border-line px-2.5 py-px text-xs text-ink-soft">
                    {AWARD_NOTE[frame.award]}
                  </p>
                ) : null}
                {frame.key === 'vip' && has && vipUntil && vipUntil > new Date() ? (
                  <p className="rounded-full border border-line px-2.5 py-px text-xs text-ink-soft">
                    عضويتك سارية حتى {formatDate(vipUntil)}
                  </p>
                ) : null}
                {frame.key === 'ambassador' && !has ? (
                  <Link
                    href="/invite"
                    className="text-sm font-medium text-rubric underline underline-offset-4"
                  >
                    ادعُ أصدقاءك
                  </Link>
                ) : null}
                {has ? (
                  <div className="mt-0.5">
                    <WearButton
                      frameKey={frame.key}
                      worn={worn === frame.key}
                      feminine={feminine}
                    />
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
