import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTaste, getTasteOptions, TASTE_MAX } from '@/lib/taste';
import { requireProfile } from '@/lib/viewer';
import { AppearanceSettings } from './appearance-settings';
import { ProfileForm } from './profile-form';
import { SignOutButton } from './sign-out-button';
import { TasteForm } from './taste-form';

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
  const [taste, options] = await Promise.all([getTaste(viewer.user.id), getTasteOptions()]);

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

      <Section id="settings-appearance" title="المظهر">
        <AppearanceSettings />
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
