import type { ReactNode } from 'react';

/** The verse of the day on a bright parchment card: the app's own surface, in every theme. */
export function DailyStage({ children }: { children: ReactNode }) {
  return (
    <div className="manuscript-frame space-y-4 px-5 py-6 sm:space-y-5 sm:px-10 sm:py-10">
      {children}
    </div>
  );
}
