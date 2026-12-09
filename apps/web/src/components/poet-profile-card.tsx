import type { PoetProfile } from '@workspace/db/poet-profiles';

/** Body text; a blank line in the data starts a new paragraph. */
function Paragraphs({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {text.split('\n\n').map((paragraph) => (
        <p key={paragraph} className="text-[0.95rem] leading-loose text-ink sm:text-base">
          {paragraph}
        </p>
      ))}
    </div>
  );
}

/**
 * A poet's biography. The short form (summary and what they are known for) fits
 * a card; `full` reads as a short article: a lead, then life and poetry in prose.
 */
export function PoetProfileCard({
  profile,
  full = false,
  className = '',
}: {
  profile: PoetProfile;
  full?: boolean;
  className?: string;
}) {
  if (full) {
    return (
      <article className={`space-y-3 ${className}`}>
        <p className="font-verse text-lg leading-relaxed font-semibold text-ink sm:text-xl">
          {profile.bio}
        </p>
        <section aria-labelledby="bio-life" className="space-y-1">
          <h2 id="bio-life" className="font-verse text-lg font-bold text-ink">
            السيرة
          </h2>
          <Paragraphs text={profile.life} />
        </section>
        <section aria-labelledby="bio-poetry" className="space-y-1">
          <h2 id="bio-poetry" className="font-verse text-lg font-bold text-ink">
            الشعر
          </h2>
          <Paragraphs text={profile.poetry} />
        </section>
        <p className="border-t border-line/70 pt-2 text-xs text-ink-soft">
          المرجع: {profile.reference}
        </p>
      </article>
    );
  }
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
