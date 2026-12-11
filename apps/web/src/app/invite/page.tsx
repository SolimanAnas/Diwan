import type { Metadata } from 'next';
import Link from 'next/link';
import { FrameBadge } from '@/components/avatar-frame';
import { ShareButton } from '@/components/share-button';
import { serverEnv } from '@/lib/env';
import { formatInteger } from '@/lib/format';
import { FRAME_MAP } from '@/lib/frames';
import { getEarnedFrames, syncFramesQuietly } from '@/lib/frames-server';
import {
  AMBASSADOR_TARGET,
  ensureReferralCode,
  qualifyPending,
  referralStats,
} from '@/lib/referrals';
import { requireProfile } from '@/lib/viewer';
import { CopyLink } from './copy-link';

export const metadata: Metadata = { title: 'ادعُ أصدقاءك', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function InvitePage() {
  const viewer = await requireProfile('/invite');
  const userId = viewer.user.id;
  const code = await ensureReferralCode(userId);
  // Friends who have since become active are counted now, and the frame follows.
  await qualifyPending(userId);
  await syncFramesQuietly(userId);
  const [stats, earned] = await Promise.all([referralStats(userId), getEarnedFrames(userId)]);
  const link = new URL(`/r/${code}`, serverEnv().APP_URL).toString();
  const ambassador = FRAME_MAP.get('ambassador')!;
  const done = earned.some((frame) => frame.key === 'ambassador');
  const shown = Math.min(stats.counted, AMBASSADOR_TARGET);

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <h1 className="font-brand text-3xl font-extrabold">ادعُ أصدقاءك</h1>
      <p className="mt-2 text-ink-soft">
        شارك رابطك مع من يحب الشعر. حين ينضم صديقك ويقرأ في ديوان فعلًا، تصلك مكافأة دعوة، وبعد{' '}
        {formatInteger(AMBASSADOR_TARGET)} أصدقاء تنال وسام «{ambassador.titleAr}».
      </p>

      <section className="manuscript-frame mt-5 p-4 sm:p-5" aria-label="رابط دعوتك">
        <p className="text-sm text-ink-soft">رابط دعوتك</p>
        <p
          className="mt-1 rounded-(--radius-control) border border-line bg-paper px-3 py-2 text-sm break-all"
          dir="ltr"
          data-testid="invite-link"
        >
          {link}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <ShareButton
            title="ديوان"
            text="انضم إليّ في ديوان، موطن الشعر العربي"
            path={`/r/${code}`}
          />
          <CopyLink link={link} />
        </div>
      </section>

      <section className="mt-5 grid grid-cols-2 gap-3 text-center" aria-label="دعواتك">
        <div className="rounded-(--radius-control) border border-line bg-surface p-4">
          <p className="font-brand text-3xl font-extrabold" data-testid="referrals-joined">
            {formatInteger(stats.joined)}
          </p>
          <p className="text-sm text-ink-soft">انضموا برابطك</p>
        </div>
        <div className="rounded-(--radius-control) border border-line bg-surface p-4">
          <p className="font-brand text-3xl font-extrabold" data-testid="referrals-counted">
            {formatInteger(stats.counted)}
          </p>
          <p className="text-sm text-ink-soft">قرؤوا فاحتُسبوا</p>
        </div>
      </section>

      <section className="mt-5 flex items-center gap-4 rounded-(--radius-control) border border-line bg-surface p-4">
        <FrameBadge frame={ambassador.key} sizeClass="size-20" locked={!done} />
        <div className="min-w-0">
          <h2 className="font-semibold">{ambassador.titleAr}</h2>
          <p className="text-sm text-ink-soft">
            {done
              ? 'نلتَ هذا الوسام، وهو يزيّن صورتك.'
              : `${formatInteger(shown)} من ${formatInteger(AMBASSADOR_TARGET)} أصدقاء`}
          </p>
          {!done ? (
            <div
              role="progressbar"
              aria-label="أصدقاء احتُسبوا"
              aria-valuemin={0}
              aria-valuemax={AMBASSADOR_TARGET}
              aria-valuenow={shown}
              className="mt-2 h-2 w-40 overflow-hidden rounded-full bg-line/60"
            >
              <div
                className="h-full rounded-full bg-action"
                style={{ width: `${(shown / AMBASSADOR_TARGET) * 100}%` }}
              />
            </div>
          ) : null}
        </div>
      </section>

      <p className="mt-5 text-sm text-ink-soft">
        يُحتسب الصديق حين يمرّ على انضمامه يوم، وينشر أو يحفظ ٣ أبيات أو يُنهي سجالًا.{' '}
        <Link href="/badges" className="underline underline-offset-4">
          كل الأوسمة
        </Link>
      </p>
    </div>
  );
}
