import { describe, expect, it } from 'vitest';
import { LOCK_DISTANCE, cancelDistance, holdGesture, holdProgress } from './hold-gesture';

describe('holdGesture', () => {
  it('cancels after sliding left 30% of a phone screen', () => {
    expect(cancelDistance(390)).toBe(117);
    expect(holdGesture(-116, 0, 390)).toBeNull();
    expect(holdGesture(-117, 0, 390)).toBe('cancel');
  });

  it('caps the cancel distance on wide screens', () => {
    expect(cancelDistance(1280)).toBe(160);
    expect(holdGesture(-160, 0, 1280)).toBe('cancel');
  });

  it('never cancels when sliding right', () => {
    expect(holdGesture(300, 0, 390)).toBeNull();
  });

  it('locks after sliding up, unless the slide wanders sideways', () => {
    expect(holdGesture(0, LOCK_DISTANCE - 1, 390)).toBeNull();
    expect(holdGesture(10, LOCK_DISTANCE, 390)).toBe('lock');
    expect(holdGesture(70, LOCK_DISTANCE + 20, 390)).toBeNull();
  });

  it('cancel wins over lock on a diagonal far to the left', () => {
    expect(holdGesture(-130, 100, 390)).toBe('cancel');
  });

  it('reports progress for feedback', () => {
    expect(holdProgress(-58.5, 40, 390)).toEqual({ cancel: 0.5, lock: 0.5 });
    expect(holdProgress(20, -10, 390)).toEqual({ cancel: 0, lock: 0 });
  });
});
