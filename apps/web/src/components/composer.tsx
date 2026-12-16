'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useActionState,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from 'react';
import { splitVerse } from '@workspace/arabic';
import { checkAttribution, publishPost, type PublishState } from '@/app/actions/posts';
import type { AttributionSuggestion, SuggestedVerse } from '@/lib/attribution';
import { clearDraft, type Draft, draftFromForm, loadDraft, saveDraft } from '@/lib/drafts';
import { submitKeepingInput } from '@/lib/forms';
import { useHydrated } from '@/lib/use-hydrated';
import { FormattedTextarea } from './formatted-textarea';
import { ImageField } from './image-field';
import { RecitationField, type VoiceStatus } from './recitation-field';
import { VerifiedSeal } from './trust-marks';
import { FormMessage, TextField } from './ui/field';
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
  /** Publish into this group (the reader is a member). */
  group?: { id: string; name: string };
  initialKind?: Kind;
  /** Recording is offered when this is given (signed-in readers). */
  voice?: VoiceStatus | null;
  /** Open the recording panel straight away (e.g. «انشر إلقاءً»). */
  recite?: boolean;
}

// A thought first: most readers are not poets.
const KINDS: { value: Kind; label: string }[] = [
  { value: 'thought', label: 'خاطرة' },
  { value: 'verse', label: 'بيت' },
  { value: 'original', label: 'من نظمي' },
];

/** A line of poetry written on the manuscript: Amiri, centred, no box of its own. */
const lineInputClass =
  'block w-full bg-transparent px-3 py-1.5 text-center font-verse text-2xl leading-[1.9] text-ink outline-none placeholder:font-sans placeholder:text-sm placeholder:text-ink-soft/70 focus:bg-surface/50';

export function Composer({
  libraryVerse,
  replyTo,
  group,
  initialKind = 'verse',
  voice,
  recite = false,
}: ComposerProps) {
  const router = useRouter();
  const hydrated = useHydrated();
  const fieldId = useId();
  const [kind, setKind] = useState<Kind>(libraryVerse ? 'verse' : initialKind);
  const [useLibraryVerse, setUseLibraryVerse] = useState(Boolean(libraryVerse));
  const [formKey, setFormKey] = useState(0);
  const [extrasOpen, setExtrasOpen] = useState(false);
  // Text heard in a recording, offered to empty verse fields (never over typed text).
  const [prefill, setPrefill] = useState<{ sadr: string; ajuz: string; n: number } | null>(null);
  const typed = useRef(false);
  // The unfinished post kept on this device for this place (none on a library verse's page).
  const draftScope = libraryVerse
    ? null
    : replyTo
      ? `reply:${replyTo.id}`
      : group
        ? `group:${group.id}`
        : 'post';
  const formRef = useRef<HTMLFormElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [restored, setRestored] = useState<Draft | null>(null);
  useEffect(() => {
    if (!draftScope) return;
    const draft = loadDraft(draftScope);
    if (!draft) return;
    // Offered back once, after hydration: the server never sees what is kept here.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage
    setRestored(draft);
    setKind(draft.kind);
    setFormKey((key) => key + 1);
  }, [draftScope]);
  // Typing is saved after a short pause. A save still waiting is written at once when the
  // page is hidden, reloaded or closed, or when the composer goes away, so the last edit
  // is never lost to the pause.
  const flushDraft = useCallback(() => {
    if (!saveTimer.current) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (draftScope && formRef.current) saveDraft(draftScope, draftFromForm(formRef.current));
  }, [draftScope]);
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flushDraft();
    };
    window.addEventListener('pagehide', flushDraft);
    window.addEventListener('beforeunload', flushDraft);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flushDraft);
      window.removeEventListener('beforeunload', flushDraft);
      document.removeEventListener('visibilitychange', onHidden);
      flushDraft();
    };
  }, [flushDraft]);
  function keepDraft() {
    if (!draftScope) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      if (formRef.current) saveDraft(draftScope, draftFromForm(formRef.current));
    }, 500);
  }
  function startOver() {
    if (draftScope) clearDraft(draftScope);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    setRestored(null);
    setKind(initialKind);
    setFormKey((key) => key + 1);
  }
  // Navigation after publishing happens inside the action, not in an effect.
  const [state, action, pending] = useActionState<PublishState, FormData>(
    async (previous, formData) => {
      const result = await publishPost(previous, formData);
      if (result.status === 'published' && result.postId) {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = null;
        if (draftScope) clearDraft(draftScope);
        setRestored(null);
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
      ref={formRef}
      method="post"
      onSubmit={submitKeepingInput(action)}
      onInput={keepDraft}
      onChange={keepDraft}
      className="space-y-3"
      noValidate
    >
      <input type="hidden" name="kind" value={kind} />
      {replyTo ? <input type="hidden" name="replyToId" value={replyTo.id} /> : null}
      {group && !replyTo ? <input type="hidden" name="groupId" value={group.id} /> : null}
      {group && !replyTo ? (
        <p className="text-center text-sm text-ink-soft" data-testid="composer-group">
          سينشر في مجموعة «{group.name}»
        </p>
      ) : null}

      {restored ? (
        <p
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-selected/60 px-3 py-2 text-sm text-ink-soft"
          data-testid="draft-restored"
        >
          أعدنا ما كتبته ولم تنشره بعد.
          <button
            type="button"
            onClick={startOver}
            className="min-h-8 rounded-full px-2 font-medium text-rubric hover:underline"
          >
            ابدأ من جديد
          </button>
        </p>
      ) : null}

      <fieldset>
        <legend className="sr-only">نوع المنشور</legend>
        <div className="grid grid-cols-4 rounded-full border border-line bg-surface p-1">
          {KINDS.map((option) => (
            <label
              key={option.value}
              className="relative flex min-h-10 cursor-pointer items-center justify-center rounded-full text-sm text-ink-soft transition-colors has-[:checked]:bg-action has-[:checked]:font-semibold has-[:checked]:text-on-action has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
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
          {!replyTo ? (
            <Link
              href="/compose/poll"
              className="flex min-h-10 items-center justify-center rounded-full text-sm text-ink-soft transition-colors hover:text-ink"
            >
              استطلاع
            </Link>
          ) : null}
        </div>
      </fieldset>

      {kind === 'verse' ? (
        libraryVerse && useLibraryVerse ? (
          <LibraryVerse verse={libraryVerse} onTypeInstead={() => setUseLibraryVerse(false)} />
        ) : (
          <VerseFields
            key={prefill?.n ?? 0}
            initialSadr={prefill?.sadr ?? restored?.lines[0]?.sadr ?? ''}
            initialAjuz={prefill?.ajuz ?? restored?.lines[0]?.ajuz ?? ''}
            initialPoet={restored?.claimedPoet ?? ''}
            onTyped={() => (typed.current = true)}
          />
        )
      ) : null}
      {kind === 'original' ? (
        <OriginalFields initialLines={restored?.kind === 'original' ? restored.lines : undefined} />
      ) : null}
      {kind === 'thought' ? (
        <div>
          <div className="manuscript-surface block">
            <label htmlFor={`${fieldId}-body`} className="sr-only">
              خاطرتك
            </label>
            <FormattedTextarea
              id={`${fieldId}-body`}
              name="body"
              defaultValue={restored?.body ?? ''}
              rows={5}
              maxLength={4000}
              placeholder="فكرة أدبية، أو قراءة في بيت، أو سؤال لأهل المجلس"
              toolbarClassName="px-3 pt-2"
              className="block min-h-36 w-full resize-none bg-transparent px-4 py-3 text-lg leading-8 text-ink outline-none placeholder:text-ink-soft/70"
            />
          </div>
          {state.fieldErrors?.body ? (
            <p role="alert" className="mt-1 text-sm text-danger">
              {state.fieldErrors.body}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setExtrasOpen((open) => !open)}
          aria-expanded={extrasOpen}
          className="composer-pill"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5 fill-none stroke-current"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d={extrasOpen ? 'M8 12h8' : 'M12 8v8M8 12h8'} />
          </svg>
          إضافات اختيارية
        </button>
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
      </div>

      {/* Kept in the page when folded, so a picture chosen early is not lost. */}
      <div className={`space-y-3 ${extrasOpen ? '' : 'hidden'}`}>
        {kind !== 'thought' ? (
          <div className="space-y-1.5">
            <label htmlFor={`${fieldId}-caption`} className="text-sm font-medium">
              تعليق (اختياري)
            </label>
            <FormattedTextarea
              id={`${fieldId}-caption`}
              name="caption"
              defaultValue={restored?.caption ?? ''}
              rows={2}
              maxLength={4000}
              toolbarClassName="mb-1.5"
              className="block min-h-28 w-full rounded-(--radius-control) border border-line bg-surface px-3 py-2 text-base leading-8 text-ink hover:border-ink-soft"
            />
            {state.fieldErrors?.caption ? (
              <p role="alert" className="text-sm text-danger">
                {state.fieldErrors.caption}
              </p>
            ) : null}
          </div>
        ) : null}
        <ImageField onPicked={() => setExtrasOpen(true)} />
      </div>

      {state.status === 'error' && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}

      <button type="submit" disabled={!hydrated || pending} className="publish-btn">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-5 fill-none stroke-current"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 4c-7 0-12 4-13 11l-1.5 4.5M20 4c0 6-4 10-11 11M20 4l-5 5" />
        </svg>
        {pending ? 'جارٍ النشر…' : replyTo ? 'انشر الرد' : 'انشر'}
      </button>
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
  initialPoet = '',
  onTyped,
}: {
  initialSadr?: string;
  initialAjuz?: string;
  initialPoet?: string;
  onTyped?: () => void;
}) {
  const [sadr, setSadr] = useState(initialSadr);
  const [ajuz, setAjuz] = useState(initialAjuz);
  const [suggestion, setSuggestion] = useState<AttributionSuggestion | null>(null);
  const [checking, startChecking] = useTransition();
  const [confirmed, setConfirmed] = useState<string>('');
  const request = useRef(0);
  const sadrRef = useRef<HTMLInputElement>(null);
  const ajuzRef = useRef<HTMLInputElement>(null);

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
    <div className="space-y-2.5">
      <input type="hidden" name="lines" value={JSON.stringify([{ sadr, ajuz: ajuz || null }])} />
      <input type="hidden" name="confirmedVerseId" value={confirmed} />
      <div className="verse-editor">
        <span className="verse-editor-tag" style={{ top: '13%' }}>
          الصدر
        </span>
        <input
          ref={sadrRef}
          aria-label="صدر البيت"
          placeholder="اكتب صدر البيت…"
          value={sadr}
          onChange={(e) => {
            onTyped?.();
            setSadr(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              ajuzRef.current?.focus();
            }
          }}
          enterKeyHint="next"
          autoComplete="off"
          spellCheck={false}
          lang="ar"
          className="verse-editor-line is-sadr"
          dir="rtl"
        />
        <span className="verse-editor-divider" aria-hidden="true" />
        <span className="verse-editor-tag" style={{ top: '58%' }}>
          العجز
        </span>
        <input
          ref={ajuzRef}
          aria-label="عجز البيت"
          placeholder="اكتب عجز البيت…"
          value={ajuz}
          onChange={(e) => {
            onTyped?.();
            setAjuz(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          enterKeyHint="done"
          autoComplete="off"
          spellCheck={false}
          lang="ar"
          className="verse-editor-line is-ajuz"
          dir="rtl"
        />
      </div>

      <div
        aria-live="polite"
        className="rounded-(--radius-sheet) border border-line bg-paper px-3 py-2.5 text-sm"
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
            {!confirmed ? <ClaimedPoetField defaultValue={initialPoet} /> : null}
          </fieldset>
        ) : (
          <div className="space-y-3">
            <p>لم نتحقّق من نسبة البيت. يمكنك نشره بوسم «غير موثّق».</p>
            <ClaimedPoetField defaultValue={initialPoet} />
          </div>
        )}
      </div>
    </div>
  );
}

function ClaimedPoetField({ defaultValue = '' }: { defaultValue?: string }) {
  return (
    <TextField
      defaultValue={defaultValue}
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

function OriginalFields({ initialLines }: { initialLines?: { sadr: string; ajuz: string }[] }) {
  const [lines, setLines] = useState(
    initialLines?.length ? initialLines : [{ sadr: '', ajuz: '' }],
  );
  const update = (index: number, field: 'sadr' | 'ajuz', value: string) =>
    setLines((current) =>
      current.map((line, i) => (i === index ? { ...line, [field]: value } : line)),
    );

  return (
    <fieldset className="space-y-2">
      <legend className="sr-only">أبياتك</legend>
      <input
        type="hidden"
        name="lines"
        value={JSON.stringify(lines.map((line) => ({ sadr: line.sadr, ajuz: line.ajuz || null })))}
      />
      <ol className="manuscript-surface divide-y divide-accent/25 px-2 py-1">
        {lines.map((line, index) => (
          <li key={index} className="relative py-1">
            <input
              aria-label={`صدر البيت ${index + 1}`}
              placeholder={index === 0 ? 'صدر البيت…' : undefined}
              value={line.sadr}
              onChange={(e) => update(index, 'sadr', e.target.value)}
              className={lineInputClass}
              dir="rtl"
            />
            <input
              aria-label={`عجز البيت ${index + 1}`}
              placeholder={index === 0 ? 'عجز البيت… (يُترك فارغًا لشعر التفعيلة)' : undefined}
              value={line.ajuz}
              onChange={(e) => update(index, 'ajuz', e.target.value)}
              className={lineInputClass}
              dir="rtl"
            />
            {lines.length > 1 ? (
              <button
                type="button"
                onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                className="absolute start-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-ink-soft hover:text-danger"
                aria-label={`احذف البيت ${index + 1}`}
              >
                <svg
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  className="size-3.5 fill-none stroke-current"
                >
                  <path d="M3 3l10 10M13 3L3 13" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            ) : null}
          </li>
        ))}
      </ol>
      {lines.length < 60 ? (
        <button
          type="button"
          onClick={() => setLines((current) => [...current, { sadr: '', ajuz: '' }])}
          className="composer-pill"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5 fill-none stroke-current"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M12 6v12M6 12h12" />
          </svg>
          أضف بيتًا
        </button>
      ) : null}
    </fieldset>
  );
}
