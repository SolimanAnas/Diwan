'use client';

import { useState, useTransition } from 'react';
import {
  deleteMyRecordings,
  grantRecordingConsent,
  revokePublicSharingConsent,
  revokeRecordingConsent,
  type VoiceActionResult,
} from '@/app/actions/voice';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/field';
import { formatCount, formatDate, formatInteger } from '@/lib/format';

const RECORDING_FORMS = {
  one: 'تسجيل واحد',
  two: 'تسجيلان',
  few: 'تسجيلات',
  many: 'تسجيلًا',
  other: 'تسجيل',
};

export function VoiceSettings({
  consentedAt,
  sharingSince,
  recordings,
  retentionDays,
}: {
  consentedAt: string | null;
  sharingSince: string | null;
  recordings: number;
  retentionDays: number;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<VoiceActionResult | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const run = (action: () => Promise<VoiceActionResult>) =>
    startTransition(async () => {
      setConfirmingDelete(false);
      setResult(await action());
    });

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-soft">
        تسجيلاتك في السجال خاصة: لا يسمعها إلا أنت ومن ساجلته، ونحذفها تلقائيًا بعد{' '}
        {formatInteger(retentionDays)} يومًا. أما تسجيلات منشوراتك فتبقى ما بقي المنشور.
      </p>
      <p data-testid="consent-status">
        {consentedAt
          ? `وافقت على التسجيل الصوتي في ${formatDate(new Date(consentedAt))}.`
          : 'لم توافق على التسجيل الصوتي (أو سحبت موافقتك). سنسألك قبل أول تسجيل.'}
      </p>
      <div className="flex flex-wrap gap-3">
        {consentedAt ? (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => run(revokeRecordingConsent)}
          >
            اسحب موافقتي
          </Button>
        ) : (
          <Button variant="secondary" disabled={pending} onClick={() => run(grantRecordingConsent)}>
            أوافق على التسجيل
          </Button>
        )}
      </div>
      <div className="space-y-3 border-t border-line pt-5">
        <p data-testid="sharing-status">
          {sharingSince
            ? 'يسمع الناس تسجيلاتك المنشورة (الإلقاءات والردود، وملخصات السجال إن اخترت ذلك).'
            : 'تسجيلاتك المنشورة خاصة بك: لا يسمعها غيرك.'}
        </p>
        {sharingSince ? (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => run(revokePublicSharingConsent)}
          >
            اجعل تسجيلاتي المنشورة خاصة
          </Button>
        ) : (
          <p className="text-sm text-ink-soft">توافق على المشاركة حين تنشر إلقاءً.</p>
        )}
      </div>
      <div className="space-y-3 border-t border-line pt-5">
        <p>
          محفوظ الآن:{' '}
          <span data-testid="recording-count">
            {recordings === 0 ? 'لا تسجيلات' : formatCount(recordings, RECORDING_FORMS)}
          </span>
        </p>
        {confirmingDelete ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">تُحذف نهائيًا، وتبقى نتائج السجالات ونصوص الأبيات.</span>
            <Button variant="danger" disabled={pending} onClick={() => run(deleteMyRecordings)}>
              نعم، احذفها
            </Button>
            <Button variant="quiet" onClick={() => setConfirmingDelete(false)}>
              تراجع
            </Button>
          </div>
        ) : (
          <Button
            variant="danger"
            disabled={pending || recordings === 0}
            onClick={() => setConfirmingDelete(true)}
          >
            احذف تسجيلاتي
          </Button>
        )}
      </div>
      {result?.message ? (
        <FormMessage tone={result.ok ? 'success' : 'error'}>{result.message}</FormMessage>
      ) : null}
    </div>
  );
}
