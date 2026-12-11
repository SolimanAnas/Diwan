// Offline Arabic speech recogniser for تسميع (ES module Web Worker).
// Pipeline: 16 kHz audio -> NeMo-style mel spectrogram -> ONNX CTC model -> greedy decode -> text.
//
// Model: NVIDIA FastConformer Arabic (stt_ar_fastconformer_hybrid_large_pcd_v1.0, CTC head,
// uint8-quantised ONNX), licensed CC-BY-4.0: https://creativecommons.org/licenses/by/4.0/
// Export and pipeline adapted from yazinsai/offline-tarteel (via the Tasbee7 app).
// Nothing here leaves the device: the audio is decoded locally.

// Served from this origin (copied from the pinned npm package by scripts/sync-ort.mjs), so its
// bytes are the ones whose hash pnpm-lock.yaml records; never load executable code from a CDN.
import * as ort from './ort/ort.wasm.bundle.min.mjs';

// One thread avoids needing SharedArrayBuffer (cross-origin isolation headers).
ort.env.wasm.numThreads = 1;

const CACHE_NAME = 'diwan-tasmee-model-v1';

// Mel spectrogram constants (NeMo-compatible)
const SR = 16000,
  N_FFT = 512,
  HOP = 160,
  WIN = 400,
  N_MELS = 80;
const PREEMPH = 0.97,
  DITHER = 1e-5,
  LOG_GUARD = 1e-5;

let session = null;
let vocab = null;
let blankId = 1024;

// ── FFT (Cooley-Tukey radix-2, iterative) ────────────────────────────────────
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang),
      wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let uRe = 1,
        uIm = 0;
      for (let j = 0; j < len >> 1; j++) {
        const idx = i + j + (len >> 1);
        const vRe = re[idx] * uRe - im[idx] * uIm;
        const vIm = re[idx] * uIm + im[idx] * uRe;
        re[idx] = re[i + j] - vRe;
        im[idx] = im[i + j] - vIm;
        re[i + j] += vRe;
        im[i + j] += vIm;
        const tmp = uRe * wRe - uIm * wIm;
        uIm = uRe * wIm + uIm * wRe;
        uRe = tmp;
      }
    }
  }
}

// ── Hann window (periodic, matches NeMo) ─────────────────────────────────────
function makeHannWindow(n) {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / n));
  return w;
}

// ── Mel filter bank (HTK mel scale, Slaney normalization) ────────────────────
function makeMelFilters() {
  const hzToMel = (f) => 2595 * Math.log10(1 + f / 700);
  const melToHz = (m) => 700 * (Math.pow(10, m / 2595) - 1);
  const nBins = N_FFT / 2 + 1;
  const melMin = hzToMel(0),
    melMax = hzToMel(8000);

  const hzPts = new Array(N_MELS + 2);
  for (let i = 0; i <= N_MELS + 1; i++) {
    hzPts[i] = melToHz(melMin + ((melMax - melMin) * i) / (N_MELS + 1));
  }
  const bins = hzPts.map((f) => Math.floor(((N_FFT + 1) * f) / SR));

  const filters = new Float32Array(N_MELS * nBins);
  for (let m = 0; m < N_MELS; m++) {
    const norm = 2.0 / (hzPts[m + 2] - hzPts[m]);
    const lo = bins[m],
      mid = bins[m + 1],
      hi = bins[m + 2];
    for (let k = lo; k < mid; k++) filters[m * nBins + k] = (norm * (k - lo)) / (mid - lo);
    for (let k = mid; k < hi; k++) filters[m * nBins + k] = (norm * (hi - k)) / (hi - mid);
  }
  return filters;
}

const hannWin = makeHannWindow(WIN);
const melFilters = makeMelFilters();

// ── Compute mel spectrogram ───────────────────────────────────────────────────
function computeMelSpec(audio) {
  const a = new Float32Array(audio.length);
  for (let i = 0; i < audio.length; i++) a[i] = audio[i] + DITHER * (Math.random() * 2 - 1);
  for (let i = a.length - 1; i > 0; i--) a[i] -= PREEMPH * a[i - 1];

  const nFrames = Math.max(1, Math.floor((a.length - WIN) / HOP) + 1);
  const nBins = N_FFT / 2 + 1;
  const re = new Float32Array(N_FFT);
  const im = new Float32Array(N_FFT);
  const power = new Float32Array(nFrames * nBins);

  for (let f = 0; f < nFrames; f++) {
    re.fill(0);
    im.fill(0);
    const start = f * HOP;
    for (let j = 0; j < WIN && start + j < a.length; j++) re[j] = a[start + j] * hannWin[j];
    fft(re, im);
    for (let k = 0; k < nBins; k++) power[f * nBins + k] = re[k] * re[k] + im[k] * im[k];
  }

  const mel = new Float32Array(N_MELS * nFrames);
  for (let m = 0; m < N_MELS; m++) {
    let sum = 0;
    for (let t = 0; t < nFrames; t++) {
      let v = 0;
      for (let k = 0; k < nBins; k++) v += melFilters[m * nBins + k] * power[t * nBins + k];
      v = Math.log(v + LOG_GUARD);
      mel[m * nFrames + t] = v;
      sum += v;
    }
    const mean = sum / nFrames;
    let sumSq = 0;
    for (let t = 0; t < nFrames; t++)
      sumSq += (mel[m * nFrames + t] - mean) * (mel[m * nFrames + t] - mean);
    const std = Math.sqrt(sumSq / nFrames) || 1e-10;
    for (let t = 0; t < nFrames; t++) mel[m * nFrames + t] = (mel[m * nFrames + t] - mean) / std;
  }

  return { features: mel, timeFrames: nFrames };
}

// ── CTC greedy decoder ────────────────────────────────────────────────────────
function ctcDecode(logprobs, T) {
  const vocabSize = logprobs.length / T;
  const tokens = [];
  let prev = -1;
  for (let t = 0; t < T; t++) {
    let maxVal = -Infinity,
      maxIdx = 0;
    const offset = t * vocabSize;
    for (let v = 0; v < vocabSize; v++) {
      if (logprobs[offset + v] > maxVal) {
        maxVal = logprobs[offset + v];
        maxIdx = v;
      }
    }
    if (maxIdx !== prev && maxIdx !== blankId) tokens.push(maxIdx);
    prev = maxIdx;
  }
  // U+2581 is the word-boundary token used in BPE
  return tokens
    .map((id) => vocab[String(id)] || '')
    .join('')
    .replace(/▁/g, ' ')
    .trim();
}

// ── Model download with progress ──────────────────────────────────────────────
async function fetchWithProgress(url, onProgress) {
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const total = Number(response.headers.get('content-length') || 0);
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (total > 0) onProgress(received / total);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes.buffer;
}

async function loadModel(urls) {
  const cache = await caches.open(CACHE_NAME);
  const key = urls[0];
  const cached = await cache.match(key);
  if (cached) {
    self.postMessage({ type: 'loading', progress: 0.95 });
    return cached.arrayBuffer();
  }
  let lastError = null;
  for (const url of urls) {
    try {
      const buffer = await fetchWithProgress(url, (fraction) =>
        self.postMessage({ type: 'loading', progress: fraction * 0.92 }),
      );
      await cache.put(
        key,
        new Response(new Uint8Array(buffer), {
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
      return buffer;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('model download failed');
}

async function init({ modelUrls, vocabUrl }) {
  try {
    self.postMessage({ type: 'loading', progress: 0 });
    const vocabResponse = await fetch(vocabUrl);
    if (!vocabResponse.ok) throw new Error('vocab ' + vocabResponse.status);
    vocab = await vocabResponse.json();
    blankId = Math.max(...Object.keys(vocab).map(Number));
    const buffer = await loadModel(modelUrls);
    self.postMessage({ type: 'loading', progress: 0.98 });
    session = await ort.InferenceSession.create(buffer, { executionProviders: ['wasm'] });
    self.postMessage({ type: 'ready' });
  } catch (error) {
    self.postMessage({ type: 'error', message: (error && error.message) || String(error) });
  }
}

// ── Transcribe (one window of audio at a time; late windows are dropped) ─────
let busy = false;
async function transcribe(audio, seq) {
  if (!session || busy) return;
  busy = true;
  try {
    const { features, timeFrames } = computeMelSpec(audio);
    const input = new ort.Tensor('float32', features, [1, N_MELS, timeFrames]);
    const length = new ort.Tensor('int64', BigInt64Array.from([BigInt(timeFrames)]), [1]);
    const out = await session.run({
      [session.inputNames[0]]: input,
      [session.inputNames[1]]: length,
    });
    const logprobs = out[session.outputNames[0]];
    const T = logprobs.dims[1];
    const size = logprobs.dims[2];
    self.postMessage({
      type: 'transcript',
      seq,
      text: ctcDecode(logprobs.data.subarray(0, T * size), T),
    });
  } catch (error) {
    self.postMessage({ type: 'error', message: (error && error.message) || String(error) });
  }
  busy = false;
}

self.onmessage = (event) => {
  const { type } = event.data;
  if (type === 'init') void init(event.data);
  else if (type === 'transcribe') void transcribe(event.data.audio, event.data.seq);
};
