'use server';

import { schema } from '@workspace/db';
import { and, count, eq, gt } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import {
  TAKEDOWNS_PER_EMAIL_PER_DAY,
  TAKEDOWNS_PER_HOUR,
  takedownSchema,
} from '@/lib/takedown-rules';

type Field =
  | 'claimantName'
  | 'claimantEmail'
  | 'claimantRelationship'
  | 'workDescription'
  | 'targetUrls'
  | 'goodFaith';

export interface TakedownState {
  status: 'idle' | 'sent' | 'error';
  message?: string;
  fieldErrors?: Partial<Record<Field, string>>;
}

const FIELDS: readonly Field[] = [
  'claimantName',
  'claimantEmail',
  'claimantRelationship',
  'workDescription',
  'targetUrls',
  'goodFaith',
];

/**
 * A copyright takedown request. No account needed; rate-limited per email
 * address and, because anyone can name any address, for everyone per hour.
 */
export async function submitTakedown(
  _previous: TakedownState,
  formData: FormData,
): Promise<TakedownState> {
  // Honeypot: real people never see or fill this field.
  if (String(formData.get('website') ?? '') !== '') {
    return { status: 'sent' };
  }

  const parsed = takedownSchema.safeParse({
    claimantName: String(formData.get('claimantName') ?? ''),
    claimantEmail: String(formData.get('claimantEmail') ?? '')
      .trim()
      .toLowerCase(),
    claimantRelationship: formData.get('claimantRelationship') ?? '',
    workDescription: String(formData.get('workDescription') ?? ''),
    targetUrls: String(formData.get('targetUrls') ?? ''),
    goodFaith: formData.get('goodFaith') ?? '',
  });
  if (!parsed.success) {
    const fieldErrors: TakedownState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as Field;
      if (FIELDS.includes(field) && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { status: 'error', fieldErrors };
  }
  const input = parsed.data;

  const db = getDb();
  const { takedownRequests, auditEvents } = schema;
  const [lastHour] = await db
    .select({ value: count() })
    .from(takedownRequests)
    .where(gt(takedownRequests.createdAt, new Date(Date.now() - 3_600_000)));
  if ((lastHour?.value ?? 0) >= TAKEDOWNS_PER_HOUR) {
    return {
      status: 'error',
      message: 'وصلتنا طلبات كثيرة في الساعة الأخيرة. أعد الإرسال بعد قليل.',
    };
  }
  const [recent] = await db
    .select({ value: count() })
    .from(takedownRequests)
    .where(
      and(
        eq(takedownRequests.claimantEmail, input.claimantEmail),
        gt(takedownRequests.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
  if ((recent?.value ?? 0) >= TAKEDOWNS_PER_EMAIL_PER_DAY) {
    return {
      status: 'error',
      message: 'وصلتنا طلبات كثيرة من هذا البريد اليوم. سنراجع ما وصل، ويمكنك الإرسال غدًا.',
    };
  }

  await db.transaction(async (tx) => {
    const [request] = await tx
      .insert(takedownRequests)
      .values({
        claimantName: input.claimantName,
        claimantEmail: input.claimantEmail,
        claimantRelationship: input.claimantRelationship,
        workDescription: input.workDescription,
        targetUrls: input.targetUrls,
        goodFaithStatement: true,
      })
      .returning({ id: takedownRequests.id });
    // No personal data in the audit log: the request row holds it.
    await tx.insert(auditEvents).values({
      action: 'takedown.received',
      targetType: 'takedown_request',
      targetId: request!.id,
      metadata: { urls: input.targetUrls.length },
    });
  });

  return { status: 'sent' };
}
