import type { ReactNode } from 'react';

/** The verse of the day on a bright parchment card: the app's own surface, in every theme. */
export function DailyStage({ children, badge }: { children: ReactNode; badge?: ReactNode }) {
  return (
    <div className="manuscript-frame relative space-y-2 px-4 pt-8 pb-3 sm:space-y-4 sm:px-10 sm:pt-10 sm:pb-6">
      {badge ? <div className="absolute top-2.5 start-3">{badge}</div> : null}
      {children}
    </div>
  );
}
