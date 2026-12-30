import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Avatar } from '@/components/avatar';
import { RankBadge } from '@/components/rank-badge';
import { UiIcon } from '@/components/ui-icon';
import { getLeaderboard } from '@/lib/duels/career';
import { formatDate, formatInteger } from '@/lib/format';

export const metadata: Metadata = {
  title: 'لوحة المتصدرين',
  description: 'تصنيف الشعراء والمتساجلين في الموسم الحالي وعلى مرّ السجالات.',
};

export default async function LeaderboardPage({ searchParams }: PageProps<'/duels/leaderboard'>) {
  await connection();
  const params = await searchParams;
  const scope = params.scope === 'alltime' || params.scope === 'friends' ? params.scope : 'season';
  const data = await getLeaderboard(scope);

  const tabClass = (active: boolean) =>
    `inline-flex min-h-11 items-center rounded-full border px-3 sm:px-4 text-sm font-medium transition-colors ${
      active
        ? 'border-action bg-action text-on-action'
        : 'border-line bg-surface text-ink-soft hover:border-ink-soft hover:text-ink'
    }`;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-2.5 pb-10 sm:px-6 sm:pt-4">
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/duels" className="hover:text-ink hover:underline">
          السجال
        </Link>
        <BreadcrumbSeparator />
        <span className="text-ink">لوحة المتصدرين</span>
      </nav>

      <header className="mt-1.5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <h1 className="flex items-center gap-2.5 font-verse text-3xl leading-tight font-bold sm:text-4xl">
            <UiIcon name="podium" size="lg" />
            <span>لوحة المتصدرين</span>
          </h1>
          {data.season && scope !== 'friends' ? (
            <p className="mt-1 text-sm text-ink-soft">
              الموسم الحالي: <span className="font-semibold text-ink">{data.season.nameAr}</span> ·
              ينتهي في {formatDate(data.season.endsAt)}
            </p>
          ) : null}
        </div>

        <nav aria-label="نطاق التصنيف" className="flex flex-wrap gap-2">
          <Link
            href="/duels/leaderboard"
            aria-current={scope === 'season' ? 'page' : undefined}
            className={tabClass(scope === 'season')}
          >
            الموسم الحالي
          </Link>
          <Link
            href="/duels/leaderboard?scope=alltime"
            aria-current={scope === 'alltime' ? 'page' : undefined}
            className={tabClass(scope === 'alltime')}
          >
            التصنيف العام
          </Link>
          <Link
            href="/duels/leaderboard?scope=friends"
            aria-current={scope === 'friends' ? 'page' : undefined}
            className={tabClass(scope === 'friends')}
          >
            بين الأصدقاء
          </Link>
        </nav>
      </header>

      {data.entries.length === 0 ? (
        <div className="manuscript-frame mt-3 p-5 sm:p-6 text-center text-ink-soft">
          لا توجد سجالات مُصنّفة مكتملة بعد في هذا النطاق. ابدأ{' '}
          <Link href="/duels" className="text-ink underline underline-offset-4">
            سجالًا مُصنّفًا
          </Link>{' '}
          لتظهر هنا.
        </div>
      ) : (
        <div className="manuscript-frame mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-start text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-soft">
                <th className="px-4 py-3 font-medium">#</th>
                <th className="px-4 py-3 font-medium">الشاعر</th>
                <th className="px-4 py-3 font-medium">الرتبة</th>
                <th className="px-4 py-3 font-medium">التصنيف</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">ف / خ / ت</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">نسبة الفوز</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {data.entries.map((entry) => (
                <tr key={entry.userId} className="transition-colors hover:bg-paper/60">
                  <td className="px-4 py-3 font-semibold tabular-nums text-ink-soft">
                    {formatInteger(entry.rank)}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/u/${entry.handle}?tab=duels`}
                      className="flex items-center gap-2.5 font-medium text-ink hover:text-rubric hover:underline"
                    >
                      <Avatar
                        displayName={entry.displayName}
                        avatarUrl={entry.avatarUrl}
                        sizeClass="size-8 text-sm"
                      />
                      {entry.displayName}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <RankBadge rating={entry.rating} size="sm" />
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums">
                    {formatInteger(entry.rating)}
                  </td>
                  <td className="hidden px-4 py-3 tabular-nums text-ink-soft sm:table-cell">
                    {formatInteger(entry.wins)} / {formatInteger(entry.losses)} /{' '}
                    {formatInteger(entry.draws)}
                  </td>
                  <td className="hidden px-4 py-3 tabular-nums text-ink-soft md:table-cell">
                    {formatInteger(entry.winRate)}٪
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
