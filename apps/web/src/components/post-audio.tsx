'use client';

import { useState } from 'react';
import type { PostView } from '@/lib/posts';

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
  const [failed, setFailed] = useState(false);
  if (audio.state === 'deleted') {
    return <p className="text-sm text-ink-soft">حذف صاحب المنشور هذا التسجيل.</p>;
  }
  if (audio.state === 'private' || !audio.url) {
    return <p className="text-sm text-ink-soft">جعل صاحب المنشور تسجيلاته خاصة.</p>;
  }
  if (failed) return <p className="text-sm text-ink-soft">التسجيل غير متاح.</p>;
  return (
    <div className="space-y-1" data-testid="post-audio">
      <audio
        controls
        preload="none"
        src={audio.url}
        className="w-full"
        aria-label={`إلقاء ${authorName}`}
        onError={() => setFailed(true)}
        ref={(element) => {
          if (element?.error) setFailed(true);
        }}
      />
      <p className="text-xs text-ink-soft">
        بصوت {authorName}
        {audio.onlyAuthor ? ' · لا يسمعه غيرك: سحبت موافقة مشاركة التسجيلات' : ''}
      </p>
    </div>
  );
}
