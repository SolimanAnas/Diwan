/*
 * The poem page, saved: rendered on the first visit, then served from the page cache, so repeat
 * visits run no function. Readers never see this address. `next.config.ts` serves it at
 * /poems/<slug> for the poems shipped with the site; every other slug gets the page that is
 * rendered on each visit, so made-up addresses save nothing.
 *
 * Nothing on the page may read cookies or headers. Refreshing the library expires it at once; see
 * «Saved poem pages» in docs/architecture.md.
 */
export { default, generateMetadata } from '@/app/poems/[slug]/page';

export const revalidate = 86400;
export function generateStaticParams() {
  return [];
}
