'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ButtonLink, Button, buttonClass } from '@/components/button';
import { FullAppNote } from '@/components/full-app-note';
import { PostCard } from '@/components/post-card';
import type { ClientLibrary } from '@/lib/client/library';
import { LibraryGate } from '@/components/use-library';
import { allPosts } from '@/lib/client/posts';
import { useLocalState } from '@/lib/client/store';

const PAGE = 8;

export function FeedView() {
  return <LibraryGate>{(library) => <Feed library={library} />}</LibraryGate>;
}

function Feed({ library }: { library: ClientLibrary }) {
  const state = useLocalState();
  const signedIn = Boolean(state.profile);
  const [tab, setTab] = useState<'discover' | 'following'>('discover');
  const [shown, setShown] = useState(PAGE);

  const posts = allPosts(library, state);
  const replies = new Map<string, number>();
  for (const post of posts) {
    if (post.replyTo) replies.set(post.replyTo, (replies.get(post.replyTo) ?? 0) + 1);
  }
  const roots = posts.filter((post) => !post.replyTo);
  const list =
    tab === 'following'
      ? roots.filter(
          (post) =>
            state.follows.includes(post.author.handle) ||
            post.author.handle === state.profile?.handle,
        )
      : roots;

  const tabClass = (active: boolean) =>
    `inline-flex min-h-11 items-center border-b-2 px-1 text-base transition-colors duration-150 ${
      active
        ? 'border-rubric font-semibold text-ink'
        : 'border-transparent text-ink-soft hover:text-ink'
    }`;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="font-verse text-3xl font-bold">المجلس</h1>
        {signedIn ? (
          <ButtonLink href="/compose/" className="min-h-11 px-4 text-sm max-sm:hidden">
            انشر
          </ButtonLink>
        ) : null}
      </div>

      <nav aria-label="أقسام المجلس" className="sticky-tabs mt-6 flex gap-6 border-b border-line">
        {signedIn ? (
          <button
            type="button"
            aria-current={tab === 'following' ? 'page' : undefined}
            className={tabClass(tab === 'following')}
            onClick={() => {
              setTab('following');
              setShown(PAGE);
            }}
          >
            من تتابعهم
          </button>
        ) : null}
        <button
          type="button"
          aria-current={tab === 'discover' || !signedIn ? 'page' : undefined}
          className={tabClass(tab === 'discover' || !signedIn)}
          onClick={() => {
            setTab('discover');
            setShown(PAGE);
          }}
        >
          اكتشف
        </button>
      </nav>

      <FullAppNote what="المنشورات" className="mt-4" />

      {!signedIn ? (
        <p className="manuscript-frame mt-4 p-4 text-sm">
          <Link href="/sign-in/" className="font-medium underline underline-offset-4">
            ادخل المجلس
          </Link>{' '}
          لتنشر وتردّ وتتابع من تحب قراءته.
        </p>
      ) : null}

      {signedIn ? (
        <Link href="/compose/" className="fab" aria-label="انشر في المجلس">
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          انشر
        </Link>
      ) : null}

      {(signedIn ? list : roots).length === 0 ? (
        <div className="manuscript-frame mt-10 p-8 text-center">
          <p className="text-lg">لا منشورات ممن تتابعهم بعد.</p>
          <p className="mt-2 text-ink-soft">تابع قرّاء من «اكتشف»، أو كن أول من ينشر.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="secondary" onClick={() => setTab('discover')}>
              اكتشف
            </Button>
            <ButtonLink href="/compose/">انشر بيتًا</ButtonLink>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-line">
          {(signedIn ? list : roots).slice(0, shown).map((post) => (
            <PostCard
              key={post.id}
              post={post}
              library={library}
              replyCount={replies.get(post.id)}
            />
          ))}
        </div>
      )}

      {(signedIn ? list : roots).length > shown ? (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => setShown(shown + PAGE)}
          >
            منشورات أقدم
          </button>
        </div>
      ) : null}
    </div>
  );
}
