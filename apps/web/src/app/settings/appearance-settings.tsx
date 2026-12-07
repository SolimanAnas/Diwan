'use client';

import { getBrand } from '@workspace/brand';
import { useEffect, useSyncExternalStore } from 'react';
import { THEME_STORAGE_KEY, VERSE_SIZE_STORAGE_KEY } from '@/components/theme-script';
import { Verse } from '@/components/verse';

type ThemePreference = 'warm' | 'light' | 'dark' | 'system';
type VerseSize = 's' | 'm' | 'l' | 'xl';

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'warm', label: 'دافئ' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'داكن' },
  { value: 'system', label: 'حسب الجهاز' },
];

const SIZES: { value: VerseSize; label: string }[] = [
  { value: 's', label: 'صغير' },
  { value: 'm', label: 'متوسط' },
  { value: 'l', label: 'كبير' },
  { value: 'xl', label: 'أكبر' },
];

/*
 * Preferences live in localStorage (per device). A tiny external store lets React
 * read them without effects, keeps open tabs in sync via the `storage` event, and
 * falls back to memory when storage is unavailable (private browsing).
 */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function themeSnapshot(): ThemePreference {
  const stored = readStorage(THEME_STORAGE_KEY);
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'warm';
}

function sizeSnapshot(): VerseSize {
  const stored = readStorage(VERSE_SIZE_STORAGE_KEY);
  return stored === 's' || stored === 'l' || stored === 'xl' ? stored : 'm';
}

const THEME_COLORS = getBrand().themes;

/** Warm is the default; "حسب الجهاز" is dark when the device is dark, Warm otherwise. */
function applyTheme(preference: ThemePreference) {
  const theme =
    preference === 'system'
      ? matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'warm'
      : preference;
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[theme].paper);
}

function applyVerseSize(size: VerseSize) {
  if (size === 'm') delete document.documentElement.dataset.verseSize;
  else document.documentElement.dataset.verseSize = size;
}

/** Segmented control built on native radio buttons (keyboard and screen-reader friendly). */
function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      <div className="inline-flex flex-wrap rounded-(--radius-control) border border-line bg-surface p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-10 cursor-pointer items-center rounded-[0.55rem] px-4 text-sm text-ink-soft has-[:checked]:bg-action has-[:checked]:text-on-action has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AppearanceSettings() {
  // The server cannot know stored preferences, so it renders the defaults.
  const theme = useSyncExternalStore(subscribe, themeSnapshot, () => 'warm' as const);
  const size = useSyncExternalStore(subscribe, sizeSnapshot, () => 'm' as const);

  // Follow the operating system while "حسب الجهاز" is selected.
  useEffect(() => {
    if (theme !== 'system') return;
    const query = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [theme]);

  function changeTheme(next: ThemePreference) {
    writeStorage(THEME_STORAGE_KEY, next === 'warm' ? null : next);
    applyTheme(next);
  }

  function changeSize(next: VerseSize) {
    writeStorage(VERSE_SIZE_STORAGE_KEY, next === 'm' ? null : next);
    applyVerseSize(next);
  }

  return (
    <div className="space-y-6">
      <Segmented
        legend="السمة"
        name="theme"
        options={THEMES}
        value={theme}
        onChange={changeTheme}
      />
      <Segmented
        legend="حجم الأبيات"
        name="verse-size"
        options={SIZES}
        value={size}
        onChange={changeSize}
      />
      <div
        className="rounded-(--radius-sheet) border border-line bg-paper px-5 py-6"
        aria-label="معاينة"
      >
        <Verse sadr="عَلى قَدْرِ أَهْلِ العَزْمِ تَأْتي العَزائِمُ" ajuz="وَتَأْتي عَلى قَدْرِ الكِرامِ المَكارِمُ" />
        <p className="mt-3 text-center text-sm text-ink-soft">المتنبي</p>
      </div>
      <p className="text-sm text-ink-soft">تُحفظ هذه الاختيارات على هذا الجهاز.</p>
    </div>
  );
}
