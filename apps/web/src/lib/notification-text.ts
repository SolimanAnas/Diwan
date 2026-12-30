import { ACHIEVEMENT_MAP } from './duels/achievements';
import { formatInteger, formatRelativeTime } from './format';
import { FRAME_MAP } from './frames';

export type Gender = 'male' | 'female' | null;

/** The reader the notifications are for: links to their profile, and how to address them. */
export interface NotificationReader {
  handle: string;
  gender: Gender;
}

/**
 * Arabic agrees with gender: the actor's for verbs and pronouns about them (أُعجبتْ ليلى،
 * والدور عليها), the reader's when addressing them (ارتديه). Unset reads as masculine.
 */
function byGender(gender: Gender, masculine: string, feminine: string): string {
  return gender === 'female' ? feminine : masculine;
}

/** A notification as sent to the browser (the notification center panel and page). */
export interface NotificationView {
  id: string;
  kind: string;
  unread: boolean;
  /** ISO time. */
  createdAt: string;
  actor: {
    handle: string;
    displayName: string;
    avatarUrl: string | null;
    gender: Gender;
  } | null;
  postId: string | null;
  threadRootId: string | null;
  postExcerpt: string | null;
  likeCount: number;
  /** Set by groupNotifications: the other readers folded into this row, newest first. */
  others?: { handle: string; displayName: string; avatarUrl: string | null }[];
  duelId: string | null;
  /** The group a group_* notification is about. */
  group?: { id: string; name: string } | null;
  data: {
    result?: string;
    achievementKey?: string;
    frameKey?: string;
    expiresAt?: string;
    moderation?: {
      action: 'warn' | 'suspend' | 'unsuspend' | 'remove_post' | 'redact_post' | 'purge_post';
      until?: string;
      note?: string;
      removed?: ('image' | 'text')[];
    };
    count?: number;
  } | null;
}

/** Within this long, the same kind of news about the same post (or new followers) shares a row. */
const GROUP_WINDOW_MS = 24 * 60 * 60 * 1000;

function groupKey(item: NotificationView): string | null {
  if (!item.actor) return null;
  if ((item.kind === 'like' || item.kind === 'repost') && item.postId) {
    return `${item.kind}:${item.postId}`;
  }
  if (item.kind === 'follow') return 'follow';
  return null;
}

/**
 * Folds likes and reposts of one post, and new followers, into one row each, so ten likes
 * read as one line with ten names behind it. Only news of the same age (read or unread)
 * and within a day of the row's newest item is folded. Keeps the newest-first order.
 */
export function groupNotifications(items: readonly NotificationView[]): NotificationView[] {
  const rows: NotificationView[] = [];
  const open = new Map<string, NotificationView>();
  for (const item of items) {
    const key = groupKey(item);
    const lead = key ? open.get(`${key}|${item.unread}`) : undefined;
    if (
      lead &&
      Date.parse(lead.createdAt) - Date.parse(item.createdAt) <= GROUP_WINDOW_MS &&
      item.actor
    ) {
      const known = new Set([lead.actor?.handle, ...(lead.others ?? []).map((o) => o.handle)]);
      if (!known.has(item.actor.handle)) {
        lead.others = [
          ...(lead.others ?? []),
          {
            handle: item.actor.handle,
            displayName: item.actor.displayName,
            avatarUrl: item.actor.avatarUrl,
          },
        ];
      }
      continue;
    }
    const row = { ...item, others: item.others ? [...item.others] : undefined };
    rows.push(row);
    if (key) open.set(`${key}|${item.unread}`, row);
  }
  return rows;
}

/** « وآخر», « وآخران» or « و٣ آخرون» after the first name. */
function andOthers(count: number): string {
  if (count <= 0) return '';
  if (count === 1) return ' وآخر';
  if (count === 2) return ' وآخران';
  return ` و${formatInteger(count)} آخرون`;
}

/** «منشور جديد», «منشوران جديدان», «٣ منشورات جديدة» or «١١ منشورًا جديدًا». */
function newPosts(count: number): string {
  if (count <= 1) return 'منشور جديد';
  if (count === 2) return 'منشوران جديدان';
  const n = formatInteger(count);
  const rest = count % 100;
  if (rest >= 3 && rest <= 10) return `${n} منشورات جديدة`;
  return `${n} منشورًا جديدًا`;
}

/** A run of text: plain, the actor's name (bold), or a quote / aside (muted). */
export interface TextPart {
  text: string;
  tone?: 'strong' | 'soft';
}

export interface NotificationLine {
  href: string;
  parts: TextPart[];
}

/**
 * The sentence and link for a notification, or null when what it points at is gone (the
 * page and the panel then leave it out).
 */
export function describeNotification(
  item: NotificationView,
  reader: NotificationReader,
  now: Date = new Date(),
): NotificationLine | null {
  const ownHandle = reader.handle;
  const g = item.actor?.gender ?? null;
  const who: TextPart | null = item.actor ? { text: item.actor.displayName, tone: 'strong' } : null;
  const quote: TextPart[] = item.postExcerpt
    ? [{ text: ` «${item.postExcerpt}»`, tone: 'soft' }]
    : [];
  const postHref = item.postId ? `/posts/${item.threadRootId ?? item.postId}` : null;

  switch (item.kind) {
    case 'reply':
      if (!who || !postHref) return null;
      return {
        href: postHref,
        parts: [{ text: byGender(g, 'ردّ ', 'ردّت ') }, who, { text: ' عليك:' }, ...quote],
      };
    case 'mention':
      if (!who || !postHref) return null;
      return {
        href: postHref,
        parts: [{ text: byGender(g, 'ذكرك ', 'ذكرتك ') }, who, { text: ' في منشور:' }, ...quote],
      };
    case 'like': {
      if (!who || !postHref) return null;
      // The count of everyone who likes it now; folded rows only add names.
      const more = andOthers(Math.max(item.others?.length ?? 0, item.likeCount - 1));
      return {
        href: postHref,
        parts: [
          { text: byGender(g, 'أُعجب ', 'أُعجبت ') },
          who,
          { text: `${more} بمنشورك` },
          ...quote,
        ],
      };
    }
    case 'repost':
      if (!who || !postHref) return null;
      return {
        href: postHref,
        parts: [
          { text: byGender(g, 'أعاد ', 'أعادت ') },
          who,
          { text: `${andOthers(item.others?.length ?? 0)} نشر منشورك` },
          ...quote,
        ],
      };
    case 'quote':
      if (!who || !postHref) return null;
      return {
        href: postHref,
        parts: [{ text: byGender(g, 'اقتبس ', 'اقتبست ') }, who, { text: ' منشورك:' }, ...quote],
      };
    case 'group_invite':
      if (!who || !item.group) return null;
      return {
        href: `/groups/${item.group.id}`,
        parts: [
          { text: byGender(g, 'دعاك ', 'دعتك ') },
          who,
          { text: ' إلى مجموعة ' },
          { text: `«${item.group.name}»`, tone: 'strong' },
        ],
      };
    case 'group_request':
      if (!who || !item.group) return null;
      return {
        href: `/groups/${item.group.id}?tab=members`,
        parts: [
          { text: byGender(g, 'طلب ', 'طلبت ') },
          who,
          { text: ' الانضمام إلى مجموعة ' },
          { text: `«${item.group.name}»`, tone: 'strong' },
        ],
      };
    case 'group_approved':
      if (!item.group) return null;
      return {
        href: `/groups/${item.group.id}`,
        parts: [
          { text: byGender(reader.gender, 'صرت عضوًا في مجموعة ', 'صرتِ عضوة في مجموعة ') },
          { text: `«${item.group.name}»`, tone: 'strong' },
          {
            text: byGender(
              reader.gender,
              ' — تستطيع الآن القراءة والنشر فيها',
              ' — تستطيعين الآن القراءة والنشر فيها',
            ),
            tone: 'soft',
          },
        ],
      };
    case 'group_opening':
      if (!item.group) return null;
      return {
        href: `/groups/${item.group.id}`,
        parts: [
          { text: 'ستُفتح مجموعة ' },
          { text: `«${item.group.name}»`, tone: 'strong' },
          { text: ' للجميع بعد يوم' },
          { text: ' — منشوراتها السابقة تبقى لأعضائها الحاليين', tone: 'soft' },
        ],
      };
    case 'group_post': {
      if (!who || !item.group) return null;
      const many = (item.data?.count ?? 1) > 1;
      if (many) {
        return {
          href: `/groups/${item.group.id}`,
          parts: [
            { text: `${newPosts(item.data?.count ?? 1)} في مجموعة ` },
            { text: `«${item.group.name}»`, tone: 'strong' },
            { text: '، آخرها من ' },
            who,
          ],
        };
      }
      if (!postHref) return null;
      return {
        href: postHref,
        parts: [
          { text: byGender(g, 'نشر ', 'نشرت ') },
          who,
          { text: ' في مجموعة ' },
          { text: `«${item.group.name}»`, tone: 'strong' },
          { text: ':' },
          ...quote,
        ],
      };
    }
    case 'follow':
      if (!who || !item.actor) return null;
      return {
        href: `/u/${item.actor.handle}`,
        parts: [
          { text: byGender(g, 'بدأ ', 'بدأت ') },
          who,
          { text: `${andOthers(item.others?.length ?? 0)} متابعتك` },
        ],
      };
    case 'moderation': {
      const m = item.data?.moderation;
      if (!m) return null;
      const note: TextPart[] = m.note ? [{ text: ` السبب: ${m.note}`, tone: 'soft' }] : [];
      const until = m.until
        ? new Intl.DateTimeFormat('ar', { dateStyle: 'long' }).format(new Date(m.until))
        : '';
      if (m.action === 'redact_post') {
        const image = m.removed?.includes('image');
        const text = m.removed?.includes('text');
        const what = image && text ? 'الصور والنص المرافق' : image ? 'الصور' : 'النص المرافق';
        return {
          href: postHref ?? '/terms',
          parts: [{ text: `حذف فريق ديوان ${what} من منشورك. `, tone: 'strong' }, ...note],
        };
      }
      const head =
        m.action === 'warn'
          ? 'تنبيه من فريق ديوان: خالفتَ آداب المجلس. '
          : m.action === 'suspend'
            ? `أوقف فريق ديوان النشر في حسابك حتى ${until}. تستطيع القراءة والتفاعل. `
            : m.action === 'remove_post'
              ? 'أزال فريق ديوان أحد منشوراتك لمخالفته آداب المجلس. '
              : m.action === 'purge_post'
                ? 'حذف فريق ديوان أحد منشوراتك نهائيًا. '
                : 'رفع فريق ديوان إيقاف النشر عن حسابك. ';
      return { href: '/terms', parts: [{ text: head, tone: 'strong' }, ...note] };
    }
    case 'referral':
      if (!who) return null;
      return {
        href: '/invite',
        parts: [
          { text: 'استحققت مكافأة دعوة صديق: ' },
          who,
          { text: byGender(g, ' انضم إلى ديوان وصار من قرّائه', ' انضمّت إلى ديوان وصارت من قرّائه') },
        ],
      };
    case 'duel_invite': {
      if (!who || !item.duelId) return null;
      const expires = item.data?.expiresAt ? new Date(item.data.expiresAt) : null;
      const left =
        expires === null
          ? []
          : expires.getTime() <= now.getTime()
            ? [{ text: ' — انتهت المهلة', tone: 'soft' as const }]
            : [
                {
                  text: ` — تنتهي المهلة ${formatRelativeTime(expires, now)}`,
                  tone: 'soft' as const,
                },
              ];
      return {
        href: `/duels/${item.duelId}`,
        parts: [{ text: byGender(g, 'تحداك ', 'تحدّتك ') }, who, { text: ' في مساجلة' }, ...left],
      };
    }
    case 'duel_joined':
      if (!who || !item.duelId) return null;
      return {
        href: `/duels/${item.duelId}`,
        parts: [
          { text: byGender(g, 'قبِل ', 'قبِلت ') },
          who,
          {
            text: byGender(g, ' دعوتك إلى السجال، والدور عليه', ' دعوتك إلى السجال، والدور عليها'),
          },
        ],
      };
    case 'duel_result': {
      if (!who || !item.duelId) return null;
      const result = item.data?.result;
      const parts: TextPart[] =
        result === 'won'
          ? [{ text: 'فزت في سجالك مع ' }, who]
          : result === 'lost'
            ? [{ text: 'انتهى سجالك مع ' }, who, { text: ' بخسارتك' }]
            : [{ text: 'انتهى سجالك مع ' }, who, { text: ' بالتعادل' }];
      return { href: `/duels/${item.duelId}`, parts };
    }
    case 'achievement': {
      const def = item.data?.achievementKey ? ACHIEVEMENT_MAP.get(item.data.achievementKey) : null;
      if (!def) return null;
      return {
        href: `/u/${ownHandle}`,
        parts: [
          { text: 'نلت إنجازًا جديدًا: ' },
          { text: def.titleAr, tone: 'strong' },
          { text: ` — ${def.descriptionAr}`, tone: 'soft' },
        ],
      };
    }
    case 'frame': {
      const frame = item.data?.frameKey ? FRAME_MAP.get(item.data.frameKey) : null;
      if (!frame) return null;
      return {
        href: '/badges',
        parts: [
          { text: 'نلت وسامًا جديدًا: ' },
          { text: frame.titleAr, tone: 'strong' },
          {
            text: byGender(reader.gender, ' — ارتدِه ليزيّن صورتك', ' — ارتديه ليزيّن صورتك'),
            tone: 'soft',
          },
        ],
      };
    }
    default:
      return null;
  }
}
