'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { normalizeArabic, type MatnField } from '@/content/matun/types-client';
import { formatInteger } from '@/lib/format';

export interface MatnCardItem {
  slug: string;
  title: string;
  fullTitle: string;
  author: string;
  field: MatnField;
  fieldLabel: string;
  meter: string;
  level: string;
  summary: string;
  verseCount: number;
  sectionCount: number;
  hasAudio: boolean;
  timedAudio: boolean;
}

const LAST_KEY = 'diwan_matn_last_';

function HeadphonesIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 13a8 8 0 0 1 16 0v5a2 2 0 0 1-2 2h-1a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3M4 13v5a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1H4" />
    </svg>
  );
}

export function MatunCatalog({
  items,
  fields,
}: {
  items: MatnCardItem[];
  fields: { id: MatnField; label: string }[];
}) {
  const [selectedField, setSelectedField] = useState<MatnField | 'all'>('all');
  const [query, setQuery] = useState('');
  const [progress, setProgress] = useState<Record<string, number>>({});

  useEffect(() => {
    const saved: Record<string, number> = {};
    try {
      for (const item of items) {
        const raw = Number(window.localStorage.getItem(LAST_KEY + item.slug));
        if (Number.isFinite(raw) && raw > 1) {
          saved[item.slug] = Math.min(item.verseCount, Math.floor(raw));
        }
      }
    } catch {
      // Storage blocked: render without saved progress.
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client read from localStorage
    setProgress(saved);
  }, [items]);

  const needle = normalizeArabic(query);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (selectedField !== 'all' && item.field !== selectedField) return false;
      if (!needle) return true;
      return normalizeArabic(
        `${item.title} ${item.fullTitle} ${item.author} ${item.fieldLabel} ${item.summary}`,
      ).includes(needle);
    });
  }, [items, selectedField, needle]);

  const grouped = useMemo(() => {
    return fields
      .map((field) => ({
        ...field,
        list: filtered.filter((item) => item.field === field.id),
      }))
      .filter((group) => group.list.length > 0);
  }, [fields, filtered]);

  return (
    <div className="mt-5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="تصفية حسب العلم"
          className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedField === 'all'}
            onClick={() => setSelectedField('all')}
            className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-medium transition-colors sm:text-sm ${
              selectedField === 'all'
                ? 'border-ink bg-ink text-paper'
                : 'border-line bg-surface text-ink-soft hover:border-ink-soft hover:text-ink'
            }`}
          >
            الكل
            <span className="tabular-nums opacity-80">({formatInteger(items.length)})</span>
          </button>
          {fields.map((field) => {
            const count = items.filter((m) => m.field === field.id).length;
            if (count === 0) return null;
            const active = selectedField === field.id;
            return (
              <button
                key={field.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedField(field.id)}
                className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-medium transition-colors sm:text-sm ${
                  active
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-surface text-ink-soft hover:border-ink-soft hover:text-ink'
                }`}
              >
                {field.label}
                <span className="tabular-nums opacity-80">({formatInteger(count)})</span>
              </button>
            );
          })}
        </div>

        <label className="relative block sm:w-64">
          <span className="sr-only">ابحث في المتون</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث باسم المتن أو الناظم…"
            className="h-9 w-full rounded-full border border-line bg-surface ps-3.5 pe-8 text-sm text-ink placeholder:text-ink-soft focus:border-ink-soft focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="absolute inset-y-0 end-1.5 my-auto grid size-6 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-paper hover:text-ink"
            >
              ×
            </button>
          ) : null}
        </label>
      </div>

      {grouped.length === 0 ? (
        <div className="manuscript-frame mt-6 p-6 text-center">
          <p className="font-verse text-lg font-bold">لا متون مطابقة</p>
          <p className="mt-1 text-sm text-ink-soft">جرّب كلمة أخرى أو اعرض جميع العلوم.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedField('all');
            }}
            className="mt-3 inline-flex min-h-9 cursor-pointer items-center rounded-full border border-line bg-paper px-4 text-sm font-medium text-ink hover:border-ink-soft"
          >
            عرض كل المتون
          </button>
        </div>
      ) : (
        grouped.map((group) => (
          <section key={group.id} aria-labelledby={`field-${group.id}`} className="mt-7">
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="size-2 shrink-0 rotate-45 bg-rubric" />
              <h2 id={`field-${group.id}`} className="font-verse text-xl font-bold sm:text-2xl">
                {group.label}
              </h2>
              <span aria-hidden="true" className="h-px flex-1 bg-line/60" />
            </div>

            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {group.list.map((matn) => {
                const lastVerse = progress[matn.slug] ?? 0;
                const pct =
                  lastVerse > 0
                    ? Math.min(100, Math.max(4, Math.round((lastVerse / matn.verseCount) * 100)))
                    : 0;
                return (
                  <li key={matn.slug}>
                    <Link
                      href={`/matun/${matn.slug}`}
                      className="manuscript-frame group flex h-full flex-col gap-2.5 p-4 transition-all duration-150 hover:border-gilt/70 hover:shadow-md sm:p-5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="block font-verse text-2xl font-bold leading-snug text-ink group-hover:text-rubric">
                            {matn.title}
                          </span>
                          <span className="mt-0.5 block text-xs text-ink-soft sm:text-sm">
                            {matn.author}
                          </span>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          {matn.hasAudio ? (
                            <span
                              title={
                                matn.timedAudio ? 'تلاوة صوتية مقسّمة بيتًا بيتًا' : 'تسجيل صوتي كامل'
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-soft"
                            >
                              <HeadphonesIcon />
                              <span>مسموع</span>
                            </span>
                          ) : null}
                          <span className="rounded-full border border-gilt/40 bg-gilt/10 px-2.5 py-0.5 text-xs font-medium text-gilt">
                            {matn.level}
                          </span>
                        </div>
                      </div>

                      <p className="text-sm leading-relaxed text-ink-soft">{matn.summary}</p>

                      {lastVerse > 0 ? (
                        <div className="space-y-1 rounded-xl border border-gilt/35 bg-paper/70 px-3 py-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-ink">
                              وصلتَ إلى البيت {formatInteger(lastVerse)}
                            </span>
                            <span className="text-ink-soft tabular-nums">
                              {formatInteger(pct)}٪
                            </span>
                          </div>
                          <div
                            aria-hidden="true"
                            className="h-1.5 overflow-hidden rounded-full bg-line/60"
                          >
                            <div
                              className="h-full rounded-full bg-gilt"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      ) : null}

                      <div className="mt-auto flex items-center justify-between border-t border-line/50 pt-2.5 text-xs text-ink-soft">
                        <span className="tabular-nums">
                          {formatInteger(matn.verseCount)} بيت · {formatInteger(matn.sectionCount)}{' '}
                          باب · بحر {matn.meter.replace(/^ال/, '')}
                        </span>
                        <span className="shrink-0 font-semibold text-rubric group-hover:underline">
                          {lastVerse > 0 ? 'أكمل القراءة ←' : 'ابدأ القراءة ←'}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
