import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  FixtureRecognizer,
  MockRecognizer,
  OpenAICompatibleRecognizer,
  baseMimeType,
  createRecognizer,
  sha256,
  sniffAudioType,
} from '../src';

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

describe('sniffAudioType', () => {
  it('recognises the containers browsers record into', () => {
    expect(sniffAudioType(bytes(0x1a, 0x45, 0xdf, 0xa3, 0x01))).toBe('audio/webm');
    expect(sniffAudioType(bytes(...ascii('OggS'), 0))).toBe('audio/ogg');
    expect(sniffAudioType(bytes(0, 0, 0, 0x20, ...ascii('ftypM4A ')))).toBe('audio/mp4');
    expect(sniffAudioType(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WAVE')))).toBe('audio/wav');
  });

  it('rejects anything else, whatever it claims to be', () => {
    expect(sniffAudioType(bytes(...ascii('<html>')))).toBeNull();
    expect(sniffAudioType(bytes(0x89, ...ascii('PNG')))).toBeNull();
    expect(sniffAudioType(bytes())).toBeNull();
  });

  it('strips codec parameters from MIME types', () => {
    expect(baseMimeType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseMimeType(' Audio/MP4 ')).toBe('audio/mp4');
  });
});

describe('MockRecognizer', () => {
  it('is labelled as a mock and hears nothing', async () => {
    const mock = new MockRecognizer();
    expect(mock.isMock).toBe(true);
    const output = await mock.transcribe({
      bytes: bytes(1, 2, 3),
      mimeType: 'audio/webm',
      durationMs: 1000,
    });
    expect(output).toMatchObject({ text: '', confidence: 0 });
  });
});

describe('FixtureRecognizer', () => {
  it('replays transcripts by content hash', async () => {
    const clip = bytes(9, 9, 9);
    const fixture = new FixtureRecognizer(new Map([[sha256(clip), { text: 'قفا نبك' }]]));
    expect(
      (await fixture.transcribe({ bytes: clip, mimeType: 'audio/webm', durationMs: null })).text,
    ).toBe('قفا نبك');
    expect(
      (await fixture.transcribe({ bytes: bytes(1), mimeType: 'audio/webm', durationMs: null }))
        .text,
    ).toBe('');
  });
});

describe('createRecognizer', () => {
  it('defaults to the mock', () => {
    expect(createRecognizer({}).id).toBe('mock');
    expect(createRecognizer({ SPEECH_PROVIDER: ' ' }).id).toBe('mock');
  });

  it('refuses incomplete or unknown configuration instead of falling back', () => {
    expect(() => createRecognizer({ SPEECH_PROVIDER: 'openai-compatible' })).toThrow(
      /SPEECH_API_BASE_URL/,
    );
    expect(() => createRecognizer({ SPEECH_PROVIDER: 'magic' })).toThrow(/Unknown/);
  });

  it('builds the HTTP adapter when configured', () => {
    const recognizer = createRecognizer({
      SPEECH_PROVIDER: 'openai-compatible',
      SPEECH_API_BASE_URL: 'http://localhost:1/v1',
      SPEECH_API_KEY: 'test',
      SPEECH_MODEL: 'whisper-test',
    });
    expect(recognizer).toBeInstanceOf(OpenAICompatibleRecognizer);
    expect(recognizer.isMock).toBe(false);
    expect(recognizer.model).toBe('whisper-test');
  });
});

describe('OpenAICompatibleRecognizer (against a local stub)', () => {
  let baseUrl = '';
  let lastRequest: { url: string; auth: string; body: string; type: string } | null = null;
  let status = 200;
  const server = createServer(async (request: IncomingMessage, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    lastRequest = {
      url: request.url ?? '',
      auth: request.headers.authorization ?? '',
      type: request.headers['content-type'] ?? '',
      body: Buffer.concat(chunks).toString('latin1'),
    };
    response.statusCode = status;
    response.setHeader('content-type', 'application/json');
    response.end(status === 200 ? JSON.stringify({ text: ' قفا نبك ' }) : '{"error":"nope"}');
  });

  beforeAll(async () => {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/`;
  });
  afterAll(() => new Promise<void>((done) => server.close(() => done())));

  const recognizer = () =>
    new OpenAICompatibleRecognizer({ baseUrl, apiKey: 'secret', model: 'whisper-test' });

  it('posts the clip as multipart with the model and Arabic language', async () => {
    status = 200;
    const output = await recognizer().transcribe({
      bytes: bytes(0x1a, 0x45, 0xdf, 0xa3),
      mimeType: 'audio/webm;codecs=opus',
      durationMs: 1200,
    });
    expect(output).toMatchObject({ text: 'قفا نبك', confidence: null });
    expect(lastRequest?.url).toBe('/v1/audio/transcriptions');
    expect(lastRequest?.auth).toBe('Bearer secret');
    expect(lastRequest?.type).toMatch(/^multipart\/form-data/);
    expect(lastRequest?.body).toContain('name="model"\r\n\r\nwhisper-test');
    expect(lastRequest?.body).toContain('name="language"\r\n\r\nar');
    expect(lastRequest?.body).toContain('filename="clip.webm"');
  });

  it('throws on provider errors', async () => {
    status = 500;
    await expect(
      recognizer().transcribe({ bytes: bytes(1), mimeType: 'audio/webm', durationMs: null }),
    ).rejects.toThrow(/500/);
  });
});
