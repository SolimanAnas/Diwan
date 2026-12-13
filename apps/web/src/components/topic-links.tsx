import Link from 'next/link';
import { poetryTopics, topicPath } from '@/content/poetry-topics';
import { LibraryTopics } from './library-topics';

export function TopicLinks({ current }: { current?: string }) {
  const links = (
    <nav id="topics" aria-labelledby="topics-heading" className="scroll-mt-36">
      <ul className="flex flex-wrap gap-2">
        {poetryTopics
          .filter(({ slug }) => slug !== current)
          .map(({ slug, label }) => (
            <li key={slug}>
              <Link
                href={topicPath(slug)}
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium hover:border-rubric hover:text-rubric"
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
