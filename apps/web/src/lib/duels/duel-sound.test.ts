import { afterEach, describe, expect, it, vi } from 'vitest';

const decoded = { duration: 3.85 };

async function setup() {
  vi.resetModules();
  const started = vi.fn();
  const stopped = vi.fn();
  const requested: string[] = [];
  vi.stubGlobal('window', {
    AudioContext: class {
      state = 'running';
      destination = {};
      createGain = () => ({ gain: { value: 1 }, connect: vi.fn() });
      decodeAudioData = async () => decoded;
      createBufferSource = () => ({
        buffer: null,
        connect: vi.fn(),
        addEventListener: vi.fn(),
        start: started,
        stop: stopped,
      });
    },
    localStorage: { getItem: () => null, setItem: vi.fn() },
  });
  vi.stubGlobal('fetch', async (url: string) => {
    requested.push(url);
    if (url.endsWith('manifest.json')) {
      return {
        ok: true,
        json: async () => ({
          files: { matchStart: ['opus', 'mp3'], countdownWarning: ['opus', 'mp3'] },
        }),
      };
    }
    return { ok: !url.endsWith('.opus'), arrayBuffer: async () => new ArrayBuffer(8) };
  });
  const { duelSound } = await import('./duel-sound');
  await duelSound.preload();
  return { duelSound, started, stopped, requested };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('spoken duel announcements', () => {
  it('falls back to MP3 when Opus is unavailable and plays the opener', async () => {
    const { duelSound, started, requested } = await setup();
    expect(requested.filter((url) => url.includes('matchStart'))).toEqual([
      '/sounds/duel/matchStart.opus',
      '/sounds/duel/matchStart.mp3',
    ]);
    duelSound.play('matchStart');
    expect(started).toHaveBeenCalledOnce();
  });

  it('cuts off speech and hands over to the mic without waiting several seconds', async () => {
    vi.useFakeTimers();
    const { duelSound, started, stopped } = await setup();
    duelSound.play('matchStart');
    const ready = vi.fn();
    const pending = duelSound.prepareForRecording().then(ready);
    expect(stopped).toHaveBeenCalledOnce();
    duelSound.play('countdownWarning');
    expect(started).toHaveBeenCalledOnce();
    expect(ready).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(130);
    await pending;
    expect(ready).toHaveBeenCalledOnce();
  });

  it('suppresses the warning while muted and can play it after unmuting', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const { duelSound, started } = await setup();
    duelSound.setMuted(true);
    duelSound.play('countdownWarning');
    expect(started).not.toHaveBeenCalled();
    duelSound.setMuted(false);
    vi.advanceTimersByTime(150);
    duelSound.play('countdownWarning');
    expect(started).toHaveBeenCalledOnce();
  });
});
