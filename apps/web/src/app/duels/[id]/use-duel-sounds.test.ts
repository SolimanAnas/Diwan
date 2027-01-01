import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuelView } from '@/lib/duels/shared';
import { useDuelSounds } from './use-duel-sounds';

const { cleanups, play } = vi.hoisted(() => ({
  cleanups: [] as Array<() => void>,
  play: vi.fn(),
}));

vi.mock('react', () => ({
  useRef: <T>(current: T) => ({ current }),
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (cleanup) cleanups.push(cleanup);
  },
}));

vi.mock('@/lib/duels/duel-sound', () => ({
  duelSound: {
    unlock: vi.fn(),
    preload: vi.fn(async () => {}),
    play,
    setMicActive: vi.fn(),
    stopAll: vi.fn(),
  },
}));

function view(phase: 'reciting' | 'reviewing', seat: 0 | 1): DuelView {
  return {
    id: 'duel',
    status: 'active',
    mode: 'last_letter',
    isRanked: false,
    betweenFriends: false,
    rules: {
      mode: 'last_letter',
      letter: null,
      turnSeconds: 30,
      reviewSeconds: 10,
      strikesToLose: 3,
      maxTurns: 20,
    },
    seq: 1,
    serverNow: new Date().toISOString(),
    viewerSeat: 0,
    isCreator: true,
    inviteCode: null,
    invite: null,
    players: [
      {
        seat: 0,
        kind: 'human',
        botLevel: null,
        name: 'Reader',
        handle: null,
        avatarUrl: null,
        strikes: 0,
        score: 0,
        result: null,
        rating: null,
      },
      null,
    ],
    history: [],
    turn: {
      number: 3,
      phase,
      seat,
      requiredLetter: null,
      deadline: new Date(Date.now() + 10_200).toISOString(),
      pending: null,
    },
    result: null,
    progression: null,
    mockRecognizer: true,
    canRecord: true,
    recap: null,
  };
}

describe('the spoken countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', new EventTarget());
    play.mockClear();
  });

  afterEach(() => {
    for (const cleanup of cleanups.splice(0).reverse()) cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('fires once strictly below ten seconds and leaves the existing tick in place', () => {
    useDuelSounds(view('reciting', 0), 0);
    vi.advanceTimersByTime(200);
    expect(play).not.toHaveBeenCalledWith('countdownWarning', expect.anything());
    vi.advanceTimersByTime(200);
    expect(play).toHaveBeenCalledWith('countdownWarning', { haptic: false });
    expect(play).toHaveBeenCalledWith('countdownTick', expect.anything());
    vi.advanceTimersByTime(10_000);
    expect(play.mock.calls.filter(([cue]) => cue === 'countdownWarning')).toHaveLength(1);
  });

  it('does not narrate the opponent’s recitation or the viewer’s review timer', () => {
    useDuelSounds(view('reciting', 1), 0);
    useDuelSounds(view('reviewing', 1), 0);
    vi.advanceTimersByTime(10_000);
    expect(play).not.toHaveBeenCalledWith('countdownWarning', expect.anything());
  });
});
