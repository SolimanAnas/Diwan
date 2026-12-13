import Link from 'next/link';
import { poetryTopics, topicPath } from '@/content/poetry-topics';

export function TopicLinks({ current }: { current?: string }) {
  return (
    <nav id="topics" aria-labelledby="topics-heading" className="mt-6 scroll-mt-20">
      <h2 id="topics-heading" className="font-verse text-2xl font-bold">
        {current ? 'مختارات أخرى' : 'مختارات الشعر العربي'}
      </h2>
      <ul className="mt-2 flex flex-wrap gap-2">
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
}
