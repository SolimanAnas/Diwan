import { schema } from '@workspace/db';
import { AUDIO_RETENTION_DAYS } from '@workspace/recognition/policy';
import { and, count, eq, isNull } from 'drizzle-orm';
import type { Metadata } from 'next';
import Image from 'next/image';
import { LazyArchivePanel } from '@/components/archive-panel';
import { InstallApp } from '@/components/install-app';
import { getDb } from '@/lib/db';
import { getTaste, getTasteOptions, TASTE_MAX } from '@/lib/taste';
import { requireProfile } from '@/lib/viewer';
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

export const metadata: Metadata = { title: 'الإعدادات' };

export default async function SettingsPage() {
  const viewer = await requireProfile('/settings');
  const [taste, options, voice] = await Promise.all([
    getTaste(viewer.user.id),
    getTasteOptions(),
    getVoiceStatus(viewer.user.id),
  ]);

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

      <SettingsGroup>
        <SettingsRow
          id="settings-profile"
          icon="user-circle"
          title="الحساب"
          hint="اسمك ونبذتك، وبريدك ومعرّفك"
        >
          <ProfileForm
            displayName={viewer.profile.displayName}
            bio={viewer.profile.bio ?? ''}
            avatarUrl={
              viewer.profile.avatarUpdatedAt
                ? `/api/avatars/${viewer.user.id}?v=${viewer.profile.avatarUpdatedAt.getTime()}`
                : null
            }
          />
          <dl className="mt-8 grid gap-4 border-t border-line/70 pt-6 text-base sm:grid-cols-2">
            <div>
              <dt className="text-sm text-ink-soft">البريد</dt>
              <dd>
                <bdi dir="ltr">{viewer.user.email}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-soft">المعرّف</dt>
              <dd>
                <bdi dir="ltr">@{viewer.profile.handle}</bdi>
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
            themes={options.themes}
            poets={options.poets}
            initialThemes={taste.interests.map((t) => t.slug)}
            initialPoets={taste.favoritePoets.map((p) => p.slug)}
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
            consentedAt={voice.consentedAt}
            sharingSince={voice.sharingSince}
            recordings={voice.recordings}
            retentionDays={AUDIO_RETENTION_DAYS}
          />
        </SettingsRow>
        <SettingsLink
          href="/my-library"
          icon="bookmark"
          title="مكتبتي"
          hint="الأبيات والقصائد التي حفظتها"
        />
      </SettingsGroup>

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

      <SignOutButton />
    </div>
  );
}
