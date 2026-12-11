import { ACHIEVEMENT_MAP } from './duels/achievements';
import { formatInteger } from './format';
import { FRAME_MAP } from './frames';

/** A notification as sent to the browser (the notification center panel and page). */
export interface NotificationView {
  id: string;
  kind: string;
  unread: boolean;
  /** ISO time. */
  createdAt: string;
  actor: { handle: string; displayName: string; avatarUrl: string | null } | null;
  postId: string | null;
  threadRootId: string | null;
  postExcerpt: string | null;
  likeCount: number;
  duelId: string | null;
  data: { result?: string; achievementKey?: string; frameKey?: string } | null;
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
  ownHandle: string,
): NotificationLine | null {
  const who: TextPart | null = item.actor ? { text: item.actor.displayName, tone: 'strong' } : null;
  const quote: TextPart[] = item.postExcerpt
    ? [{ text: ` «${item.postExcerpt}»`, tone: 'soft' }]
    : [];
  const postHref = item.postId ? `/posts/${item.threadRootId ?? item.postId}` : null;

  switch (item.kind) {
    case 'reply':
      if (!who || !postHref) return null;
      return { href: postHref, parts: [{ text: 'ردّ ' }, who, { text: ' عليك:' }, ...quote] };
    case 'like': {
      if (!who || !postHref) return null;
      const others = Math.max(0, item.likeCount - 1);
      const more = others > 0 ? ` و${formatInteger(others)} ${others === 1 ? 'آخر' : 'آخرون'}` : '';
      return {
        href: postHref,
        parts: [{ text: 'أُعجب ' }, who, { text: `${more} بمنشورك` }, ...quote],
      };
    }
    case 'follow':
      if (!who || !item.actor) return null;
      return {
        href: `/u/${item.actor.handle}`,
        parts: [{ text: 'بدأ ' }, who, { text: ' متابعتك' }],
      };
    case 'duel_joined':
      if (!who || !item.duelId) return null;
      return {
        href: `/duels/${item.duelId}`,
        parts: [{ text: 'قبِل ' }, who, { text: ' دعوتك إلى السجال، والدور عليه' }],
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
          { text: ' — ارتدِه ليزيّن صورتك', tone: 'soft' },
        ],
      };
    }
    default:
      return null;
  }
}
