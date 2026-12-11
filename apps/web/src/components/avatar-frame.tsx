import type { ReactNode } from 'react';
import { FRAME_MAP, frameImage, type FrameKey } from '@/lib/frames';

/**
 * Draws an avatar frame (وسام) around an avatar. `children` is the avatar itself, at its
 * usual size; the artwork is scaled so its window matches the avatar exactly. It overflows
 * the avatar's box (mostly upward); with `reserve`, margins make room for it, sized from the
 * `--avatar-size` CSS variable the caller sets to the avatar's size (e.g.
 * `[--avatar-size:4rem]`).
 */
export function AvatarFrame({
  frame,
  avatarPx,
  className = '',
  reserve = false,
  children,
}: {
  frame: FrameKey | null;
  reserve?: boolean;
  /** The avatar's rendered size in CSS pixels, to pick the artwork resolution. */
  avatarPx: number;
  className?: string;
  children: ReactNode;
}) {
  const def = frame ? FRAME_MAP.get(frame) : undefined;
  if (!def) return <>{children}</>;
  const { cx, cy, r } = def.circle;
  const width = 100 / (2 * r);
  const scale = 1 / (2 * r);
  const room = (fraction: number) =>
    `calc(var(--avatar-size) * ${Math.max(0, fraction).toFixed(3)})`;
  const margins = reserve
    ? {
        marginTop: room(cy * scale - 0.5),
        marginBottom: room((1 - cy) * scale - 0.5),
        marginInline: room(Math.max(cx, 1 - cx) * scale - 0.5),
      }
    : undefined;
  return (
    <span
      className={`relative inline-block shrink-0 ${className}`}
      style={margins}
      data-frame={def.key}
    >
      {children}
      {/* eslint-disable-next-line @next/next/no-img-element -- static artwork with exact geometry */}
      <img
        src={frameImage(def.key, avatarPx / (2 * r))}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute max-w-none select-none"
        style={{ width: `${width}%`, left: `${50 - cx * width}%`, top: `${50 - cy * width}%` }}
      />
    </span>
  );
}

/** A frame on its own, as a badge (earned or locked) in lists. */
export function FrameBadge({
  frame,
  sizeClass = 'size-20',
  locked = false,
}: {
  frame: FrameKey;
  sizeClass?: string;
  locked?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static artwork
    <img
      src={frameImage(frame, 64)}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${sizeClass} shrink-0 object-contain ${locked ? 'opacity-35 grayscale' : ''}`}
    />
  );
}
