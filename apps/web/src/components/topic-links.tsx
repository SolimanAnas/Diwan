import Link from 'next/link';
import { poetryTopics, topicPath } from '@/content/poetry-topics';
import { LibraryTopics } from './library-topics';

export function TopicLinks({ current }: { current?: string }) {
  const links = (
    <nav id="topics" aria-labelledby="topics-heading" className="@container/topics scroll-mt-36">
      <ul className="mx-auto grid max-w-xl auto-rows-fr grid-cols-2 gap-1.5 @min-[21rem]/topics:grid-cols-3">
        {poetryTopics
          .filter(({ slug }) => slug !== current)
          .map(({ slug, label }) => (
            <li key={slug}>
              <Link
                href={topicPath(slug)}
                prefetch={false}
                className="flex h-full min-h-11 items-center justify-center rounded-xl border border-line bg-paper/50 px-1.5 py-1 text-center text-sm leading-tight font-medium text-balance transition-colors hover:border-rubric hover:bg-surface hover:text-rubric"
              >
                {label}
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );

  if (current) {
    return (
      <div className="mt-6 space-y-2">
        <h2 id="topics-heading" className="font-verse text-2xl font-bold">
          مختارات أخرى
        </h2>
        {links}
      </div>
    );
  }

  return <LibraryTopics>{links}</LibraryTopics>;
}
