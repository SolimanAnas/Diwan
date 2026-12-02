import type { PostView } from '@/lib/posts';
import { AudioPlayer } from './audio-player';

/**
 * The author's recitation on a post. Says plainly when it cannot be played:
 * deleted, made private by its author, or missing from storage.
 */
export function PostAudio({
  audio,
  authorName,
}: {
  audio: NonNullable<PostView['audio']>;
  authorName: string;
}) {
  if (audio.state === 'deleted') {
    return <p className="text-sm text-ink-soft">حذف صاحب المنشور هذا التسجيل.</p>;
  }
  if (audio.state === 'private' || !audio.url) {
    return <p className="text-sm text-ink-soft">جعل صاحب المنشور تسجيلاته خاصة.</p>;
  }
  return (
    <div className="space-y-1.5" data-testid="post-audio">
      <AudioPlayer src={audio.url} label={`إلقاء ${authorName}`} />
      <p className="text-xs text-ink-soft">
        بصوت {authorName}
        {audio.onlyAuthor ? '، ولا يسمعه غيرك: سحبت موافقة مشاركة التسجيلات' : ''}
      </p>
    </div>
  );
}
