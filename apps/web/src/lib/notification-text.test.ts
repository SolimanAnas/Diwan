import { describe, expect, it } from 'vitest';
import {
  describeNotification,
  groupNotifications,
  type NotificationView,
} from './notification-text';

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
    expect(
      text({
        ...team,
        kind: 'moderation',
        data: { moderation: { action: 'remove_post', note: 'إساءة' } },
      }),
    ).toBe('أزال فريق ديوان أحد منشوراتك لمخالفته آداب المجلس.  السبب: إساءة');
    expect(
      text({ ...team, kind: 'moderation', data: { moderation: { action: 'purge_post' } } }),
    ).toBe('حذف فريق ديوان أحد منشوراتك نهائيًا. ');
    const redacted = describeNotification(
      {
        ...base,
        ...team,
        postId: 'p9',
        kind: 'moderation',
        data: { moderation: { action: 'redact_post', removed: ['image'], note: 'صورة شخص' } },
      },
      { handle: 'me', gender: null },
    )!;
    expect(redacted.href).toBe('/posts/p9');
    expect(redacted.parts.map((part) => part.text).join('')).toBe(
      'حذف فريق ديوان الصور من منشورك.  السبب: صورة شخص',
    );
    // Without its data there is nothing to say.
    expect(
      describeNotification(
        { ...base, ...team, kind: 'moderation' },
        { handle: 'me', gender: null },
      ),
    ).toBeNull();
  });
});

describe('group notifications', () => {
  const group = { id: 'g1', name: 'حلقة المتنبي' };

  it('names the group and links to it', () => {
    expect(text({ kind: 'group_invite', group })).toBe('دعتك ليلى إلى مجموعة «حلقة المتنبي»');
    expect(text({ kind: 'group_request', group })).toBe(
      'طلبت ليلى الانضمام إلى مجموعة «حلقة المتنبي»',
    );
    expect(text({ kind: 'group_approved', group, actor: null }, 'female')).toBe(
      'صرتِ عضوة في مجموعة «حلقة المتنبي» — تستطيعين الآن القراءة والنشر فيها',
    );
    const request = describeNotification(
      { ...base, kind: 'group_request', group },
      { handle: 'me', gender: null },
    );
    expect(request?.href).toBe('/groups/g1?tab=members');
  });

  it('tells of one new post with its opening, and of several with a count', () => {
    expect(text({ kind: 'group_opening', group, actor: null })).toContain(
      'ستُفتح مجموعة «حلقة المتنبي» للجميع بعد يوم',
    );
    expect(text({ kind: 'group_post', group })).toBe('نشرت ليلى في مجموعة «حلقة المتنبي»: «خاطرة»');
    const one = describeNotification(
      { ...base, kind: 'group_post', group },
      { handle: 'me', gender: null },
    );
    expect(one?.href).toBe('/posts/p1');
    expect(text({ kind: 'group_post', group, data: { count: 2 } })).toBe(
      'منشوران جديدان في مجموعة «حلقة المتنبي»، آخرها من ليلى',
    );
    expect(text({ kind: 'group_post', group, data: { count: 4 } })).toBe(
      '٤ منشورات جديدة في مجموعة «حلقة المتنبي»، آخرها من ليلى',
    );
    expect(text({ kind: 'group_post', group, data: { count: 12 } })).toBe(
      '١٢ منشورًا جديدًا في مجموعة «حلقة المتنبي»، آخرها من ليلى',
    );
    const many = describeNotification(
      { ...base, kind: 'group_post', group, data: { count: 3 } },
      { handle: 'me', gender: null },
    );
    expect(many?.href).toBe('/groups/g1');
  });

  it('leaves out a group notification whose group is gone', () => {
    expect(
      describeNotification(
        { ...base, kind: 'group_invite', group: null },
        { handle: 'me', gender: null },
      ),
    ).toBeNull();
  });
});

describe('groupNotifications', () => {
  const at = (hoursAgo: number) =>
    new Date(Date.UTC(2026, 11, 16, 12) - hoursAgo * 3_600_000).toISOString();
  const person = (handle: string) => ({
    handle,
    displayName: handle,
    avatarUrl: null,
    gender: null,
  });
  const item = (
    id: string,
    kind: string,
    handle: string,
    hoursAgo: number,
    extra: Partial<NotificationView> = {},
  ): NotificationView => ({
    id,
    kind,
    unread: true,
    createdAt: at(hoursAgo),
    actor: person(handle),
    postId: 'p1',
    threadRootId: null,
    postExcerpt: 'خاطرة',
    likeCount: 1,
    duelId: null,
    data: null,
    ...extra,
  });

  it('folds new followers and reposts of one post into one row each, newest first', () => {
    const rows = groupNotifications([
      item('1', 'follow', 'salma', 0, { postId: null }),
      item('2', 'repost', 'qays', 1),
      item('3', 'follow', 'omar', 2, { postId: null }),
      item('4', 'repost', 'laila', 3),
      item('5', 'reply', 'laila', 4),
      item('6', 'follow', 'salma', 5, { postId: null }),
    ]);
    expect(rows.map((row) => row.id)).toEqual(['1', '2', '5']);
    expect(rows[0]!.others?.map((o) => o.handle)).toEqual(['omar']);
    expect(rows[1]!.others?.map((o) => o.handle)).toEqual(['laila']);
    expect(text(rows[0]!)).toBe('بدأ salma وآخر متابعتك');
    expect(text(rows[1]!)).toBe('أعاد qays وآخر نشر منشورك «خاطرة»');
  });

  it('keeps read and unread apart, and news more than a day apart', () => {
    const rows = groupNotifications([
      item('1', 'repost', 'qays', 0),
      item('2', 'repost', 'laila', 1, { unread: false }),
      item('3', 'repost', 'omar', 30),
      item('4', 'repost', 'zaid', 2, { postId: 'p2' }),
    ]);
    expect(rows.map((row) => row.id)).toEqual(['1', '2', '3', '4']);
    expect(rows.every((row) => !row.others)).toBe(true);
  });
});
