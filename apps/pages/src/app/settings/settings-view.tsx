'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/button';
import { FormMessage, TextAreaField, TextField } from '@/components/field';
import { SqliteArchiveCard } from '@/components/sqlite-archive-card';
import { THEME_STORAGE_KEY, VERSE_SIZE_STORAGE_KEY } from '@/components/theme-script';
import { withBase } from '@/lib/paths';
import { resetState, updateState, useLocalState } from '@/lib/client/store';

const THEMES = [
  { value: 'system', label: 'حسب الجهاز' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'داكن' },
] as const;
const SIZES = [
  { value: 'm', label: 'متوسط' },
  { value: 's', label: 'صغير' },
  { value: 'l', label: 'كبير' },
  { value: 'xl', label: 'أكبر' },
] as const;

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = (key: string, fallback: string) => () => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};

function applyTheme(value: string) {
  const dark =
    value === 'dark' || (value === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

function Choice({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`min-h-11 rounded-full border px-4 text-sm ${
              value === option.value
                ? 'border-rubric bg-rubric/10 font-semibold'
                : 'border-line bg-surface text-ink-soft hover:border-ink-soft'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SettingsView() {
  const router = useRouter();
  const { profile } = useLocalState();
  const theme = useSyncExternalStore(subscribe, read(THEME_STORAGE_KEY, 'system'), () => 'system');
  const size = useSyncExternalStore(subscribe, read(VERSE_SIZE_STORAGE_KEY, 'm'), () => 'm');
  const [name, setName] = useState<string | null>(null);
  const [bio, setBio] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  function store(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
    listeners.forEach((listener) => listener());
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-10 px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-verse text-3xl font-bold">الإعدادات</h1>
        <Image
          src={withBase('/brand/settings-icon.webp')}
          alt=""
          width={360}
          height={324}
          priority
          className="h-auto w-20 shrink-0 sm:w-24"
        />
      </header>

      <section className="space-y-4" aria-labelledby="appearance">
        <h2 id="appearance" className="font-verse text-xl font-bold">
          المظهر
        </h2>
        <Choice
          legend="السمة"
          value={theme}
          options={THEMES}
          onChange={(value) => {
            store(THEME_STORAGE_KEY, value);
            applyTheme(value);
          }}
        />
        <Choice
          legend="حجم الأبيات"
          value={size}
          options={SIZES}
          onChange={(value) => {
            store(VERSE_SIZE_STORAGE_KEY, value);
            if (value === 'm') delete document.documentElement.dataset.verseSize;
            else document.documentElement.dataset.verseSize = value;
          }}
        />
      </section>

      <section className="space-y-4" aria-labelledby="profile">
        <h2 id="profile" className="font-verse text-xl font-bold">
          الملف
        </h2>
        {profile ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const displayName = (name ?? profile.displayName).trim();
              if (displayName.length < 2) return;
              updateState((state) => ({
                ...state,
                profile: state.profile
                  ? { ...state.profile, displayName, bio: (bio ?? state.profile.bio).trim() }
                  : null,
              }));
              setSaved(true);
            }}
          >
            <TextField
              label="الاسم"
              value={name ?? profile.displayName}
              maxLength={40}
              onChange={(event) => {
                setName(event.target.value);
                setSaved(false);
              }}
            />
            <TextAreaField
              label="نبذة"
              value={bio ?? profile.bio}
              maxLength={200}
              rows={3}
              onChange={(event) => {
                setBio(event.target.value);
                setSaved(false);
              }}
            />
            {saved ? <FormMessage tone="success">حُفظ.</FormMessage> : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit">احفظ</Button>
              <Link
                href={`/u/?handle=${profile.handle}`}
                className="inline-flex min-h-11 items-center underline underline-offset-4"
              >
                صفحتي
              </Link>
              <Button
                variant="secondary"
                onClick={() => {
                  updateState((state) => ({ ...state, profile: null }));
                  router.push('/');
                }}
              >
                اخرج
              </Button>
            </div>
          </form>
        ) : (
          <p>
            <Link href="/sign-in/" className="font-medium underline underline-offset-4">
              ادخل
            </Link>{' '}
            لتنشئ ملفك.
          </p>
        )}
      </section>

      <SqliteArchiveCard />

      <section className="space-y-3" aria-labelledby="data">
        <h2 id="data" className="font-verse text-xl font-bold">
          بياناتك
        </h2>
        <p className="text-sm text-ink-soft">
          كل شيء هنا محفوظ في هذا المتصفح وحده: الملف والمنشورات والمحفوظات والسجالات. لا يُرسل إلى
          أي خادم، ويُمحى بمحو بيانات الموقع.
        </p>
        {confirmReset ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="danger"
              onClick={() => {
                resetState();
                setConfirmReset(false);
                router.push('/');
              }}
            >
              نعم، امحُ كل شيء
            </Button>
            <Button variant="secondary" onClick={() => setConfirmReset(false)}>
              تراجع
            </Button>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            امحُ بيانات هذا المتصفح
          </Button>
        )}
      </section>
    </div>
  );
}
