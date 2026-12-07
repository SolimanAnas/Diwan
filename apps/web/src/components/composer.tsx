'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { splitVerse } from '@workspace/arabic';
import { checkAttribution, publishPost, type PublishState } from '@/app/actions/posts';
import type { AttributionSuggestion, SuggestedVerse } from '@/lib/attribution';
import { submitKeepingInput } from '@/lib/forms';
import { useHydrated } from '@/lib/use-hydrated';
import { ImageField } from './image-field';
import { RecitationField, type VoiceStatus } from './recitation-field';
import { VerifiedSeal } from './trust-marks';
import { Button } from './ui/button';
import { FormMessage, TextAreaField, TextField } from './ui/field';
import { Verse } from './verse';

type Kind = 'verse' | 'original' | 'thought';

interface ComposerProps {
  /** A verse chosen in the library: published with its corpus link, no matching needed. */
  libraryVerse?: {
    id: string;
    sadr: string;
    ajuz: string | null;
    poetName: string | null;
    poemTitle: string | null;
  };
  replyTo?: { id: string; handle: string };
  initialKind?: Kind;
  /** Recording is offered when this is given (signed-in readers). */
  voice?: VoiceStatus | null;
  /** Open the recording panel straight away (e.g. «انشر إلقاءً»). */
  recite?: boolean;
}

const KINDS: { value: Kind; label: string }[] = [
  { value: 'verse', label: 'بيت' },
  { value: 'original', label: 'من نظمي' },
  { value: 'thought', label: 'خاطرة' },
];

const inputClass =
  'block w-full rounded-(--radius-control) border border-line bg-surface px-4 py-2.5 font-verse text-xl leading-loose text-ink placeholder:font-sans placeholder:text-base placeholder:text-ink-soft/90 hover:border-ink-soft';

export function Composer({
  libraryVerse,
  replyTo,
  initialKind = 'verse',
  voice,
  recite = false,
}: ComposerProps) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [kind, setKind] = useState<Kind>(libraryVerse ? 'verse' : initialKind);
  const [useLibraryVerse, setUseLibraryVerse] = useState(Boolean(libraryVerse));
  const [formKey, setFormKey] = useState(0);
  // Text heard in a recording, offered to empty verse fields (never over typed text).
  const [prefill, setPrefill] = useState<{ sadr: string; ajuz: string; n: number } | null>(null);
  const typed = useRef(false);
  // Navigation after publishing happens inside the action, not in an effect.
  const [state, action, pending] = useActionState<PublishState, FormData>(
    async (previous, formData) => {
      const result = await publishPost(previous, formData);
      if (result.status === 'published' && result.postId) {
        if (replyTo) {
          setFormKey((key) => key + 1);
          router.refresh();
          return { status: 'idle' };
        }
        router.push(`/posts/${result.postId}`);
      }
      return result;
    },
    { status: 'idle' },
  );

  return (
    <form
      key={formKey}
      method="post"
      onSubmit={submitKeepingInput(action)}
      className="space-y-5"
      noValidate
    >
      <input type="hidden" name="kind" value={kind} />
      {replyTo ? <input type="hidden" name="replyToId" value={replyTo.id} /> : null}

      <fieldset>
        <legend className="sr-only">نوع المنشور</legend>
        <div className="inline-flex rounded-(--radius-control) border border-line bg-surface p-1">
          {KINDS.map((option) => (
            <label
              key={option.value}
              className="relative flex min-h-10 cursor-pointer items-center rounded-[0.55rem] px-4 text-sm text-ink-soft has-[:checked]:bg-action has-[:checked]:text-on-action has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
            >
              <input
                type="radio"
                name="kind-choice"
                value={option.value}
                checked={kind === option.value}
                onChange={() => setKind(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {kind === 'verse' ? (
        libraryVerse && useLibraryVerse ? (
          <LibraryVerse verse={libraryVerse} onTypeInstead={() => setUseLibraryVerse(false)} />
        ) : (
          <VerseFields
            key={prefill?.n ?? 0}
            initialSadr={prefill?.sadr ?? ''}
            initialAjuz={prefill?.ajuz ?? ''}
            onTyped={() => (typed.current = true)}
          />
        )
      ) : null}
      {kind === 'original' ? <OriginalFields /> : null}
      {kind === 'thought' ? (
        <TextAreaField
          label="خاطرتك"
          name="body"
          rows={5}
          maxLength={4000}
          placeholder="فكرة أدبية، أو قراءة في بيت، أو سؤال لأهل المجلس"
          error={state.fieldErrors?.body}
        />
      ) : (
        <TextAreaField
          label="تعليق (اختياري)"
          name="caption"
          rows={2}
          maxLength={4000}
          error={state.fieldErrors?.caption}
        />
      )}

      <ImageField />

      {voice && kind !== 'thought' ? (
        <RecitationField
          voice={voice}
          purpose={replyTo ? 'reply' : 'post'}
          initiallyOpen={recite}
          onTranscript={(text) => {
            if (kind !== 'verse' || typed.current) return;
            const { sadr, ajuz } = splitVerse(text);
            setPrefill((current) => ({ sadr, ajuz: ajuz ?? '', n: (current?.n ?? 0) + 1 }));
          }}
        />
      ) : null}

      {state.status === 'error' && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}

      <Button type="submit" disabled={!hydrated || pending}>
        {pending ? 'جارٍ النشر…' : replyTo ? 'انشر الرد' : 'انشر'}
      </Button>
    </form>
  );
}

function LibraryVerse({
  verse,
  onTypeInstead,
}: {
  verse: NonNullable<ComposerProps['libraryVerse']>;
  onTypeInstead: () => void;
}) {
  return (
    <div className="space-y-3 rounded-(--radius-sheet) border border-line bg-paper p-4">
      <input type="hidden" name="libraryVerseId" value={verse.id} />
      <Verse sadr={verse.sadr} ajuz={verse.ajuz} className="verse-compact" />
      <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
        <span className="inline-flex items-center gap-1.5 font-semibold text-gilt">
          <VerifiedSeal className="size-4" />
          من المكتبة
        </span>
        {[verse.poetName, verse.poemTitle ? `«${verse.poemTitle}»` : null]
          .filter(Boolean)
          .join('، ')}
      </p>
      <button
        type="button"
        onClick={onTypeInstead}
        className="min-h-11 text-sm underline underline-offset-4"
      >
        اكتب بيتًا آخر
      </button>
    </div>
  );
}

function VerseFields({
  initialSadr = '',
  initialAjuz = '',
  onTyped,
}: {
  initialSadr?: string;
  initialAjuz?: string;
  onTyped?: () => void;
}) {
  const [sadr, setSadr] = useState(initialSadr);
  const [ajuz, setAjuz] = useState(initialAjuz);
  const [suggestion, setSuggestion] = useState<AttributionSuggestion | null>(null);
  const [checking, startChecking] = useTransition();
  const [confirmed, setConfirmed] = useState<string>('');
  const request = useRef(0);

  // Too little text to look up: show the hint, whatever an earlier lookup said.
  const tooShort = `${sadr} ${ajuz}`.trim().length < 6;
  const shown = tooShort ? null : suggestion;

  // Look the verse up in the library a moment after the reader stops typing.
  useEffect(() => {
    if (`${sadr} ${ajuz}`.trim().length < 6) return;
    const id = ++request.current;
    const timer = setTimeout(() => {
      startChecking(async () => {
        const result = await checkAttribution(sadr, ajuz);
        if (id === request.current) {
          setSuggestion(result);
          setConfirmed('');
        }
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [sadr, ajuz]);

  return (
    <div className="space-y-4">
      <input type="hidden" name="lines" value={JSON.stringify([{ sadr, ajuz: ajuz || null }])} />
      <input type="hidden" name="confirmedVerseId" value={confirmed} />
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">صدر البيت</span>
        <input
          value={sadr}
          onChange={(e) => {
            onTyped?.();
            setSadr(e.target.value);
          }}
          className={inputClass}
          dir="rtl"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">عجز البيت</span>
        <input
          value={ajuz}
          onChange={(e) => {
            onTyped?.();
            setAjuz(e.target.value);
          }}
          className={inputClass}
          dir="rtl"
        />
      </label>

      <div
        aria-live="polite"
        className="rounded-(--radius-sheet) border border-line bg-paper p-4 text-sm"
      >
        {checking ? (
          <p className="text-ink-soft">نبحث عنه في المكتبة…</p>
        ) : !shown ? (
          <p className="text-ink-soft">اكتب البيت، وسنبحث عنه في المكتبة لننسبه إلى قائله.</p>
        ) : shown.decision === 'verified' && shown.best ? (
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 font-semibold text-gilt">
              <VerifiedSeal className="size-4" />
              موثّق: وجدناه في المكتبة
            </p>
            <SuggestedLine verse={shown.best} />
            <p className="text-ink-soft">سيُنشر بلفظ المكتبة المشكول، مع نسبته ومرجعه.</p>
          </div>
        ) : shown.decision === 'likely' ? (
          <fieldset className="space-y-2">
            <legend className="font-semibold">يشبه بيتًا في المكتبة. هل هو أحد هذه؟</legend>
            {shown.alternatives.map((alt) => (
              <label
                key={alt.verseId}
                className="flex cursor-pointer gap-3 rounded-(--radius-control) border border-line bg-surface p-3 has-[:checked]:border-ink"
              >
                <input
                  type="radio"
                  name="confirm-choice"
                  checked={confirmed === alt.verseId}
                  onChange={() => setConfirmed(alt.verseId)}
                  className="mt-2"
                />
                <SuggestedLine verse={alt} />
              </label>
            ))}
            <label className="flex cursor-pointer items-center gap-3 rounded-(--radius-control) border border-line bg-surface p-3 has-[:checked]:border-ink">
              <input
                type="radio"
                name="confirm-choice"
                checked={confirmed === ''}
                onChange={() => setConfirmed('')}
              />
              لا، ليس أيًّا منها
            </label>
            <p className="text-ink-soft">
              {confirmed ? 'سيُنشر «مرجّحًا» مع ربطه بالبيت الذي اخترته.' : 'سيُنشر «غير موثّق».'}
            </p>
            {!confirmed ? <ClaimedPoetField /> : null}
          </fieldset>
        ) : (
          <div className="space-y-3">
            <p>لم نجده في المكتبة، فسيُنشر «غير موثّق».</p>
            <ClaimedPoetField />
          </div>
        )}
      </div>
    </div>
  );
}

function ClaimedPoetField() {
  return (
    <TextField
      label="قائله في رأيك (اختياري)"
      name="claimedPoet"
      maxLength={80}
      hint="يظهر على أنه قول الناشر، لا توثيقًا."
    />
  );
}

function SuggestedLine({ verse }: { verse: SuggestedVerse }) {
  return (
    <span className="block min-w-0 flex-1">
      <Verse sadr={verse.sadr} ajuz={verse.ajuz} className="verse-compact" />
      <span className="mt-1 block text-ink-soft">
        {[verse.poetName ?? 'مجهول القائل', verse.poemTitle ? `«${verse.poemTitle}»` : null]
          .filter(Boolean)
          .join('، ')}
      </span>
    </span>
  );
}

function OriginalFields() {
  const [lines, setLines] = useState([{ sadr: '', ajuz: '' }]);
  const update = (index: number, field: 'sadr' | 'ajuz', value: string) =>
    setLines((current) =>
      current.map((line, i) => (i === index ? { ...line, [field]: value } : line)),
    );

  return (
    <fieldset className="space-y-4">
      <legend className="text-sm font-medium">أبياتك</legend>
      <input
        type="hidden"
        name="lines"
        value={JSON.stringify(lines.map((line) => ({ sadr: line.sadr, ajuz: line.ajuz || null })))}
      />
      <p className="text-sm text-ink-soft">
        بيت في كل سطر. اترك العجز فارغًا لشعر التفعيلة. ننشر هنا ما نظمته أنت؛ الأبيات المعروفة تُنشر
        «بيتًا».
      </p>
      <ol className="space-y-3">
        {lines.map((line, index) => (
          <li key={index} className="grid gap-2 sm:grid-cols-2">
            <input
              aria-label={`صدر البيت ${index + 1}`}
              value={line.sadr}
              onChange={(e) => update(index, 'sadr', e.target.value)}
              className={inputClass}
              dir="rtl"
            />
            <div className="flex gap-2">
              <input
                aria-label={`عجز البيت ${index + 1}`}
                value={line.ajuz}
                onChange={(e) => update(index, 'ajuz', e.target.value)}
                className={inputClass}
                dir="rtl"
              />
              {lines.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                  className="min-h-11 shrink-0 rounded-(--radius-control) px-3 text-sm text-ink-soft hover:text-danger"
                  aria-label={`احذف البيت ${index + 1}`}
                >
                  حذف
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {lines.length < 60 ? (
        <Button
          variant="secondary"
          onClick={() => setLines((current) => [...current, { sadr: '', ajuz: '' }])}
        >
          أضف بيتًا
        </Button>
      ) : null}
    </fieldset>
  );
}
