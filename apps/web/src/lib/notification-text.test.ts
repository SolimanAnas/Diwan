import { describe, expect, it } from 'vitest';
import { describeNotification, type NotificationView } from './notification-text';

const base: NotificationView = {
  id: 'n1',
  kind: 'like',
  unread: true,
  createdAt: '2026-12-11T10:00:00.000Z',
  actor: { handle: 'layla', displayName: 'ليلى', avatarUrl: null, gender: 'female' },
  postId: 'p1',
  threadRootId: null,
  postExcerpt: 'خاطرة',
  likeCount: 1,
  duelId: 'd1',
  data: null,
};
const text = (item: Partial<NotificationView>, gender: 'male' | 'female' | null = null) =>
  describeNotification({ ...base, ...item }, { handle: 'me', gender })!
    .parts.map((part) => part.text)
    .join('');

describe('notification sentences agree in gender', () => {
  it("follows the actor's gender", () => {
    expect(text({ kind: 'like' })).toBe('أُعجبت ليلى بمنشورك «خاطرة»');
    expect(text({ kind: 'reply' })).toBe('ردّت ليلى عليك: «خاطرة»');
    expect(text({ kind: 'follow' })).toBe('بدأت ليلى متابعتك');
    expect(text({ kind: 'mention' })).toBe('ذكرتك ليلى في منشور: «خاطرة»');
    expect(text({ kind: 'duel_joined' })).toBe('قبِلت ليلى دعوتك إلى السجال، والدور عليها');

    const qays = { handle: 'qays', displayName: 'قيس', avatarUrl: null, gender: 'male' as const };
    expect(text({ kind: 'like', actor: qays, likeCount: 4 })).toBe(
      'أُعجب قيس و٣ آخرون بمنشورك «خاطرة»',
    );
    expect(text({ kind: 'duel_joined', actor: qays })).toBe(
      'قبِل قيس دعوتك إلى السجال، والدور عليه',
    );
    // Not said: masculine, as Arabic does by default.
    expect(text({ kind: 'follow', actor: { ...qays, gender: null } })).toBe('بدأ قيس متابعتك');
    expect(text({ kind: 'mention', actor: qays })).toBe('ذكرك قيس في منشور: «خاطرة»');
    expect(text({ kind: 'repost' })).toBe('أعادت ليلى نشر منشورك «خاطرة»');
    expect(text({ kind: 'repost', actor: qays })).toBe('أعاد قيس نشر منشورك «خاطرة»');
    expect(text({ kind: 'quote' })).toBe('اقتبست ليلى منشورك: «خاطرة»');
    expect(text({ kind: 'quote', actor: qays })).toBe('اقتبس قيس منشورك: «خاطرة»');
  });

  it('addresses the reader in their gender', () => {
    const frame = { kind: 'frame', actor: null, data: { frameKey: 'night-reader' } };
    expect(text(frame, 'female')).toBe('نلت وسامًا جديدًا: رفيق الليل — ارتديه ليزيّن صورتك');
    expect(text(frame, 'male')).toBe('نلت وسامًا جديدًا: رفيق الليل — ارتدِه ليزيّن صورتك');
  });

  it("words a challenge with its deadline, in the challenger's gender", () => {
    const now = new Date('2026-12-11T10:00:00.000Z');
    const open = { kind: 'duel_invite' as const, data: { expiresAt: '2026-12-11T16:00:00.000Z' } };
    const line = (item: Partial<NotificationView>) =>
      describeNotification({ ...base, ...item }, { handle: 'me', gender: null }, now)!
        .parts.map((part) => part.text)
        .join('');
    expect(line(open)).toMatch(/^تحدّتك ليلى في مساجلة — تنتهي المهلة /u);
    expect(line({ ...open, data: { expiresAt: '2026-12-11T09:00:00.000Z' } })).toBe(
      'تحدّتك ليلى في مساجلة — انتهت المهلة',
    );
    const qays = { handle: 'qays', displayName: 'قيس', avatarUrl: null, gender: 'male' as const };
    expect(line({ ...open, actor: qays })).toMatch(/^تحداك قيس في مساجلة/u);
  });

  it("announces the invitation reward, agreeing with the friend's gender", () => {
    expect(text({ kind: 'referral' })).toBe(
      'استحققت مكافأة دعوة صديق: ليلى انضمّت إلى ديوان وصارت من قرّائه',
    );
    const qays = { handle: 'qays', displayName: 'قيس', avatarUrl: null, gender: 'male' as const };
    expect(text({ kind: 'referral', actor: qays })).toBe(
      'استحققت مكافأة دعوة صديق: قيس انضم إلى ديوان وصار من قرّائه',
    );
  });

  it('speaks for the team, not a person, with the reason', () => {
    const team = { actor: null, postId: null, postExcerpt: null, duelId: null };
    expect(
      text({
        ...team,
        kind: 'moderation',
        data: { moderation: { action: 'warn', note: 'ألفاظ نابية' } },
      }),
    ).toBe('تنبيه من فريق ديوان: خالفتَ آداب المجلس.  السبب: ألفاظ نابية');
    const suspended = text({
      ...team,
      kind: 'moderation',
      data: {
        moderation: { action: 'suspend', until: '2026-12-14T10:00:00.000Z', note: 'إساءة' },
      },
    });
    expect(suspended).toContain('أوقف فريق ديوان النشر في حسابك حتى');
    expect(suspended).toContain('السبب: إساءة');
    expect(
      text({ ...team, kind: 'moderation', data: { moderation: { action: 'unsuspend' } } }),
    ).toBe('رفع فريق ديوان إيقاف النشر عن حسابك. ');
    const removed = (action: 'remove_post' | 'purge_post') =>
      text({ ...team, kind: 'moderation', data: { moderation: { action, note: 'نسخ' } } });
    expect(removed('remove_post')).toBe(
      'أزال فريق ديوان أحد منشوراتك لمخالفته آداب المجلس.  السبب: نسخ',
    );
    expect(removed('purge_post')).toBe('حذف فريق ديوان أحد منشوراتك نهائيًا.  السبب: نسخ');
    const redacted = (removedParts: ('image' | 'text')[]) =>
      describeNotification(
        {
          ...base,
          ...team,
          postId: 'p1',
          kind: 'moderation',
          data: { moderation: { action: 'redact_post', removed: removedParts } },
        },
        { handle: 'me', gender: null },
      )!;
    expect(redacted(['image']).parts[0]!.text).toBe('حذف فريق ديوان الصورة من منشورك. ');
    expect(redacted(['text']).parts[0]!.text).toBe('حذف فريق ديوان النص المرافق من منشورك. ');
    expect(redacted(['text', 'image']).parts[0]!.text).toBe(
      'حذف فريق ديوان الصورة والنص المرافق من منشورك. ',
    );
    expect(redacted(['image']).href).toBe('/posts/p1');
    // Without its data there is nothing to say.
    expect(
      describeNotification(
        { ...base, ...team, kind: 'moderation' },
        { handle: 'me', gender: null },
      ),
    ).toBeNull();
  });
});
