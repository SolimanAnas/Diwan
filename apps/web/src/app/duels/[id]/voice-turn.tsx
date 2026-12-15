'use client';

import { useEffect, useRef, useState } from 'react';
import { checkVerseAction, confirmVerseAction, submitVerseTextAction } from '@/app/actions/duels';
import { LibraryTextOffer } from '@/components/library-text-offer';
import { AudioPlayer } from '@/components/audio-player';
import { uploadRecording, type RecordedClip } from '@/components/recorder';
import { ThumbDock } from '@/components/thumb-dock';
import { Verse } from '@/components/verse';
import { duelSound } from '@/lib/duels/duel-sound';
import {
  MAX_RECORDING_BYTES,
  MAX_RECORDING_SECONDS,
  MAX_VERSE_CHARS,
  REASON_LABELS,
  type CurrentTurnView,
  type DuelActionResult,
  type DuelView,
  type VersePreview,
} from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';
import { holdGesture, holdProgress } from '@/lib/hold-gesture';
import type { Dictation } from '@/lib/tasmee/use-dictation';
import { useVoiceRecorder } from '@/lib/use-voice-recorder';

type Run = (action: () => Promise<DuelActionResult | void>) => void;

const ARABIC_WORD = /[؀-ۿ]{2,}/gu;
/** Fewer words than half a verse is noise the recogniser made up (a cough, a tone), not a verse. */
const MIN_HEARD_WORDS = 3;
/** A press shorter than this is a tap: recording starts locked (tap the controls to finish). */
const HOLD_MS = 450;

function looksLikeVerse(text: string): boolean {
  return (text.match(ARABIC_WORD)?.length ?? 0) >= MIN_HEARD_WORDS;
}

/** صدر and عجز on two lines (the form the text box and the server both read). */
function asLines(verse: { sadr: string; ajuz: string | null }): string {
  return [verse.sadr, verse.ajuz].filter(Boolean).join('\n');
}

function splitLines(text: string): { sadr: string; ajuz: string | null } {
  const [sadr = '', ...rest] = text.split(/\n|\*\*\*/u).map((part) => part.trim());
  const ajuz = rest.filter(Boolean).join(' ');
  return { sadr, ajuz: ajuz || null };
}

/**
 * The player's turn, voice first: hold the microphone to recite (slide left to cancel, up to
 * lock; a tap records hands-free), listen back, see the verse as the library has it, and send.
 * Nothing reaches the duel until «أرسل»: until then the player can record again or type.
 */
export function VoiceTurn({
  view,
  turn,
  run,
  pending,
  dictation,
  canRecord,
  onNeedConsent,
  startTyping,
  onConsentLost,
  intro,
}: {
  view: DuelView;
  turn: CurrentTurnView;
  run: Run;
  pending: boolean;
  dictation: Dictation;
  /** The player agreed to recording; without it the microphone asks for consent first. */
  canRecord: boolean;
  onNeedConsent: () => void;
  /** Open the text box first (the player's default on this device). */
  startTyping: boolean;
  /** The server no longer has the player's consent to record. */
  onConsentLost: () => void;
  /** How speech becomes text: shown until there is a verse, then it makes room for it. */
  intro?: React.ReactNode;
}) {
  const [clip, setClip] = useState<RecordedClip | null>(null);
  const [draft, setDraft] = useState('');
  const [heard, setHeard] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ text: string; verse: VersePreview } | null>(null);
  const [useLibraryText, setUseLibraryText] = useState(false);
  const againstBot = view.players.some((player) => player?.kind === 'library_bot');
  const [checking, setChecking] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [editing, setEditing] = useState(startTyping);
  const [note, setNote] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  // Each recording (or typed check) supersedes the answers still on their way for the last one.
  const generation = useRef(0);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const cancelOnStart = useRef(false);
  const editor = useRef<HTMLTextAreaElement | null>(null);

  // Free each recording's preview once it is replaced or the turn ends.
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );

  async function check(text: string, swapLikely = true): Promise<void> {
    const gen = generation.current;
    setUseLibraryText(false);
    setChecking(true);
    setNote(null);
    const result = await checkVerseAction(view.id, turn.number, text);
    if (gen !== generation.current) return;
    setChecking(false);
    if (!result.ok) {
      setNote(result.message);
      return;
    }
    const verse = result.preview;
    // Preserve the existing preview behavior in matches with another reader.
    if (!againstBot && swapLikely && verse.recognition === 'likely' && verse.library) {
      const library = asLines(verse.library);
      setDraft(library);
      return check(library, false);
    }
    const shown = verse.recognition === 'verified' ? asLines(verse) : text;
    setDraft(shown);
    setPreview({ text: shown, verse });
  }

  const recorder = useVoiceRecorder({
    maxSeconds: MAX_RECORDING_SECONDS,
    maxBytes: MAX_RECORDING_BYTES,
    beforeStart: () => duelSound.prepareForRecording(),
    onLiveChange: (live) => duelSound.setMicActive(live),
    onDone: (recorded) => {
      setLocked(false);
      if (!recorded) {
        dictation.discard();
        return;
      }
      generation.current += 1;
      const gen = generation.current;
      duelSound.play('micStop');
      setClip(recorded);
      setPreview(null);
      setHeard(null);
      setNote(null);
      if (!view.mockRecognizer) {
        // The server's recogniser turns it into text once sent.
        dictation.discard();
        setDraft('');
        setEditing(false);
        return;
      }
      if (!dictation.active) {
        dictation.discard();
        setEditing(true);
        return;
      }
      setEditing(false);
      setTranscribing(true);
      void dictation.transcribe(recorded.blob).then((text) => {
        if (gen !== generation.current) return;
        setTranscribing(false);
        if (!looksLikeVerse(text)) {
          setNote('لم نتبيّن البيت من التسجيل. سجّله مرة أخرى، أو اكتبه.');
          setEditing(true);
          return;
        }
        setHeard(text);
        setDraft(text);
        void check(text);
      });
    },
  });
  const live = recorder.status === 'recording' || recorder.status === 'paused';
  const busy = recorder.status !== 'idle';

  async function startRecording() {
    cancelOnStart.current = false;
    let started = false;
    try {
      started = await recorder.start();
    } finally {
      if (!started) duelSound.setMicActive(false);
    }
    if (!started) {
      setLocked(false);
      return;
    }
    if (view.mockRecognizer) dictation.begin();
    if (cancelOnStart.current) cancelRecording();
  }
  function cancelRecording() {
    setLocked(false);
    setDrag(null);
    press.current = null;
    if (recorder.status === 'starting') cancelOnStart.current = true;
    recorder.cancel();
  }
  function finishRecording() {
    setLocked(false);
    recorder.finish();
  }
  function togglePause() {
    if (recorder.status === 'paused') {
      recorder.resume();
      dictation.resume();
    } else {
      recorder.pause();
      dictation.pause();
    }
  }

  // Hold: press records, release keeps it. Slide left to cancel, up to lock. A tap (or a
  // release while the microphone is still opening) records locked, with controls to finish.
  function onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || busy || pending) return;
    if (!canRecord) {
      onNeedConsent();
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    press.current = { x: event.clientX, y: event.clientY, at: Date.now() };
    setDrag({ dx: 0, dy: 0 });
    void startRecording();
  }
  function onPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const start = press.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = start.y - event.clientY;
    const gesture = holdGesture(dx, dy, window.innerWidth);
    if (gesture === 'cancel') cancelRecording();
    else if (gesture === 'lock') {
      press.current = null;
      setDrag(null);
      setLocked(true);
    } else setDrag({ dx, dy });
  }
  function onPointerUp() {
    const start = press.current;
    press.current = null;
    setDrag(null);
    if (!start) return;
    if (Date.now() - start.at < HOLD_MS || recorder.status === 'starting') setLocked(true);
    else finishRecording();
  }
  function onKeyboardClick(event: React.MouseEvent<HTMLButtonElement>) {
    if (event.detail !== 0 || busy || pending) return; // pointer presses are handled above
    if (!canRecord) {
      onNeedConsent();
      return;
    }
    setLocked(true);
    void startRecording();
  }

  const text = draft.trim();
  const fresh = preview !== null && preview.text === draft;
  const needsText = view.mockRecognizer || !clip;
  const canSend =
    !pending &&
    !busy &&
    !transcribing &&
    !checking &&
    (clip !== null || text !== '') &&
    (!needsText || text !== '');

  function send() {
    const sentClip = clip;
    const choice =
      fresh && useLibraryText && preview.verse.canUseLibraryText ? preview.verse.library : null;
    const seenProblem = fresh ? preview.verse.problem : undefined;
    run(async () => {
      let result: DuelActionResult | undefined;
      if (sentClip) {
        try {
          result = await uploadRecording<DuelActionResult>(
            `/api/duels/${view.id}/recitation`,
            sentClip,
            { turn: String(turn.number) },
          );
        } catch {
          return { ok: false, message: 'تعذّر الإرسال. تحقق من الاتصال وأعد المحاولة.' };
        }
        if (!result.ok) {
          if (result.code === 'consent_required') onConsentLost();
          return result;
        }
      }
      if (!text) return result;
      result = await submitVerseTextAction(view.id, turn.number, text, choice?.verseId);
      if (!result.ok) return result;
      const now = result.view.turn;
      if (now?.number !== turn.number || now.phase !== 'confirming' || !now.pending) return result;
      // A rule problem the player has not seen yet waits for them on the confirm screen.
      if (now.pending.problem && now.pending.problem !== seenProblem) return result;
      return confirmVerseAction(view.id, turn.number);
    });
  }

  function openEditor() {
    setUseLibraryText(false);
    setEditing(true);
    requestAnimationFrame(() => editor.current?.focus());
  }
  function breakLine() {
    const field = editor.current;
    const at = field?.selectionStart ?? draft.length;
    const end = field?.selectionEnd ?? at;
    const next = `${draft.slice(0, at).trimEnd()}\n${draft.slice(end).trimStart()}`;
    setDraft(next);
    setPreview(null);
    requestAnimationFrame(() => {
      const caret = next.indexOf('\n', Math.max(0, at - 1)) + 1;
      field?.focus();
      field?.setSelectionRange(caret, caret);
    });
  }
  function checkTyped() {
    if (!text) return;
    generation.current += 1;
    setEditing(false);
    void check(draft);
  }

  const shown = splitLines(draft);
  const progress = drag ? holdProgress(drag.dx, drag.dy, window.innerWidth) : null;

  return (
    <div className="space-y-3" data-testid="voice-turn">
      {!clip && !text && !editing ? intro : null}
      {transcribing ? (
        <p role="status" className="text-sm text-ink-soft" data-testid="transcribing">
          نحوّل تسجيلك إلى نص…
        </p>
      ) : null}
      {checking ? (
        <p role="status" className="text-sm text-ink-soft">
          نبحث عنه في المكتبة…
        </p>
      ) : null}

      {!editing && text && !checking && !transcribing ? (
        <figure className="verse-preview space-y-2" data-testid="verse-preview">
          <Verse sadr={shown.sadr} ajuz={shown.ajuz} />
          <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            {fresh && preview.verse.recognition === 'verified' ? (
              <span className="library-badge" data-testid="library-badge">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
                  <path
                    d="m5 12.5 4.5 4.5L19 7.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                النص من المكتبة
                {preview.verse.library?.poetName ? ` · ${preview.verse.library.poetName}` : ''}
              </span>
            ) : fresh && preview.verse.recognition === 'likely' ? (
              <span className="text-ink-soft">وجدنا بيتًا قريبًا في المكتبة.</span>
            ) : fresh ? (
              <span className="text-ink-soft">لم نجده في المكتبة، فيحكم فيه خصمك.</span>
            ) : null}
            {heard && heard !== draft ? (
              <button
                type="button"
                onClick={() => {
                  setDraft(heard);
                  generation.current += 1;
                  void check(heard, false);
                }}
                className="min-h-9 text-ink-soft underline underline-offset-4"
              >
                استعمل ما سمعناه
              </button>
            ) : null}
          </figcaption>
          {fresh && preview.verse.canUseLibraryText && preview.verse.library ? (
            <LibraryTextOffer
              verse={preview.verse.library}
              selected={useLibraryText}
              disabled={pending}
              onChoose={() => setUseLibraryText((selected) => !selected)}
            />
          ) : null}
          {fresh && preview.verse.problem ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {REASON_LABELS[preview.verse.problem]}. إن أرسلته هكذا يُحتسب عليك خطأ.
            </p>
          ) : null}
        </figure>
      ) : null}

      {editing ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            checkTyped();
          }}
        >
          <label className="block space-y-1.5">
            <span className="block text-sm font-medium">نص البيت</span>
            <textarea
              ref={editor}
              value={draft}
              onChange={(event) => {
                generation.current += 1;
                setChecking(false);
                setDraft(event.target.value);
                setPreview(null);
              }}
              rows={2}
              maxLength={MAX_VERSE_CHARS}
              dir="rtl"
              placeholder="الصدر، ثم العجز في سطر جديد"
              className="block w-full rounded-(--radius-control) border border-line bg-surface px-4 py-2.5 font-verse text-xl leading-loose hover:border-ink-soft focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-gilt/45 focus-visible:outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={breakLine} className="verse-chip">
              ↵ عجز
            </button>
            <button type="submit" className="verse-chip" disabled={!text}>
              تحقّق من النص
            </button>
          </div>
        </form>
      ) : null}

      {clip && !busy ? (
        <AudioPlayer src={clip.url} label="استمع إلى تسجيلك" preload="metadata" />
      ) : null}

      {note ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {note}
        </p>
      ) : null}
      {recorder.problem ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {recorder.problem}
        </p>
      ) : null}

      <ThumbDock className="voice-dock">
        {live ? (
          <div className="mb-2 flex items-center gap-3 px-1" data-testid="recording-meter">
            <span
              aria-hidden="true"
              className={`size-2.5 shrink-0 rounded-full bg-danger ${recorder.status === 'recording' ? 'animate-pulse' : 'opacity-40'}`}
            />
            <span className="shrink-0 tabular-nums text-sm" aria-live="off">
              {formatInteger(Math.floor(recorder.elapsed))} / {formatInteger(MAX_RECORDING_SECONDS)}{' '}
              ث
            </span>
            <span className="voice-wave" aria-hidden="true">
              {Array.from({ length: 36 }, (_, index) => {
                const level = recorder.levels[recorder.levels.length - 36 + index] ?? 0;
                return <span key={index} style={{ height: `${Math.max(8, level * 100)}%` }} />;
              })}
            </span>
            <span role="status" className="sr-only">
              {recorder.status === 'paused' ? 'التسجيل متوقف مؤقتًا' : 'يجري التسجيل'}
            </span>
          </div>
        ) : null}

        {live && locked ? (
          <div className="voice-bar">
            <button
              type="button"
              onClick={finishRecording}
              className="voice-side voice-side-primary"
              aria-label="أنهِ التسجيل"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
                <path
                  d="m5 12.5 4.5 4.5L19 7.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              أنهِ
            </button>
            <button
              type="button"
              onClick={togglePause}
              disabled={!recorder.canPause}
              className="voice-mic"
              aria-label={recorder.status === 'paused' ? 'تابِع التسجيل' : 'أوقف مؤقتًا'}
            >
              {recorder.status === 'paused' ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-8">
                  <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                  <path
                    d="M6 11a6 6 0 0 0 12 0M12 17v4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-8">
                  <rect x="6.5" y="5" width="3.5" height="14" rx="1.2" fill="currentColor" />
                  <rect x="14" y="5" width="3.5" height="14" rx="1.2" fill="currentColor" />
                </svg>
              )}
              <span className="text-xs">
                {recorder.status === 'paused' ? 'تابِع' : 'إيقاف مؤقت'}
              </span>
            </button>
            <button
              type="button"
              onClick={cancelRecording}
              className="voice-side"
              aria-label="ألغِ التسجيل"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
                <path
                  d="M5 7h14M10 7V5h4v2m-7 0 1 12h8l1-12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              ألغِ
            </button>
          </div>
        ) : (
          <div className="voice-bar">
            {live ? (
              <span className="voice-hint" aria-hidden="true">
                ثبّت أو اسحب ↑ للقفل
              </span>
            ) : (
              <button
                type="button"
                onClick={send}
                disabled={!canSend}
                className="voice-side voice-side-primary"
                data-testid="voice-send"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 -scale-x-100">
                  <path
                    d="M4 12 20 4l-4 16-4-7-8-1Zm8 1 8-9"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                </svg>
                {pending ? 'نرسل…' : fresh && preview.verse.problem ? 'أرسل رغم ذلك' : 'أرسل'}
              </button>
            )}
            <div className="relative flex justify-center">
              {live && !locked ? (
                <span
                  className="voice-lock"
                  aria-hidden="true"
                  style={{ opacity: 0.55 + (progress?.lock ?? 0) * 0.45 }}
                >
                  <svg viewBox="0 0 24 24" className="size-4">
                    <rect x="6" y="11" width="12" height="9" rx="2" fill="currentColor" />
                    <path
                      d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                  </svg>
                  <span>↑</span>
                </span>
              ) : null}
              <button
                type="button"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onClick={onKeyboardClick}
                onContextMenu={(event) => event.preventDefault()}
                disabled={pending}
                data-testid="hold-to-record"
                data-state={live ? 'recording' : 'idle'}
                className="voice-mic touch-none select-none"
                style={
                  drag
                    ? {
                        transform: `translate(${Math.min(0, drag.dx)}px, ${-Math.max(0, Math.min(drag.dy, 80))}px)`,
                      }
                    : undefined
                }
                aria-label={live ? 'أوقف التسجيل' : 'سجّل بيتك'}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-8">
                  <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                  <path
                    d="M6 11a6 6 0 0 0 12 0M12 17v4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-xs leading-tight">
                  {recorder.status === 'starting'
                    ? 'نفتح الميكروفون…'
                    : live
                      ? 'أفلِت للإنهاء'
                      : clip
                        ? 'سجّل من جديد'
                        : 'اضغط مطوّلًا'}
                </span>
              </button>
            </div>
            {live ? (
              <span
                className="voice-hint"
                aria-hidden="true"
                style={{ opacity: 0.55 + (progress?.cancel ?? 0) * 0.45 }}
              >
                ‹ اسحب للإلغاء
              </span>
            ) : (
              <button
                type="button"
                onClick={editing ? () => setEditing(false) : openEditor}
                disabled={busy}
                className="voice-side"
                aria-expanded={editing}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
                  <rect
                    x="3"
                    y="6"
                    width="18"
                    height="12"
                    rx="2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M7 10h.01M10 10h.01M13 10h.01M16 10h.01M8 14h8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                {editing ? 'أخفِ الكتابة' : text ? 'عدّل النص' : 'اكتب بدلًا'}
              </button>
            )}
          </div>
        )}
      </ThumbDock>
    </div>
  );
}
