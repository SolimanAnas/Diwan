'use client';

import { useState } from 'react';
import { formatInteger } from '@/lib/format';
import { TASMEE_MODEL_MB } from '@/lib/tasmee/config';
import type { TasmeeVerse, TasmeeWord, WordState } from '@/lib/tasmee/matcher';
import { useTasmee } from '@/lib/tasmee/use-tasmee';

interface TasmeeSourceVerse {
  id: string;
  /** The verse's displayed number, when it differs from its position (matns). */
  number?: number;
  sadr: string;
  ajuz: string | null;
}

/** Verses per session; 0 means from the chosen verse to the end. */
const COUNTS = [1, 2, 4, 8, 16, 32, 0] as const;

const WORD_CLASS: Record<WordState, string> = {
  pending: 'text-transparent [text-shadow:0_0_9px_var(--color-ink-soft)] select-none',
  active: 'text-transparent [text-shadow:0_0_9px_var(--color-ink-soft)] select-none',
  correct: 'text-ink',
  close: 'text-gilt',
  missed: 'text-rubric underline decoration-rubric/60 decoration-2 underline-offset-8',
};

function groupByVerse(words: TasmeeWord[]): TasmeeWord[][] {
  const groups: TasmeeWord[][] = [];
  for (const word of words) {
    const last = groups[groups.length - 1];
    if (last && last[0]?.verseId === word.verseId) last.push(word);
    else groups.push([word]);
  }
  return groups;
}

/**
 * تسميع: the reader recites verses from memory and the app follows along, word by word. The
 * speech model runs on the device after a one-time opt-in download; no audio is uploaded.
 */
export function PoemTasmee({
  verses,
  title = 'تسميع',
}: {
  verses: TasmeeSourceVerse[];
  title?: string;
}) {
  const tasmee = useTasmee();
  const [from, setFrom] = useState(0);
  const [count, setCount] = useState<(typeof COUNTS)[number]>(2);
  const [reveal, setReveal] = useState(false);

  const chosen: TasmeeVerse[] = verses
    .slice(from, count === 0 ? undefined : from + count)
    .map((verse) => ({
      id: verse.id,
      text: verse.ajuz ? `${verse.sadr} ${verse.ajuz}` : verse.sadr,
    }));

  const { status, progress, words, score, message, support, engine } = tasmee;
  const supported = support.browser || support.offline;
  const needsModel = engine === 'offline' && (status === 'idle' || status === 'error');
  const canStart = status === 'ready' || (engine === 'browser' && status === 'error');
  const sessionOn = status === 'listening' || status === 'done';
  const missed = words.filter((word) => word.state === 'missed');
  const close = words.filter((word) => word.state === 'close');

  if (verses.length === 0) return null;

  return (
    <section
      id="tasmee"
      aria-labelledby="tasmee-heading"
      className="manuscript-frame mt-6 scroll-mt-20 p-4 sm:p-6"
    >
      <h2 id="tasmee-heading" className="font-verse text-xl font-bold sm:text-2xl">
        {title}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-soft">
        اقرأ الأبيات من حفظك، ويتابعك الجهاز كلمةً كلمة.
      </p>

      {!supported ? (
        <p className="mt-3 text-sm text-ink-soft">
          هذا المتصفح لا يدعم التسميع الصوتي. جرّب Chrome أو Edge أو متصفح الهاتف الحديث.
        </p>
      ) : (
        <>
          {!sessionOn ? (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block text-xs text-ink-soft">ابدأ من البيت</span>
                {verses.length > 60 ? (
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={verses.length}
                    value={(verses[from]?.number ?? from + 1).toString()}
                    onChange={(event) => {
                      const typed = Number(event.target.value);
                      const at = verses.findIndex(
                        (verse, index) => (verse.number ?? index + 1) === typed,
                      );
                      if (at >= 0) setFrom(at);
                    }}
                    className="h-10 w-24 rounded-(--radius-control) border border-line bg-paper px-2 text-ink tabular-nums focus:border-ink-soft focus:outline-none"
                  />
                ) : (
                  <select
                    value={from}
                    onChange={(event) => setFrom(Number(event.target.value))}
                    className="h-10 min-w-24 cursor-pointer rounded-(--radius-control) border border-line bg-paper px-2 text-ink focus:border-ink-soft focus:outline-none"
                  >
                    {verses.map((verse, index) => (
                      <option key={verse.id} value={index}>
                        {formatInteger(verse.number ?? index + 1)}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-xs text-ink-soft">عدد الأبيات</span>
                <select
                  value={count}
                  onChange={(event) =>
                    setCount(Number(event.target.value) as (typeof COUNTS)[number])
                  }
                  className="h-10 min-w-24 cursor-pointer rounded-(--radius-control) border border-line bg-paper px-2 text-ink focus:border-ink-soft focus:outline-none"
                >
                  {COUNTS.map((value) => (
                    <option key={value} value={value}>
                      {value === 0 ? 'حتى النهاية' : formatInteger(value)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {!sessionOn && support.browser && support.offline ? (
            <fieldset className="mt-4">
              <legend className="mb-1 text-xs text-ink-soft">طريقة التعرّف</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    [
                      'browser',
                      'تعرّف المتصفح',
                      'فوري، لا تنزيل. يحتاج اتصالًا، وقد يرسل متصفحك الصوت إلى خدمة الكلام عنده.',
                    ],
                    [
                      'offline',
                      'دون اتصال',
                      `نموذج على جهازك (نحو ${formatInteger(TASMEE_MODEL_MB)} ميغابايت مرة واحدة). خاص تمامًا.`,
                    ],
                  ] as const
                ).map(([id, label, hint]) => (
                  <label
                    key={id}
                    className={`cursor-pointer rounded-(--radius-control) border p-3 text-sm transition-colors ${
                      engine === id
                        ? 'border-gilt bg-gilt/10'
                        : 'border-line bg-surface/70 hover:border-ink-soft'
                    }`}
                  >
                    <input
                      type="radio"
                      name="tasmee-engine"
                      value={id}
                      checked={engine === id}
                      onChange={() => tasmee.chooseEngine(id)}
                      className="sr-only"
                    />
                    <span className="block font-semibold">{label}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">
                      {hint}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          {needsModel ? (
            <div className="mt-4 rounded-(--radius-control) border border-line bg-surface/70 p-3 text-sm leading-relaxed">
              <p>
                يحتاج التسميع إلى تنزيل نموذج صوتي مرة واحدة (نحو {formatInteger(TASMEE_MODEL_MB)}{' '}
                ميغابايت)، ثم يُحفظ في المتصفح ويعمل دون اتصال.
              </p>
              <button
                type="button"
                onClick={tasmee.prepare}
                className="mt-3 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-action px-5 text-sm font-semibold text-on-action transition-colors hover:bg-action/90"
              >
                حمّل النموذج وابدأ
              </button>
            </div>
          ) : null}

          {status === 'loading' ? (
            <div className="mt-4" role="status" aria-live="polite">
              <div className="h-2 overflow-hidden rounded-full bg-line/60">
                <div
                  className="h-full bg-gilt transition-[width] duration-200"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-ink-soft tabular-nums">
                جاري تجهيز النموذج… {formatInteger(Math.round(progress * 100))}٪
              </p>
            </div>
          ) : null}

          {canStart ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void tasmee.start(chosen)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-action px-5 text-sm font-semibold text-on-action transition-colors hover:bg-action/90"
              >
                ابدأ التسميع
              </button>
              <span className="text-xs text-ink-soft">سيُطلب منك السماح باستخدام المايكروفون.</span>
            </div>
          ) : null}

          {message ? (
            <p role="alert" className="mt-3 text-sm text-rubric">
              {message}
            </p>
          ) : null}

          {sessionOn ? (
            <div className="mt-4">
              <div className="flex flex-wrap items-center gap-2" aria-live="polite">
                {status === 'listening' ? (
                  <>
                    <span className="relative grid size-3 place-items-center" aria-hidden="true">
                      <span className="absolute size-3 animate-ping rounded-full bg-rubric/40 motion-reduce:animate-none" />
                      <span className="size-2 rounded-full bg-rubric" />
                    </span>
                    <span className="text-sm font-semibold">أسمعك… اقرأ الآن</span>
                    <button
                      type="button"
                      onClick={tasmee.stop}
                      className="ms-auto inline-flex min-h-10 cursor-pointer items-center rounded-full border border-line bg-surface px-4 text-sm font-medium hover:border-ink-soft"
                    >
                      إنهاء
                    </button>
                  </>
                ) : (
                  <span className="text-sm font-semibold">انتهى التسميع</span>
                )}
              </div>

              <ol className="mt-3 space-y-3 font-verse text-xl leading-loose sm:text-2xl">
                {groupByVerse(words).map((line) => (
                  <li key={line[0]?.verseId} className="flex flex-wrap gap-x-2">
                    {line.map((word) => (
                      <span
                        key={word.index}
                        className={
                          reveal && word.state !== 'missed' && word.state !== 'close'
                            ? 'text-ink'
                            : WORD_CLASS[word.state]
                        }
                      >
                        {word.raw}
                      </span>
                    ))}
                  </li>
                ))}
              </ol>

              {status === 'done' && score ? (
                <div className="mt-4 rounded-(--radius-control) border border-line bg-surface/70 p-3 text-sm leading-relaxed">
                  <p className="font-semibold tabular-nums">
                    أصبتَ {formatInteger(score.correct + score.close)} من{' '}
                    {formatInteger(score.total)} كلمة ({formatInteger(Math.round(score.percent))}٪)
                  </p>
                  {missed.length > 0 ? (
                    <p className="mt-1 text-ink-soft">
                      نسيتَ:{' '}
                      <span className="text-rubric">
                        {missed.map((word) => word.raw).join('، ')}
                      </span>
                    </p>
                  ) : null}
                  {close.length > 0 ? (
                    <p className="mt-1 text-ink-soft">
                      قاربتَ فيها:{' '}
                      <span className="text-gilt">{close.map((word) => word.raw).join('، ')}</span>
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-ink-soft">
                    النتيجة تقريبية: يُقاس الحرف الظاهر لا الضبط ولا التجويد، وقد يخطئ التعرّف أحيانًا.
                  </p>
                </div>
              ) : null}

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={reveal}
                  onClick={() => setReveal((value) => !value)}
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-line bg-surface px-4 text-sm hover:border-ink-soft"
                >
                  {reveal ? 'أخفِ النص' : 'أظهر النص'}
                </button>
                {status === 'done' ? (
                  <button
                    type="button"
                    onClick={tasmee.reset}
                    className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-action px-4 text-sm font-semibold text-on-action hover:bg-action/90"
                  >
                    أعد المحاولة
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {engine === 'browser' ? (
            <p className="mt-4 text-xs leading-relaxed text-ink-soft">
              يستخدم هذا الوضع خدمة التعرّف على الكلام في متصفحك، وفي Chrome يُرسَل الصوت إلى Google
              لتحويله إلى نص. ولا نحفظ صوتك في ديوان.
            </p>
          ) : (
            <p className="mt-4 text-xs leading-relaxed text-ink-soft">
              نموذج التعرّف: NVIDIA FastConformer العربي، رخصة{' '}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                className="underline underline-offset-4 hover:text-ink"
                target="_blank"
                rel="noreferrer"
              >
                CC-BY-4.0
              </a>
              ، بتصدير ONNX من مشروع offline-tarteel.
            </p>
          )}
        </>
      )}
    </section>
  );
}
