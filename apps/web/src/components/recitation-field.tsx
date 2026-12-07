'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { grantPublishingConsent } from '@/app/actions/voice';
import { formatInteger } from '@/lib/format';
import {
  POST_RECORDING_LIMITS,
  UNATTACHED_RECORDING_HOURS,
  type UploadedRecording,
} from '@/lib/post-recording';
import { AudioPlayer } from './audio-player';
import { Recorder, type UploadAnswer } from './recorder';
import { Button } from './ui/button';

export interface VoiceStatus {
  /** Consents to record and to share published recordings are in place. */
  canPublish: boolean;
  /** Speech recognition is the development mock (it hears nothing). */
  mock: boolean;
}

type Answer = UploadAnswer & Partial<UploadedRecording>;

/**
 * «أضف إلقاءك»: record the verse (or your own poem) being posted. The
 * recording is attached to the post on publish; the text and its attribution
 * are still decided from what is written above, never from the audio.
 */
export function RecitationField({
  voice,
  purpose,
  initiallyOpen = false,
  onTranscript,
}: {
  voice: VoiceStatus;
  purpose: 'post' | 'reply';
  initiallyOpen?: boolean;
  /** Called with a non-empty transcript, to fill the text if it is still empty. */
  onTranscript?: (text: string) => void;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [consented, setConsented] = useState(voice.canPublish);
  const [recording, setRecording] = useState<{ assetId: string; audioUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [granting, startGranting] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="composer-pill">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
          <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
          <path
            d="M6 11a6 6 0 0 0 12 0M12 17v4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        أضف إلقاءك بصوتك
      </button>
    );
  }

  return (
    <section
      aria-label="إلقاؤك"
      className="basis-full space-y-3 rounded-(--radius-sheet) border border-line bg-paper p-3"
      data-testid="recitation-field"
    >
      {recording ? <input type="hidden" name="audioAssetId" value={recording.assetId} /> : null}
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-medium">إلقاؤك</h3>
        <button
          type="button"
          className="min-h-11 text-sm text-ink-soft underline underline-offset-4"
          onClick={() => {
            setRecording(null);
            setOpen(false);
          }}
        >
          انشر دون تسجيل
        </button>
      </div>

      {!consented ? (
        <div className="space-y-3">
          <ul className="list-disc space-y-1 ps-5 text-sm text-ink-soft">
            <li>يسمع تسجيلَك كلُّ من يرى منشورك، ما دام منشورًا وما دمت موافقًا على المشاركة.</li>
            <li>
              يبقى التسجيل ما بقي المنشور، ويُحذف بحذفه. وتسجيل لا تنشره يُحذف بعد{' '}
              {formatInteger(UNATTACHED_RECORDING_HOURS)} ساعة.
            </li>
            <li>
              تستطيع متى شئت أن تجعل تسجيلاتك المنشورة خاصة بك، أو تحذفها، من{' '}
              <Link href="/settings#settings-voice" className="underline underline-offset-4">
                الإعدادات
              </Link>
              .
            </li>
            <li>
              {voice.mock
                ? 'التعرّف على الكلام الآن تجريبي: لا يُرسل صوتك إلى أي جهة خارجية، وتكتب نص البيت بنفسك.'
                : 'يُرسل التسجيل إلى خدمة التعرّف على الكلام لتحويله إلى نص فقط.'}
            </li>
            <li>نسبة البيت تُقرَّر من نصه المكتوب، لا من التسجيل.</li>
          </ul>
          <Button
            disabled={granting}
            onClick={() =>
              startGranting(async () => {
                const result = await grantPublishingConsent();
                if (result.ok) setConsented(true);
                else setError(result.message ?? 'تعذّر حفظ موافقتك.');
              })
            }
          >
            أوافق، لنسجّل
          </Button>
        </div>
      ) : recording ? (
        <div className="space-y-3">
          <AudioPlayer src={recording.audioUrl} label="إلقاؤك المرفق" preload="metadata" />
          <p className="text-sm text-ink-soft" data-testid="recitation-attached">
            سيُنشر هذا التسجيل مع المنشور.
          </p>
          <Button variant="secondary" onClick={() => setRecording(null)}>
            سجّل من جديد
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {voice.mock ? (
            <p className="text-sm text-ink-soft">
              التعرّف على الكلام تجريبي: لن نحوّل تسجيلك إلى نص، فاكتب البيت في الحقول أعلاه.
            </p>
          ) : null}
          <Recorder<Answer>
            endpoint="/api/recordings"
            fields={{ purpose }}
            maxSeconds={POST_RECORDING_LIMITS.maxSeconds}
            maxBytes={POST_RECORDING_LIMITS.maxBytes}
            sendLabel="أرفق التسجيل"
            onResult={(result) => {
              if (!result.ok) {
                setError(result.message ?? 'تعذّر رفع التسجيل.');
                if (result.code === 'consent_required') setConsented(false);
                return;
              }
              setError(null);
              setRecording({ assetId: result.assetId!, audioUrl: result.audioUrl! });
              if (result.transcript?.trim()) onTranscript?.(result.transcript.trim());
            }}
          />
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
