import type { PoetProfile } from '@workspace/db/poet-profiles';

/** A poet's short biography: summary, what they are known for, and the reference it rests on. */
export function PoetProfileCard({
  profile,
  className = '',
}: {
  profile: PoetProfile;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      <p className="text-[0.95rem] leading-relaxed text-ink sm:text-base">{profile.bio}</p>
      {profile.knownFor.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="اشتهر بـ">
          {profile.knownFor.map((item) => (
            <li
              key={item}
              className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs text-ink-soft sm:text-sm"
            >
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-xs text-ink-soft">المرجع: {profile.reference}</p>
    </div>
  );
}
