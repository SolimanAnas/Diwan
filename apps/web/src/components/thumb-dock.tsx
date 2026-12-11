import type { ReactNode } from 'react';

/**
 * A turn's main actions, within thumb reach. On phones they float just above the bottom tab
 * bar; on wider screens they sit in place. Render at most one per page, and leave room for it
 * at the end of the page on phones (about 5.5rem).
 */
export function ThumbDock({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      data-testid="thumb-dock"
      className={[
        'fixed inset-x-3 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-30 rounded-[1.4rem] border border-line/80 bg-paper/95 p-2.5 shadow-[0_12px_32px_-14px_color-mix(in_srgb,var(--color-ink)_45%,transparent)] backdrop-blur-xl',
        'sm:static sm:inset-auto sm:z-auto sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none',
        className ?? '',
      ].join(' ')}
    >
      {children}
    </div>
  );
}
