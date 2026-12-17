import { schema } from '@workspace/db';
import { AUDIO_RETENTION_DAYS } from '@workspace/recognition/policy';
import { and, count, eq, isNull } from 'drizzle-orm';
import type { Metadata } from 'next';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import { LazyArchivePanel } from '@/components/archive-panel';
import { InstallApp } from '@/components/install-app';
import { ButtonLink } from '@/components/ui/button';
import { getDb } from '@/lib/db';
import { getTaste, getTasteOptions, TASTE_MAX } from '@/lib/taste';
import { listMutedGroups } from '@/lib/groups';
import { getMutedAccounts } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';
import { MutedAccounts } from './muted-accounts';
import { MutedGroups } from './muted-groups';
import { activePublicSharingConsent, activeRecordingConsent } from '@/lib/voice';
import { AppearanceSettings } from './appearance-settings';
import { ProfileForm } from './profile-form';
import { SettingsGroup, SettingsLink, SettingsPanel, SettingsRow } from './settings-ui';
import { SignOutButton } from './sign-out-button';
import { TasteForm } from './taste-form';
import { VoiceSettings } from './voice-settings';

async function getVoiceStatus(userId: string) {
  const { audioAssets } = schema;
  const [recording, sharing, [stored]] = await Promise.all([
    activeRecordingConsent(userId),
    activePublicSharingConsent(userId),
    getDb()
      .select({ value: count() })
      .from(audioAssets)
      .where(and(eq(audioAssets.ownerId, userId), isNull(audioAssets.deletedAt))),
  ]);
  return {
    consentedAt: recording?.grantedAt.toISOString() ?? null,
    sharingSince: sharing?.grantedAt.toISOString() ?? null,
    recordings: stored?.value ?? 0,
  };
}

export const metadata: Metadata = { robots: { index: false }, title: 'الإعدادات' };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const { edit } = await searchParams;
  // Guests get the settings that live on this device (appearance, offline archive, the app);
  // the account sections need a profile.
  const viewer = await getViewer();
  if (viewer && !viewer.profile) redirect('/onboarding?next=%2Fsettings');
  const account = viewer?.profile
    ? {
        user: viewer.user,
        profile: viewer.profile,
        ...(await Promise.all([
          getTaste(viewer.user.id),
          getTasteOptions(),
          getVoiceStatus(viewer.user.id),
          getDb()
            .select({
              gender: schema.profiles.gender,
              duelOpponentGender: schema.profiles.duelOpponentGender,
            })
            .from(schema.profiles)
            .where(eq(schema.profiles.userId, viewer.user.id))
            .limit(1),
          getMutedAccounts(viewer.user.id),
          listMutedGroups(viewer.user.id),
        ]).then(([taste, options, voice, [prefs], muted, mutedGroups]) => ({
          taste,
          options,
          voice,
          muted,
          mutedGroups,
          prefs: prefs ?? { gender: null, duelOpponentGender: 'any' as const },
        }))),
      }
    : null;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-7 px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-brand text-3xl font-extrabold leading-tight">الإعدادات</h1>
          <p className="mt-1 text-ink-soft">خصّص تجربة ديوان كما تحب.</p>
        </div>
        <Image
          src="/brand/settings-icon.webp"
          alt=""
          width={360}
          height={324}
          priority
          className="h-auto w-24 shrink-0 sm:w-28"
        />
      </header>

      {account ? (
        <SettingsGroup>
          <SettingsRow
            id="settings-profile"
            defaultOpen={edit === 'profile'}
            icon="user-circle"
            title="الحساب"
            hint="اسمك ونبذتك، وبريدك ومعرّفك"
          >
            <ProfileForm
              displayName={account.profile.displayName}
              bio={account.profile.bio ?? ''}
              gender={account.prefs.gender}
              duelOpponentGender={account.prefs.duelOpponentGender}
              avatarUrl={
                account.profile.avatarUpdatedAt
                  ? `/api/avatars/${account.user.id}?v=${account.profile.avatarUpdatedAt.getTime()}`
                  : null
              }
            />
            <dl className="mt-8 grid gap-4 border-t border-line/70 pt-6 text-base sm:grid-cols-2">
              <div>
                <dt className="text-sm text-ink-soft">البريد</dt>
                <dd>
                  <bdi dir="ltr">{account.user.email}</bdi>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-ink-soft">المعرّف</dt>
                <dd>
                  <bdi dir="ltr">@{account.profile.handle}</bdi>
                </dd>
              </div>
            </dl>
          </SettingsRow>
          <SettingsRow
            id="settings-taste"
            icon="book-heart"
            title="ذائقتك"
            hint="ما تحب من الشعراء والموضوعات، تظهر في ملفك"
          >
            <TasteForm
              themes={account.options.themes}
              poets={account.options.poets}
              initialThemes={account.taste.interests.map((t) => t.slug)}
              initialPoets={account.taste.favoritePoets.map((p) => p.slug)}
              max={TASTE_MAX}
            />
          </SettingsRow>
          <SettingsRow
            id="settings-voice"
            icon="waveform"
            title="الصوت"
            hint="موافقتك على التسجيل، وتسجيلاتك المحفوظة"
          >
            <VoiceSettings
              consentedAt={account.voice.consentedAt}
              sharingSince={account.voice.sharingSince}
              recordings={account.voice.recordings}
              retentionDays={AUDIO_RETENTION_DAYS}
            />
          </SettingsRow>
          <SettingsRow
            id="settings-muted"
            icon="user-circle"
            title="الحسابات المكتومة"
            hint="من لا تظهر منشوراتهم في المجلس"
          >
            <MutedAccounts initial={account.muted} />
          </SettingsRow>
          <SettingsRow
            id="settings-muted-groups"
            icon="volume-mute"
            title="المجموعات المكتومة"
            hint="مجموعات لا تظهر منشوراتها في مجلسك"
          >
            <MutedGroups initial={account.mutedGroups} />
          </SettingsRow>
          <SettingsLink
            href="/my-library"
            icon="bookmark"
            title="مكتبتي"
            hint="الأبيات والقصائد التي حفظتها"
          />
          <SettingsLink
            href="/invite"
            icon="user-circle"
            title="ادعُ أصدقاءك"
            hint="رابط دعوتك، ووسام سفير ديوان"
          />
        </SettingsGroup>
      ) : (
        <GuestSettings />
      )}

      <SettingsGroup title="المظهر">
        <SettingsPanel>
          <AppearanceSettings />
        </SettingsPanel>
      </SettingsGroup>

      <SettingsGroup title="المكتبة الكاملة">
        <SettingsRow
          id="settings-archive"
          icon="books-shelf"
          title="الأرشيف الكامل دون اتصال"
          hint="أكثر من مليون بيت، تتصفحها وتبحث فيها على جهازك"
        >
          <LazyArchivePanel />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="التطبيق">
        <SettingsPanel>
          <InstallApp />
        </SettingsPanel>
      </SettingsGroup>

      {account ? <SignOutButton /> : null}
    </div>
  );
}

/**
 * In place of the account sections for a visitor who has not signed in: what a guest can do,
 * and the way in. Saved verses stay on this device until they sign in (then they sync).
 */
function GuestSettings() {
  return (
    <>
      <section
        aria-labelledby="guest-heading"
        className="manuscript-frame space-y-3 p-5"
        data-testid="guest-settings"
      >
        <h2 id="guest-heading" className="font-brand text-xl font-bold">
          تتصفّح زائرًا
        </h2>
        <p className="text-ink-soft">
          تقرأ المكتبة والمجلس، وتحفظ ما يعجبك في مكتبتك على هذا الجهاز، وتغيّر المظهر من هنا. أما
          النشر والإعجاب والتعليق والسجال مع الآخرين فتحتاج إلى حساب.
        </p>
        <ButtonLink href="/sign-in?next=%2Fsettings">ادخل أو أنشئ حسابًا</ButtonLink>
      </section>
      <SettingsGroup>
        <SettingsLink
          href="/my-library"
          icon="bookmark"
          title="مكتبتي"
          hint="ما حفظته على هذا الجهاز"
        />
      </SettingsGroup>
    </>
  );
}
