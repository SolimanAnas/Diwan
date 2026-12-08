/**
 * A round profile picture, or the first letter of the name on the action colour when
 * there is none. Beside the person's name the picture is decorative (alt empty);
 * on its own, pass `label` to describe it.
 */
export function Avatar({
  displayName,
  avatarUrl,
  sizeClass = 'size-10 text-xl',
  className = '',
  label,
}: {
  displayName: string;
  avatarUrl: string | null;
  sizeClass?: string;
  className?: string;
  label?: string;
}) {
  const initial = [...displayName.trim()][0] ?? '؟';
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- served from /api/avatars/[userId] with immutable cache-busting
      <img
        src={avatarUrl}
        alt={label ?? ''}
        loading="lazy"
        decoding="async"
        className={`${sizeClass} shrink-0 rounded-full border border-line/80 bg-surface object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`grid ${sizeClass} shrink-0 place-items-center rounded-full bg-action font-verse leading-none text-on-action ${className}`}
    >
      {initial}
    </span>
  );
}
