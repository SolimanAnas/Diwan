'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Dialog, DropdownMenu } from 'radix-ui';
import { useOptimistic, useState, useTransition } from 'react';
import { deletePost } from '@/app/actions/posts';
import { setMute, toggleLike, toggleRepost, toggleSavePost } from '@/app/actions/social';
import { formatInteger } from '@/lib/format';
import type { PostView } from '@/lib/posts';
import { AdminPostDialog, type AdminPostIntent } from './admin-post-dialog';
import { PostEditor } from './post-editor';
import { QuoteDialog } from './quote-dialog';
import { SocialReportDialog } from './social-report-dialog';
import { Button } from './ui/button';

const actionClass =
  'inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-full px-2 text-sm text-ink-soft hover:bg-ink/5 hover:text-ink disabled:opacity-50';
const iconProps = {
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  className: 'size-5',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};
const menuItem =
  'flex min-h-11 cursor-pointer select-none items-center rounded-lg px-3 text-base text-ink outline-none data-[highlighted]:bg-paper';

export function PostActions({
  post,
  signedIn,
  canModerate = false,
}: {
  post: PostView;
  signedIn: boolean;
  canModerate?: boolean;
}) {
  const pathname = usePathname();
  const [adminIntent, setAdminIntent] = useState<AdminPostIntent | null>(null);
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [like, setLike] = useState({ liked: post.viewer.liked, count: post.likeCount });
  const [optimisticLike, applyOptimisticLike] = useOptimistic(like, (current, liked: boolean) => ({
    liked,
    count: current.count + (liked ? 1 : -1),
  }));
  const [repost, setRepost] = useState({
    reposted: post.viewer.reposted,
    count: post.repostCount,
  });
  const [optimisticRepost, applyOptimisticRepost] = useOptimistic(
    repost,
    (current, reposted: boolean) => ({ reposted, count: current.count + (reposted ? 1 : -1) }),
  );
  const [quoting, setQuoting] = useState(false);
  // One's own posts are already in one's followers' feeds, and a reply belongs to its thread.
  const canRepost = !post.viewer.isAuthor && !post.replyTo;
  // A caption can go while the poetry or recording stays; a thought is all text.
  const canRemoveCaption = Boolean(
    post.body && post.kind !== 'thought' && (post.poetryLines || post.verse || post.audio),
  );
  const [saved, setSaved] = useState(post.viewer.saved);
  const [optimisticSaved, applyOptimisticSaved] = useOptimistic(saved, (_c, next: boolean) => next);
  const [reportOpen, setReportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const signInHref = `/sign-in?next=${encodeURIComponent(`/posts/${post.id}`)}`;

  function onLike() {
    startTransition(async () => {
      applyOptimisticLike(!optimisticLike.liked);
      const result = await toggleLike(post.id);
      if (result) setLike(result);
      else setNotice('تعذّر تسجيل الإعجاب.');
    });
  }

  function onRepost() {
    startTransition(async () => {
      applyOptimisticRepost(!optimisticRepost.reposted);
      const result = await toggleRepost(post.id);
      if (result) setRepost(result);
      else setNotice('تعذّرت إعادة النشر.');
    });
  }

  function onSave() {
    startTransition(async () => {
      applyOptimisticSaved(!optimisticSaved);
      const result = await toggleSavePost(post.id);
      if (result) setSaved(result.saved);
      else setNotice('تعذّر الحفظ.');
    });
  }

  function onMuteAuthor() {
    startTransition(async () => {
      const result = await setMute(post.author.userId, true);
      if (!result) {
        setNotice('تعذّر الكتم.');
        return;
      }
      setNotice(`كتمت ${post.author.displayName}. ألغِ الكتم من ملفه أو من الإعدادات.`);
      router.refresh();
    });
  }

  async function onShare() {
    const url = new URL(`/posts/${post.id}`, window.location.origin).toString();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ url, title: post.author.displayName });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNotice('نُسخ الرابط.');
    } catch {
      setNotice('تعذّر نسخ الرابط.');
    }
  }

  async function onDelete() {
    const result = await deletePost(post.id);
    setConfirmDelete(false);
    if (result.ok) router.refresh();
    else setNotice('تعذّر حذف المنشور.');
  }

  return (
    <div className="mt-1">
      <div className="-ms-2 flex flex-wrap items-center justify-between gap-0.5 sm:justify-start sm:gap-2">
        {signedIn ? (
          <button
            type="button"
            onClick={onLike}
            aria-pressed={optimisticLike.liked}
            aria-label={optimisticLike.liked ? 'ألغِ الإعجاب' : 'أعجبني'}
            className={`${actionClass} ${optimisticLike.liked ? 'text-danger hover:text-danger' : ''}`}
          >
            <svg {...iconProps} fill={optimisticLike.liked ? 'currentColor' : 'none'}>
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
            </svg>
            {optimisticLike.count > 0 ? formatInteger(optimisticLike.count) : null}
          </button>
        ) : (
          <Link href={signInHref} className={actionClass} aria-label="سجّل الدخول لتبدي إعجابك">
            <svg {...iconProps}>
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
            </svg>
            {post.likeCount > 0 ? formatInteger(post.likeCount) : null}
          </Link>
        )}

        <Link href={`/posts/${post.id}#reply`} className={actionClass} aria-label="ردّ">
          <svg {...iconProps}>
            <path d="M20 12a7 7 0 0 1-10.4 6.1L5 19.5l1.3-4.1A7 7 0 1 1 20 12z" />
          </svg>
          {post.replyCount > 0 ? formatInteger(post.replyCount) : null}
        </Link>

        {signedIn ? (
          <DropdownMenu.Root dir="rtl">
            <DropdownMenu.Trigger
              className={`${actionClass} ${optimisticRepost.reposted ? 'text-rubric hover:text-rubric' : ''}`}
              aria-label={optimisticRepost.reposted ? 'أعدت نشره: خيارات' : 'أعد النشر أو اقتبس'}
              data-testid="repost-menu"
            >
              <svg {...iconProps}>
                <path d="M4 10V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 14v1a3 3 0 0 1-3 3H5M8 21l-3-3 3-3" />
              </svg>
              {optimisticRepost.count > 0 ? formatInteger(optimisticRepost.count) : null}
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="start"
                sideOffset={6}
                className="z-40 min-w-44 rounded-(--radius-sheet) border border-line bg-surface p-1.5 shadow-lg shadow-ink/10"
              >
                {canRepost ? (
                  <DropdownMenu.Item className={menuItem} onSelect={onRepost}>
                    {optimisticRepost.reposted ? 'ألغِ إعادة النشر' : 'أعد النشر'}
                  </DropdownMenu.Item>
                ) : null}
                <DropdownMenu.Item className={menuItem} onSelect={() => setQuoting(true)}>
                  اقتبس
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        ) : (
          <Link href={signInHref} className={actionClass} aria-label="سجّل الدخول لتعيد النشر">
            <svg {...iconProps}>
              <path d="M4 10V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 14v1a3 3 0 0 1-3 3H5M8 21l-3-3 3-3" />
            </svg>
            {post.repostCount > 0 ? formatInteger(post.repostCount) : null}
          </Link>
        )}

        {signedIn ? (
          <button
            type="button"
            onClick={onSave}
            aria-pressed={optimisticSaved}
            aria-label={optimisticSaved ? 'ألغِ الحفظ' : 'احفظ'}
            className={`${actionClass} ${optimisticSaved ? 'text-ink' : ''}`}
          >
            <svg {...iconProps} fill={optimisticSaved ? 'currentColor' : 'none'}>
              <path d="M7 4h10v16l-5-3.5L7 20z" />
            </svg>
          </button>
        ) : null}

        <button type="button" onClick={onShare} className={actionClass} aria-label="شارك">
          <svg {...iconProps}>
            <path d="M12 4v11M8 8l4-4 4 4M5 13v6h14v-6" />
          </svg>
        </button>

        {signedIn ? (
          <DropdownMenu.Root dir="rtl">
            <DropdownMenu.Trigger className={actionClass} aria-label="خيارات أخرى">
              <svg {...iconProps}>
                <circle cx="6" cy="12" r="1" fill="currentColor" />
                <circle cx="12" cy="12" r="1" fill="currentColor" />
                <circle cx="18" cy="12" r="1" fill="currentColor" />
              </svg>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-40 min-w-48 rounded-(--radius-sheet) border border-line bg-surface p-1.5 shadow-lg shadow-ink/10"
              >
                {post.viewer.isAuthor ? (
                  <>
                    <DropdownMenu.Item className={menuItem} onSelect={() => setEditing(true)}>
                      عدّل المنشور
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className={menuItem} onSelect={() => setConfirmDelete(true)}>
                      احذف المنشور
                    </DropdownMenu.Item>
                  </>
                ) : (
                  <>
                    {signedIn ? (
                      <DropdownMenu.Item className={menuItem} onSelect={onMuteAuthor}>
                        اكتم {post.author.displayName}
                      </DropdownMenu.Item>
                    ) : null}
                    <DropdownMenu.Item className={menuItem} onSelect={() => setReportOpen(true)}>
                      بلّغ عن المنشور
                    </DropdownMenu.Item>
                  </>
                )}
                {canModerate ? (
                  <>
                    <DropdownMenu.Separator className="my-1 border-t border-line" />
                    <DropdownMenu.Item
                      className={`${menuItem} text-rubric`}
                      onSelect={() => setAdminIntent('hide_post')}
                    >
                      أخفِ المنشور
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      className={`${menuItem} text-rubric`}
                      onSelect={() => setAdminIntent('remove_post')}
                    >
                      أزِل المنشور
                    </DropdownMenu.Item>
                    {post.image || canRemoveCaption ? (
                      <DropdownMenu.Item
                        className={`${menuItem} text-rubric`}
                        onSelect={() => setAdminIntent('redact_post')}
                      >
                        احذف جزءًا منه
                      </DropdownMenu.Item>
                    ) : null}
                    <DropdownMenu.Item
                      className={`${menuItem} text-rubric`}
                      onSelect={() => setAdminIntent('purge_post')}
                    >
                      احذف نهائيًا
                    </DropdownMenu.Item>
                    {post.kind === 'verse' || post.kind === 'poem' || post.kind === 'recitation' ? (
                      <DropdownMenu.Item
                        className={menuItem}
                        onSelect={() => setAdminIntent('correct_attribution')}
                      >
                        صحّح النسبة
                      </DropdownMenu.Item>
                    ) : null}
                    {post.attributionCorrection || post.editorialVerseId ? (
                      <DropdownMenu.Item
                        className={`${menuItem} text-rubric`}
                        onSelect={() => setAdminIntent('withdraw_attribution_correction')}
                      >
                        اسحب التصحيح
                      </DropdownMenu.Item>
                    ) : null}
                  </>
                ) : null}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        ) : null}
      </div>

      <p role="status" className="text-sm text-ink-soft">
        {notice}
      </p>

      {signedIn && !post.viewer.isAuthor ? (
        <SocialReportDialog
          target={{ type: 'post', id: post.id }}
          open={reportOpen}
          onOpenChange={setReportOpen}
        />
      ) : null}

      {signedIn && quoting ? (
        <QuoteDialog post={post} open={quoting} onOpenChange={setQuoting} />
      ) : null}

      {post.viewer.isAuthor && editing ? (
        <PostEditor post={post} open={editing} onOpenChange={setEditing} />
      ) : null}

      {canModerate && adminIntent ? (
        <AdminPostDialog
          postId={post.id}
          intent={adminIntent}
          initialCorrection={post.attributionCorrection}
          initialSourceId={post.editorialVerseId}
          hasImage={Boolean(post.image)}
          canRemoveText={canRemoveCaption}
          canLinkSource={Boolean(
            (post.kind === 'verse' || post.kind === 'recitation') &&
            (post.verse || post.poetryLines?.length === 1),
          )}
          onClose={() => setAdminIntent(null)}
          onDone={() => {
            if (
              (adminIntent === 'hide_post' ||
                adminIntent === 'remove_post' ||
                adminIntent === 'purge_post') &&
              pathname === `/posts/${post.id}`
            ) {
              router.replace('/moderation#hidden-posts');
            }
          }}
        />
      ) : null}

      <Dialog.Root open={confirmDelete} onOpenChange={setConfirmDelete}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
          <Dialog.Content
            dir="rtl"
            className="fixed start-1/2 top-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] translate-x-1/2 -translate-y-1/2 rounded-(--radius-sheet) border border-line bg-surface p-5 shadow-xl"
          >
            <Dialog.Title className="font-verse text-xl font-bold">احذف المنشور؟</Dialog.Title>
            <Dialog.Description className="mt-2 text-sm text-ink-soft">
              يختفي المنشور من المجلس ومن ملفك. تبقى الردود عليه في مكانها.
            </Dialog.Description>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button variant="danger" onClick={onDelete}>
                احذف
              </Button>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                تراجع
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
