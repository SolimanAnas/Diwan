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
  });

  it('addresses the reader in their gender', () => {
    const frame = { kind: 'frame', actor: null, data: { frameKey: 'night-reader' } };
    expect(text(frame, 'female')).toBe('نلت وسامًا جديدًا: رفيق الليل — ارتديه ليزيّن صورتك');
    expect(text(frame, 'male')).toBe('نلت وسامًا جديدًا: رفيق الليل — ارتدِه ليزيّن صورتك');
  });
});
