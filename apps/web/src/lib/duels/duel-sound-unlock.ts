import { duelSound } from './duel-sound';

/** Call from a click/submit handler: unlocks audio (autoplay policy) and warms the clips. */
export function unlockDuelSound(): void {
  duelSound.unlock();
  void duelSound.preload();
}
