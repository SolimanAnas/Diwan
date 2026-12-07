'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { publishPost, type PublishState } from '@/app/actions/posts';
import { submitKeepingInput } from '@/lib/forms';
import { formatInteger } from '@/lib/format';
import { POST_RECORDING_LIMITS } from '@/lib/post-recording';
import { RECORDING_XP, RECORDING_XP_DAILY_LIMIT } from '@/lib/recording-points';
import { useHydrated } from '@/lib/use-hydrated';
import { RecitationField, type VoiceStatus } from './recitation-field';
import { FormMessage, TextAreaField } from './ui/field';
import { buttonClass } from './ui/button';

/** إضافة تسجيل: record a reading of a library poem and publish it to المجلس, for points. */
export function PoemRecordingComposer({
  poem,
  voice,
}: {
  poem: { id: string; slug: string; title: string; poetName: string | null };
  voice: VoiceStatus;
}) {
  const hydrated = useHydrated();
  const [state, action, pending] = useActionState<PublishState, FormData>(
    (previous, formData) => publishPost(previous, formData),
    { status: 'idle' },
  );

  if (state.status === 'published' && state.postId) {
    return (
      <div
        role="status"
        data-testid="recording-published"
        className="manuscript-frame space-y-3 p-6 text-center"
      >
        <h2 className="font-verse text-2xl font-bold">نُشر تسجيلك</h2>
        <p className="text-ink-soft">
          {state.xpEarned
            ? `كسبتَ +${formatInteger(state.xpEarned)} XP على هذا التسجيل.`
            : `بلغتَ الحدّ اليومي للنقاط (${formatInteger(RECORDING_XP_DAILY_LIMIT)} تسجيلات)؛ تسجيلك منشور، وتعود النقاط غدًا.`}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Link href={`/posts/${state.postId}`} className={buttonClass('primary')}>
            عرض التسجيل
          </Link>
          <Link href={`/poems/${poem.slug}`} className={buttonClass('secondary')}>
            العودة إلى القصيدة
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={submitKeepingInput(action)} className="space-y-4" noValidate>
      <input type="hidden" name="kind" value="poem" />
      <input type="hidden" name="libraryPoemId" value={poem.id} />

      <div className="rounded-(--radius-sheet) border border-line bg-paper p-4">
        <p className="text-xs text-ink-soft">تسجيل قصيدة</p>
        <p className="font-verse text-2xl font-bold">{poem.title}</p>
        {poem.poetName ? <p className="text-ink-soft">{poem.poetName}</p> : null}
      </div>

      <p className="text-sm text-ink-soft">
        اقرأ القصيدة أو مقطعًا منها (حتى {formatInteger(POST_RECORDING_LIMITS.maxSeconds)} ثانية)،
        واسمع تسجيلك، ثم انشره في «تسجيلات» المجلس. تكسب {formatInteger(RECORDING_XP)} XP لكل تسجيل
        منشور، حتى {formatInteger(RECORDING_XP_DAILY_LIMIT)} تسجيلات في اليوم.
      </p>

      <div className="flex">
        <RecitationField voice={voice} purpose="post" initiallyOpen />
      </div>

      <TextAreaField
        label="تعليق (اختياري)"
        name="caption"
        rows={2}
        maxLength={4000}
        error={state.fieldErrors?.caption}
      />

      {state.status === 'error' && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}

      <button type="submit" disabled={!hydrated || pending} className="publish-btn">
        {pending ? 'جارٍ النشر…' : 'انشر التسجيل'}
      </button>
    </form>
  );
}
