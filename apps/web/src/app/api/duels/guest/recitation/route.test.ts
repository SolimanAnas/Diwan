import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GUEST_RECORDING_CONSENT_HEADER,
  GUEST_RECORDING_CONSENT_VERSION,
} from '@/lib/duels/guest-shared';
import { POST } from './route';

const mocks = vi.hoisted(() => ({
  fromOurPages: vi.fn(),
  guestCallAllowed: vi.fn(),
  guestSpeechOnDevice: vi.fn(),
  guestTranscribe: vi.fn(),
  readRecordingUpload: vi.fn(),
}));

vi.mock('@/lib/duels/guest-library', () => mocks);
vi.mock('@/lib/recording-upload', () => mocks);

function recordingRequest(affirmation?: string) {
  const headers = new Headers();
  if (affirmation !== undefined) headers.set(GUEST_RECORDING_CONSENT_HEADER, affirmation);
  return new Request('http://localhost/api/duels/guest/recitation', { method: 'POST', headers });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.fromOurPages.mockReturnValue(true);
  mocks.guestSpeechOnDevice.mockReturnValue(false);
  mocks.guestCallAllowed.mockResolvedValue(true);
});

describe('guest recording consent', () => {
  it.each([undefined, '0'])(
    'rejects missing or stale consent (%s) before reading audio',
    async (v) => {
      expect((await POST(recordingRequest(v))).status).toBe(403);
      expect(mocks.readRecordingUpload).not.toHaveBeenCalled();
      expect(mocks.guestCallAllowed).not.toHaveBeenCalled();
      expect(mocks.guestTranscribe).not.toHaveBeenCalled();
    },
  );

  it('forwards the validated clip only after the current affirmation', async () => {
    const input = { bytes: new Uint8Array([1]), mimeType: 'audio/webm', durationMs: 1000 };
    mocks.readRecordingUpload.mockResolvedValue({ ok: true, input });
    mocks.guestTranscribe.mockResolvedValue({ text: 'بيت', check: null });
    const response = await POST(recordingRequest(GUEST_RECORDING_CONSENT_VERSION));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, text: 'بيت', check: null });
    expect(mocks.guestTranscribe).toHaveBeenCalledExactlyOnceWith(input);
  });

  it('keeps browser dictation off this upload path', async () => {
    mocks.guestSpeechOnDevice.mockReturnValue(true);
    expect((await POST(recordingRequest(GUEST_RECORDING_CONSENT_VERSION))).status).toBe(409);
    expect(mocks.guestTranscribe).not.toHaveBeenCalled();
  });
});
