'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { normalizeArabic, type Matn } from '@/content/matun';
import { formatInteger } from '@/lib/format';
import { PoemTasmee } from './poem-tasmee';
import { useMatnAudio } from './use-matn-audio';

const SIZE_KEY = 'diwan_matn_size';
const SHARH_KEY = 'diwan_matn_sharh';
const LAST_KEY = 'diwan_matn_last_';
const SIZES = [0.85, 1, 1.15, 1.3] as const;

function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
}

const clockDigits = new Intl.NumberFormat('ar-EG', { minimumIntegerDigits: 2, useGrouping: false });

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${clockDigits.format(Math.floor(whole / 60))}:${clockDigits.format(whole % 60)}`;
}

const icon = {
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  className: 'size-5',
  fill: 'currentColor',
} as const;

function PlayIcon() {
  return (
    <svg {...icon}>
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg {...icon}>
      <rect x="6.5" y="5" width="4" height="14" rx="1" />
      <rect x="13.5" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

function StepIcon({ direction }: { direction: 1 | -1 }) {
  // Drawn as "previous" (bar on the right, pointing right); mirrored for "next", which goes left in RTL.
  return (
    <svg
      {...icon}
      className="size-5"
      style={{ transform: direction === 1 ? 'scaleX(-1)' : 'none' }}
    >
      <path d="M17 6v12a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0Z" />
      <path d="M13.5 7.2v9.6a.9.9 0 0 1-1.4.75l-6.9-4.8a.9.9 0 0 1 0-1.5l6.9-4.8a.9.9 0 0 1 1.4.75Z" />
    </svg>
  );
}

/** The reader for one matn: contents, search, listening, and each verse with its explanation. */
export function MatnReader({ matn }: { matn: Matn }) {
  const [query, setQuery] = useState('');
  const [sharhOn, setSharhOn] = useState(true);
  const [hifzOn, setHifzOn] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());
  const [sizeIndex, setSizeIndex] = useState(1);
  const [follow, setFollow] = useState(true);
  const [last, setLast] = useState(0);
  const needle = normalizeArabic(query);
  const player = useMatnAudio(matn);
  const verseRefs = useRef(new Map<number, HTMLElement>());

  // Restore the reader's preferences and place once on the client.
  useEffect(() => {
    const size = Number(stored(SIZE_KEY));
    if (Number.isInteger(size) && size >= 0 && size < SIZES.length && stored(SIZE_KEY)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore of saved choices
      setSizeIndex(size);
    }
    if (stored(SHARH_KEY) === '0') setSharhOn(false);
    setLast(Number(stored(LAST_KEY + matn.slug)) || 0);
  }, [matn.slug]);

  // Follow the verse being recited.
  const playingVerse = player.current >= 0 ? player.current + 1 : 0;
  useEffect(() => {
    if (!player.playing || !follow || !playingVerse) return;
    verseRefs.current.get(playingVerse)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [playingVerse, player.playing, follow]);

  useEffect(() => {
    if (!playingVerse) return;
    store(LAST_KEY + matn.slug, String(playingVerse));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirrors the saved place for the resume button
    setLast(playingVerse);
  }, [playingVerse, matn.slug]);

  const sections = useMemo(() => {
    if (!needle) return matn.sections;
    return matn.sections
      .map((section) => {
        const wholeSection =
          normalizeArabic(section.title).includes(needle) ||
          normalizeArabic(section.sharh).includes(needle);
        const verses = wholeSection
          ? section.verses
          : section.verses.filter((verse) =>
              normalizeArabic(
                `${verse.sadr} ${verse.ajuz} ${verse.note ?? ''} ${verse.dabba ?? ''}`,
              ).includes(needle),
            );
        return { ...section, verses };
      })
      .filter((section) => section.verses.length > 0);
  }, [matn.sections, needle]);

  const hasNotes = matn.sections.some((section) => section.verses.some((verse) => verse.note));
  const scale = SIZES[sizeIndex];
  const tasmeeVerses = useMemo(
    () =>
      matn.sections.flatMap((section) =>
        section.verses.map((verse) => ({
          id: String(verse.n),
          number: verse.n,
          sadr: verse.sadr,
          ajuz: verse.ajuz,
        })),
      ),
    [matn.sections],
  );
  const audioBar = player.available;
  const chaptered = Boolean(player.reciter?.tracks);

  function changeSize(delta: 1 | -1) {
    const next = Math.min(SIZES.length - 1, Math.max(0, sizeIndex + delta));
    setSizeIndex(next);
    store(SIZE_KEY, String(next));
  }

  function toggleSharh() {
    setSharhOn((value) => {
      store(SHARH_KEY, value ? '0' : '1');
      return !value;
    });
  }

  function resume() {
    verseRefs.current.get(last)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (audioBar && player.timed) player.playVerse(last - 1);
  }

  function markPlace(verseNum: number) {
    store(LAST_KEY + matn.slug, String(verseNum));
    setLast(verseNum);
  }

  function toggleHifz() {
    setHifzOn((prev) => {
      if (prev) setRevealed(new Set());
      return !prev;
    });
  }

  function toggleRevealVerse(verseNum: number) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(verseNum)) next.delete(verseNum);
      else next.add(verseNum);
      return next;
    });
  }

  const buttonClass =
    'inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-full border px-3 text-xs font-medium transition-colors sm:h-10 sm:text-sm';

  return (
    <div className={audioBar ? 'pb-36 sm:pb-28' : ''}>
      <div className="majlis-tabs sticky top-14 z-20 -mx-4 border-b border-line/70 bg-paper/95 px-4 pt-2 pb-2 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap sm:gap-2">
          <label className="relative min-w-[10rem] flex-1">
            <span className="sr-only">ابحث في المتن</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث في الأبيات والشرح…"
              className="h-9 w-full rounded-full border border-line bg-surface ps-3.5 pe-8 text-sm text-ink placeholder:text-ink-soft focus:border-ink-soft focus:outline-none sm:h-10"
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
          <div
            role="group"
            aria-label="حجم الخط"
            className="flex h-9 shrink-0 overflow-hidden rounded-full border border-line bg-surface sm:h-10"
          >
            <button
              type="button"
              onClick={() => changeSize(-1)}
              disabled={sizeIndex === 0}
              aria-label="تصغير الخط"
              className="w-8 cursor-pointer font-verse text-sm text-ink hover:bg-paper disabled:cursor-default disabled:text-ink-soft/45 sm:w-9"
            >
              أ−
            </button>
            <button
              type="button"
              onClick={() => changeSize(1)}
              disabled={sizeIndex === SIZES.length - 1}
              aria-label="تكبير الخط"
              className="w-8 cursor-pointer border-s border-line font-verse text-base leading-none text-ink hover:bg-paper disabled:cursor-default disabled:text-ink-soft/45 sm:w-9"
            >
              أ+
            </button>
          </div>
          <button
            type="button"
            aria-pressed={hifzOn}
            onClick={toggleHifz}
            title="إخفاء الشطر الثاني لاختبار الحفظ"
            className={`${buttonClass} ${
              hifzOn
                ? 'border-rubric bg-rubric/10 text-rubric'
                : 'border-line bg-surface text-ink hover:border-ink-soft'
            }`}
          >
            حفظ
          </button>
          {hasNotes ? (
            <button
              type="button"
              aria-pressed={sharhOn}
              onClick={toggleSharh}
              className={`${buttonClass} ${
                sharhOn
                  ? 'border-ink bg-ink text-paper'
                  : 'border-line bg-surface text-ink hover:border-ink-soft'
              }`}
            >
              الشرح
            </button>
          ) : null}
        </div>

        {!needle ? (
          <nav
            aria-label="أبواب المتن"
            className="-mx-4 mt-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0"
          >
            <ol className="flex w-max gap-1.5">
              {matn.sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-xs text-ink-soft transition-colors hover:border-gilt hover:text-ink"
                  >
                    <span className="text-gilt tabular-nums">{formatInteger(index + 1)}</span>
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : (
          <p role="status" className="mt-1.5 text-xs text-ink-soft">
            {sections.length === 0
              ? 'لا نتائج.'
              : `${formatInteger(sections.reduce((total, section) => total + section.verses.length, 0))} بيت في ${formatInteger(sections.length)} باب.`}
          </p>
        )}

        {hifzOn ? (
          <p className="mt-1.5 text-center text-xs text-rubric">
            وضع التسميع والحفظ: الشطر الثاني مخفي — اضغط عليه لإظهاره أو إخفائه.
          </p>
        ) : null}
      </div>

      {last > 1 && !player.playing && !needle ? (
        <button
          type="button"
          onClick={resume}
          className="mt-3 inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-gilt/50 bg-gilt/10 px-4 text-sm font-medium text-ink transition-colors hover:bg-gilt/20"
        >
          {audioBar ? <PlayIcon /> : null}
          تابع من البيت {formatInteger(last)}
        </button>
      ) : null}

      <div className="mt-6 space-y-9">
        {sections.map((section) => {
          const index = matn.sections.findIndex((item) => item.id === section.id);
          return (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-title`}
              className="scroll-mt-40"
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full border border-gilt/60 bg-gilt/10 text-sm font-semibold text-gilt tabular-nums"
                >
                  {formatInteger(index + 1)}
                </span>
                <h2 id={`${section.id}-title`} className="font-verse text-xl font-bold sm:text-2xl">
                  {section.title}
                </h2>
                {chaptered && player.reciter?.tracks?.some((t) => t.section === section.id) ? (
                  <button
                    type="button"
                    onClick={() => {
                      const at =
                        player.reciter?.tracks?.findIndex((t) => t.section === section.id) ?? -1;
                      if (at === player.track && player.playing) player.pause();
                      else if (at >= 0) player.playTrack(at);
                    }}
                    className="ms-auto inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-ink-soft"
                  >
                    {player.playing &&
                    player.reciter?.tracks?.[player.track]?.section === section.id ? (
                      <PauseIcon />
                    ) : (
                      <PlayIcon />
                    )}
                    استمع للباب
                  </button>
                ) : null}
              </div>

              {section.sharh ? (
                <details
                  className="group mt-3 rounded-(--radius-sheet) border border-line bg-surface/70"
                  open={sharhOn}
                >
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                    شرح الباب
                    <svg
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      className="size-4 text-ink-soft transition-transform group-open:rotate-180"
                    >
                      <path
                        d="M3.5 6l4.5 4.5L12.5 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </summary>
                  <div className="border-t border-line/60 px-4 pb-4 pt-3">
                    <p className="leading-loose text-ink-soft">{section.sharh}</p>
                    {section.points.length > 0 ? (
                      <ul className="mt-3 space-y-1.5 text-sm">
                        {section.points.map((point) => (
                          <li key={point} className="flex gap-2">
                            <span
                              aria-hidden="true"
                              className="mt-2 size-1.5 shrink-0 rotate-45 bg-gilt"
                            />
                            <span className="leading-relaxed">{point}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </details>
              ) : null}

              <div className="mt-3 space-y-3">
                {section.verses.map((verse) => {
                  const active = playingVerse === verse.n;
                  return (
                    <article
                      key={verse.n}
                      id={`v${verse.n}`}
                      ref={(node) => {
                        if (node) verseRefs.current.set(verse.n, node);
                        else verseRefs.current.delete(verse.n);
                      }}
                      className={`manuscript-frame relative overflow-hidden px-3 pb-3 pt-2.5 transition-shadow duration-300 sm:px-6 ${
                        active
                          ? 'shadow-[0_0_0_2px_var(--color-gilt),0_8px_24px_-8px_var(--color-gilt)]'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => markPlace(verse.n)}
                          aria-label={`البيت ${formatInteger(verse.n)} — احفظ الموضع هنا`}
                          title="احفظ موضع القراءة عند هذا البيت"
                          className={`grid h-7 min-w-7 cursor-pointer place-items-center rounded-full border px-1.5 text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? 'border-gilt bg-gilt text-paper'
                              : last === verse.n
                                ? 'border-rubric bg-rubric/10 text-rubric'
                                : 'border-gilt/50 text-gilt hover:border-gilt'
                          }`}
                        >
                          {formatInteger(verse.n)}
                        </button>
                        {player.available && player.timed ? (
                          <button
                            type="button"
                            onClick={() =>
                              active && player.playing
                                ? player.pause()
                                : player.playVerse(verse.n - 1)
                            }
                            aria-label={
                              active && player.playing
                                ? `إيقاف البيت ${formatInteger(verse.n)}`
                                : `استمع إلى البيت ${formatInteger(verse.n)}`
                            }
                            className={`grid size-9 cursor-pointer place-items-center rounded-full border transition-colors ${
                              active && player.playing
                                ? 'border-ink bg-ink text-paper'
                                : 'border-line bg-surface text-ink hover:border-ink-soft'
                            }`}
                          >
                            {active && player.playing ? <PauseIcon /> : <PlayIcon />}
                          </button>
                        ) : null}
                      </div>

                      <p
                        className="mt-1.5 grid gap-1 font-verse leading-[2] text-ink sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-baseline sm:gap-3"
                        style={{ fontSize: `calc(clamp(1.1rem, 4.8vw, 1.55rem) * ${scale})` }}
                      >
                        <span className="pe-6 text-start font-semibold sm:pe-0 sm:text-end">
                          {verse.sadr}
                        </span>
                        <span
                          aria-hidden="true"
                          className="hidden size-1.5 rotate-45 self-center bg-rubric/80 sm:block"
                        />
                        {hifzOn ? (
                          <button
                            type="button"
                            onClick={() => toggleRevealVerse(verse.n)}
                            aria-pressed={revealed.has(verse.n)}
                            aria-label={
                              revealed.has(verse.n)
                                ? 'إخفاء عجز البيت'
                                : 'إظهار عجز البيت للتحقق من الحفظ'
                            }
                            className={`cursor-pointer rounded-lg ps-6 text-end font-semibold transition sm:ps-0 sm:text-start ${
                              revealed.has(verse.n)
                                ? 'text-ink'
                                : 'select-none opacity-45 blur-[5px] hover:opacity-65'
                            }`}
                          >
                            {verse.ajuz}
                          </button>
                        ) : (
                          <span className="ps-6 text-end font-semibold sm:ps-0 sm:text-start">
                            {verse.ajuz}
                          </span>
                        )}
                      </p>

                      {verse.note && sharhOn ? (
                        <div className="mt-2 border-t border-line/60 pt-2 text-sm leading-loose text-ink-soft">
                          <span className="font-semibold text-rubric">الشرح: </span>
                          {verse.note}
                        </div>
                      ) : null}

                      {verse.dabba && sharhOn ? (
                        <details className="group mt-2 text-sm">
                          <summary className="inline-flex min-h-8 cursor-pointer items-center gap-1 font-semibold text-rubric">
                            شرح الشيخ الضبّاع
                          </summary>
                          <p className="mt-1 leading-loose text-ink-soft">{verse.dabba}</p>
                        </details>
                      ) : null}

                      {active ? (
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-1 bg-line/60"
                        >
                          <div
                            className="h-full bg-gilt"
                            style={{
                              width: `${Math.round(player.progress * 100)}%`,
                              marginInlineStart: 0,
                              marginInlineEnd: 'auto',
                            }}
                          />
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-9">
        <PoemTasmee verses={tasmeeVerses} title="تسميع بالصوت" />
      </div>

      {audioBar ? (
        <div
          role="region"
          aria-label="مشغّل المتن"
          className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 px-3 sm:bottom-4"
        >
          <div className="mx-auto w-full max-w-3xl rounded-(--radius-sheet) border border-line bg-surface/95 p-2.5 shadow-lg backdrop-blur">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={player.toggle}
                aria-label={player.playing ? 'إيقاف مؤقت' : 'تشغيل'}
                className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-action text-on-action transition-colors hover:bg-action/90"
              >
                {player.loading ? (
                  <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                ) : player.playing ? (
                  <PauseIcon />
                ) : (
                  <PlayIcon />
                )}
              </button>
              <button
                type="button"
                onClick={() => player.step(-1)}
                aria-label={player.timed ? 'البيت السابق' : 'رجوع ١٠ ثوانٍ'}
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-line text-ink hover:border-ink-soft"
              >
                <StepIcon direction={-1} />
              </button>
              <button
                type="button"
                onClick={() => player.step(1)}
                aria-label={player.timed ? 'البيت التالي' : 'تقديم ١٠ ثوانٍ'}
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-line text-ink hover:border-ink-soft"
              >
                <StepIcon direction={1} />
              </button>

              <div className="min-w-0 flex-1">
                <label className="sr-only" htmlFor="matn-reciter">
                  القارئ
                </label>
                <select
                  id="matn-reciter"
                  value={player.reciter?.id}
                  onChange={(event) => player.selectReciter(event.target.value)}
                  className="h-9 w-full min-w-0 cursor-pointer truncate rounded-(--radius-control) border border-line bg-paper px-2 text-sm text-ink focus:border-ink-soft focus:outline-none"
                >
                  {player.reciters.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <p className="mt-0.5 truncate text-xs text-ink-soft" aria-live="polite">
                  {player.error ? (
                    'تعذّر تشغيل التسجيل. جرّب قارئًا آخر.'
                  ) : chaptered ? (
                    (matn.sections.find(
                      (x) => x.id === player.reciter?.tracks?.[player.track]?.section,
                    )?.title ?? 'اضغط تشغيل أو اختر بابًا')
                  ) : player.timed ? (
                    playingVerse ? (
                      `البيت ${formatInteger(playingVerse)} من ${formatInteger(matn.verseCount)}`
                    ) : (
                      'اضغط تشغيل أو اختر بيتًا'
                    )
                  ) : (
                    <span dir="ltr" className="inline-block">
                      {formatClock(player.progress * (player.reciter?.duration ?? 0))} /{' '}
                      {formatClock(player.reciter?.duration ?? 0)}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              {!player.timed ? (
                <input
                  type="range"
                  min={0}
                  max={1000}
                  value={Math.round(player.progress * 1000)}
                  onChange={(event) => player.seekTo(Number(event.target.value) / 1000)}
                  aria-label="موضع التسجيل"
                  dir="ltr"
                  className="h-6 min-w-0 flex-1 cursor-pointer accent-[var(--color-gilt)]"
                />
              ) : (
                <>
                  <button
                    type="button"
                    onClick={player.cycleRepeat}
                    aria-label="تكرار البيت"
                    className="inline-flex h-8 cursor-pointer items-center rounded-full border border-line px-3 text-xs text-ink hover:border-ink-soft"
                  >
                    تكرار: {player.repeat === 0 ? 'مستمر' : `${formatInteger(player.repeat)}×`}
                  </button>
                  <button
                    type="button"
                    aria-pressed={follow}
                    onClick={() => setFollow((value) => !value)}
                    className={`inline-flex h-8 cursor-pointer items-center rounded-full border px-3 text-xs transition-colors ${
                      follow
                        ? 'border-gilt bg-gilt/10 text-ink'
                        : 'border-line text-ink-soft hover:border-ink-soft'
                    }`}
                  >
                    تتبّع البيت
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={player.cycleSpeed}
                aria-label="سرعة التشغيل"
                className="ms-auto inline-flex h-8 min-w-14 cursor-pointer items-center justify-center rounded-full border border-line px-3 text-xs tabular-nums text-ink hover:border-ink-soft"
              >
                {player.speed}×
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
