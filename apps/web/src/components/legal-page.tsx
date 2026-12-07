import type { ReactNode } from 'react';

/** The shell shared by the privacy, terms, about and deletion pages. */
export function LegalPage({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  updated?: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold sm:text-4xl">{title}</h1>
      {updated ? <p className="mt-2 text-sm text-ink-soft">آخر تحديث: {updated}</p> : null}
      {intro ? <div className="mt-5 max-w-[62ch] text-lg">{intro}</div> : null}
      <div className="mt-8 max-w-[68ch] space-y-8">{children}</div>
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 text-ink-soft">
      <h2 className="font-verse text-2xl font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 ps-6 marker:text-rubric/70">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
