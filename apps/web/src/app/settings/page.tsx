import { schema } from '@workspace/db';
import { AUDIO_RETENTION_DAYS } from '@workspace/recognition/policy';
import { and, count, eq, isNull } from 'drizzle-orm';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { InstallApp } from '@/components/install-app';
import { getDb } from '@/lib/db';
import { getTaste, getTasteOptions, TASTE_MAX } from '@/lib/taste';
import { requireProfile } from '@/lib/viewer';
import { activePublicSharingConsent, activeRecordingConsent } from '@/lib/voice';
import { AppearanceSettings } from './appearance-settings';
import { ProfileForm } from './profile-form';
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

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-6 border-t border-line py-10 md:grid-cols-[12rem_1fr]"
    >
      <h2 id={id} className="font-verse text-2xl font-bold">
        {title}
      </h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default async function SettingsPage() {
  const viewer = await requireProfile('/settings');
  const [taste, options, voice] = await Promise.all([
    getTaste(viewer.user.id),
    getTasteOptions(),
    getVoiceStatus(viewer.user.id),
  ]);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="mb-8 font-verse text-3xl font-bold">الإعدادات</h1>

      <Section id="settings-profile" title="الملف">
        <ProfileForm displayName={viewer.profile.displayName} bio={viewer.profile.bio ?? ''} />
      </Section>

      <Section id="settings-taste" title="ذائقتك">
        <p className="mb-5 text-sm text-ink-soft">تظهر في ملفك، ليعرف أهل المجلس ما تحب.</p>
        <TasteForm
          themes={options.themes}
          poets={options.poets}
          initialThemes={taste.interests.map((t) => t.slug)}
          initialPoets={taste.favoritePoets.map((p) => p.slug)}
          max={TASTE_MAX}
        />
      </Section>

      <Section id="settings-voice" title="الصوت">
        <VoiceSettings
          consentedAt={voice.consentedAt}
          sharingSince={voice.sharingSince}
          recordings={voice.recordings}
          retentionDays={AUDIO_RETENTION_DAYS}
        />
      </Section>

      <Section id="settings-appearance" title="المظهر">
        <AppearanceSettings />
      </Section>

      <Section id="settings-app" title="التطبيق">
        <InstallApp />
      </Section>

      <Section id="settings-account" title="الحساب">
        <dl className="mb-6 space-y-3 text-base">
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
        <SignOutButton />
      </Section>
    </div>
  );
}
