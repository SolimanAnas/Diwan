'use client';

import Link from 'next/link';
import { LibrarySwitch } from '@/components/library-switch';
import { PostCard } from '@/components/post-card';
import { LibraryGate } from '@/components/use-library';
import { Verse } from '@/components/verse';
import { poemOf, poetOf, type ClientLibrary } from '@/lib/client/library';
import { allPosts } from '@/lib/client/posts';
import { toggle, updateState, useLocalState } from '@/lib/client/store';

export function MyLibraryView() {
  return <LibraryGate>{(library) => <Mine library={library} />}</LibraryGate>;
}

function Section({
  title,
  children,
  empty,
}: {
  title: string;
  children: React.ReactNode;
  empty: boolean;
}) {
  return (
    <section className="mt-10 space-y-4">
      <h2 className="font-verse text-2xl font-bold">{title}</h2>
      {empty ? <p className="text-ink-soft">لا شيء هنا بعد.</p> : children}
    </section>
  );
}

function Mine({ library }: { library: ClientLibrary }) {
  const state = useLocalState();
  const verses = state.mine.verses.flatMap((id) => library.byId.get(id) ?? []);
  const poems = state.mine.poems.flatMap((slug) => library.poemBySlug.get(slug) ?? []);
  const poets = state.mine.poets.flatMap(
    (slug) => library.poets.find((p) => p.slug === slug) ?? [],
  );
  const saved = allPosts(library, state).filter((post) => state.saves.includes(post.id));

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <LibrarySwitch active="mine" />
      <h1 className="font-verse text-3xl font-bold">مكتبتي</h1>
      <p className="mt-2 text-ink-soft">
        ما حفظته من أبيات وقصائد وشعراء ومنشورات، على هذا الجهاز.
      </p>

      <Section title="أبيات" empty={verses.length === 0}>
        <ul className="space-y-3">
          {verses.map((verse) => (
            <li
              key={verse.id}
              className="rounded-(--radius-sheet) border border-line bg-surface p-4"
            >
              <Verse sadr={verse.sadr} ajuz={verse.ajuz} className="verse-compact" />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft">
                <Link
                  href={`/poems/${poemOf(library, verse).slug}/#v${verse.position}`}
                  className="underline-offset-4 hover:underline"
                >
                  {poetOf(library, verse)?.name ?? 'مجهول القائل'} — {poemOf(library, verse).title}
                </Link>
                <button
                  type="button"
                  className="min-h-11 px-2 underline-offset-4 hover:underline"
                  onClick={() =>
                    updateState((s) => ({
                      ...s,
                      mine: { ...s.mine, verses: toggle(s.mine.verses, verse.id) },
                    }))
                  }
                >
                  أزل
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="قصائد" empty={poems.length === 0}>
        <ul className="flex flex-wrap gap-2">
          {poems.map((poem) => (
            <li key={poem.slug}>
              <Link
                href={`/poems/${poem.slug}/`}
                className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm hover:border-ink-soft"
              >
                {poem.title}
                {poem.poetIndex >= 0 ? (
                  <span className="ms-1 text-ink-soft">
                    — {library.poets[poem.poetIndex]!.name}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="شعراء" empty={poets.length === 0}>
        <ul className="flex flex-wrap gap-2">
          {poets.map((poet) => (
            <li key={poet.slug}>
              <Link
                href={`/poets/${poet.slug}/`}
                className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm hover:border-ink-soft"
              >
                {poet.name}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="منشورات" empty={saved.length === 0}>
        <div className="divide-y divide-line">
          {saved.map((post) => (
            <PostCard key={post.id} post={post} library={library} />
          ))}
        </div>
      </Section>
    </div>
  );
}
