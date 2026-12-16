'use client';

import Image from 'next/image';
import { RECOGNITION_SECONDS } from '@workspace/duel-engine';
import { Avatar } from '@/components/avatar';
import { BotLevelDot } from '@/components/bot-level';
import { formatInteger } from '@/lib/format';
import type { CurrentTurnView, DuelView, PlayerView } from '@/lib/duels/shared';
import { useHydrated } from '@/lib/use-hydrated';
import { useRemaining } from './use-duel';

type TurnBarTurn = Pick<CurrentTurnView, 'phase' | 'seat' | 'deadline' | 'requiredLetter'>;
type TurnBarPlayer = Pick<
  PlayerView,
  'kind' | 'botLevel' | 'name' | 'avatarUrl' | 'score' | 'strikes'
>;

/**
 * What the score bar needs from a duel. A signed-in duel passes its `DuelView`; the guest trial,
 * which runs in the browser only, builds the same shape from its local engine state.
 */
export interface TurnBarView {
  status: DuelView['status'];
  viewerSeat: DuelView['viewerSeat'];
  rules: Pick<DuelView['rules'], 'strikesToLose' | 'turnSeconds' | 'reviewSeconds'>;
  players: [TurnBarPlayer, TurnBarPlayer | null];
  turn: TurnBarTurn | null;
}

/**
 * Who is playing, the score, and the clock, in one bar that stays in view
 * while the player records or types. The clock is the required letter inside
 * a ring that runs down with the time, shifting from green through gold to
 * red; a line along the bar's edge runs down with it.
 */
export function TurnBar({ view, offset }: { view: TurnBarView; offset: number }) {
  const turn = view.status === 'active' ? view.turn : null;
  const acting = turn ? (turn.phase === 'reviewing' ? 1 - turn.seat : turn.seat) : null;
  return (
    <div
      className={`${turn ? 'turn-bar sticky z-30 mb-9 mt-12' : 'relative mt-3'} rounded-(--radius-sheet) border border-line bg-surface/95 backdrop-blur-md`}
    >
      <div
        className="grid grid-cols-[minmax(0,1fr)_7.5rem_minmax(0,1fr)] items-center gap-3 px-3 pt-2.5 pb-3 sm:px-4"
        aria-label="النتيجة"
      >
        <PlayerScore view={view} seat={view.viewerSeat} acting={acting} />
        {turn ? (
          <TurnClock turn={turn} view={view} offset={offset} />
        ) : (
          <span aria-hidden="true" className="h-10 w-px bg-line" />
        )}
        <PlayerScore view={view} seat={(1 - view.viewerSeat) as 0 | 1} acting={acting} />
      </div>
    </div>
  );
}

function PlayerScore({
  view,
  seat,
  acting,
}: {
  view: TurnBarView;
  seat: 0 | 1;
  acting: number | null;
}) {
  const player = view.players[seat];
  const mine = seat === view.viewerSeat;
  const end = mine ? '' : 'justify-end';
  return (
    <div data-testid={mine ? 'my-score' : 'their-score'} className="min-w-0">
      <p
        className={`flex items-center gap-1.5 text-sm ${end} ${
          acting === seat ? 'font-semibold text-ink' : 'text-ink-soft'
        }`}
      >
        {player?.kind === 'library_bot' ? (
          <BotLevelDot level={player.botLevel} />
        ) : player ? (
          <Avatar
            displayName={player.name}
            avatarUrl={player.avatarUrl}
            sizeClass="size-6 text-xs"
          />
        ) : null}
        <span className="truncate">{mine ? 'أنت' : (player?.name ?? 'بانتظار صديقك')}</span>
      </p>
      <p className={`flex items-center gap-2 ${end}`}>
        <span className="font-verse text-2xl leading-tight font-bold tabular-nums">
          {formatInteger(player?.score ?? 0)}
        </span>
        <span
          className="flex gap-1"
          aria-label={`الأخطاء: ${formatInteger(player?.strikes ?? 0)} من ${formatInteger(view.rules.strikesToLose)}`}
        >
          {Array.from({ length: view.rules.strikesToLose }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={`size-2 rounded-full border ${
                index < (player?.strikes ?? 0) ? 'border-danger bg-danger' : 'border-line'
              }`}
            />
          ))}
        </span>
      </p>
    </div>
  );
}

/** Seconds the current phase lasted when it began (for the dial's full circle). */
function phaseSeconds(turn: TurnBarTurn, view: TurnBarView): number {
  if (turn.phase === 'reciting') return view.rules.turnSeconds;
  if (turn.phase === 'recognizing') return RECOGNITION_SECONDS;
  return view.rules.reviewSeconds;
}

/** Green with time to spare, gold at half time, red as it runs out. */
function clockColor(fraction: number): string {
  if (fraction >= 0.5) {
    const green = Math.round((fraction - 0.5) * 200);
    return `color-mix(in oklab, var(--color-success) ${green}%, var(--color-gilt))`;
  }
  const gold = Math.round(fraction * 200);
  return `color-mix(in oklab, var(--color-gilt) ${gold}%, var(--color-danger))`;
}

function TurnClock({
  turn,
  view,
  offset,
}: {
  turn: TurnBarTurn;
  view: TurnBarView;
  offset: number;
}) {
  const total = phaseSeconds(turn, view) * 1000;
  // The server's clock and the browser's differ: until hydrated, show a full
  // clock, so both render the same markup.
  const hydrated = useHydrated();
  const live = useRemaining(turn.deadline, offset) ?? 0;
  const remaining = hydrated ? live : total;
  const seconds = Math.min(total / 1000, Math.max(0, Math.ceil(remaining / 1000)));
  const fraction = Math.max(0, Math.min(1, remaining / total));
  const color = clockColor(fraction);
  const urgent = seconds <= 10;
  const mm = Math.floor(seconds / 60);
  const ss = seconds % 60;
  const digital = `${formatInteger(mm)}:${ss < 10 ? '٠' : ''}${formatInteger(ss)}`;
  // The watch art is 720x737; its dial is centred at (361, 392) with a radius of 190. The run-down
  // arc rides the gilt bezel just outside the dial.
  const arcRadius = 203;
  const circumference = 2 * Math.PI * arcRadius;

  return (
    <>
      <div className="relative h-12">
        {/* The antique watch floats over the bar: its crown above, its dial hanging below. */}
        <div
          className={`absolute left-1/2 -top-10 z-10 w-32 -translate-x-1/2 sm:w-36 ${
            urgent
              ? 'animate-[clock-urgent_1s_ease-in-out_infinite] motion-reduce:animate-none'
              : ''
          }`}
          style={{ aspectRatio: '720 / 737' }}
          data-testid="turn-clock"
        >
          <Image
            src="/brand/duel/clock.webp"
            alt=""
            width={720}
            height={737}
            sizes="144px"
            priority
            className="absolute inset-0 size-full drop-shadow-[0_8px_10px_rgb(0_0_0/0.3)]"
          />
          <svg viewBox="0 0 720 737" className="absolute inset-0 size-full" aria-hidden="true">
            <g transform="rotate(-90 361 392)">
              <circle
                cx="361"
                cy="392"
                r={arcRadius}
                fill="none"
                strokeWidth="13"
                stroke="rgb(60 40 10 / 0.28)"
              />
              <circle
                cx="361"
                cy="392"
                r={arcRadius}
                fill="none"
                strokeWidth="13"
                strokeLinecap="round"
                stroke={color}
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - fraction)}
                className="transition-[stroke-dashoffset,stroke] duration-300 ease-linear motion-reduce:transition-none"
              />
            </g>
          </svg>
          <span
            aria-hidden="true"
            className="absolute inset-x-0 flex flex-col items-center justify-center gap-0.5 leading-none"
            style={{ top: '30%', height: '48%' }}
          >
            <span
              className={`font-verse font-bold text-[#4a2a14] ${
                turn.requiredLetter ? 'text-3xl sm:text-4xl' : 'text-xl'
              }`}
            >
              {turn.requiredLetter ?? 'حرّ'}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums sm:text-sm ${
                urgent ? 'bg-rubric text-paper' : 'bg-[#2b1d10] text-[#f3dfa8]'
              }`}
              dir="ltr"
              data-testid="countdown"
              aria-label={`الوقت المتبقي ${formatInteger(seconds)} ثانية`}
            >
              {seconds > 0 ? digital : '٠:٠٠'}
            </span>
          </span>
        </div>
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      >
        <span className="absolute inset-x-0 bottom-0 h-2 bg-line/60" />
        <span
          className="absolute start-0 bottom-0 h-2 transition-[width,background-color] duration-300 ease-linear motion-reduce:transition-none"
          style={{ width: `${fraction * 100}%`, backgroundColor: color }}
        />
      </span>
    </>
  );
}
