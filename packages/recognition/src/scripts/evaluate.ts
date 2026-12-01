/**
 * Evaluate the configured speech provider on a consented recording set:
 *
 *   pnpm eval:asr --manifest path/to/manifest.json [--out report.json]
 *
 * Each clip goes through the same pipeline players use: the provider
 * (SPEECH_PROVIDER, see .env.example) → corpus retrieval → matcher. The
 * report gives CER/WER, top-1/top-5 identification, the false-"verified"
 * rate, and latency. Recordings must have been made with audio_evaluation
 * consent; the manifest has to say how.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { normalizeForSearch, phoneticKey, splitVerse } from '@workspace/arabic';
import { createDatabase, requireDatabaseUrl } from '@workspace/db';
import { retrieveVerseCandidates } from '@workspace/db/retrieval';
import { matchVerse } from '@workspace/matching';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { baseMimeType, sniffAudioType } from '../audio';
import { evaluate, evaluationManifestSchema, type EvaluationReport } from '../evaluate';
import { createRecognizer } from '../registry';

const rootEnv = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { values } = parseArgs({
  options: { manifest: { type: 'string' }, out: { type: 'string' } },
});
if (!values.manifest) {
  console.error('Usage: pnpm eval:asr --manifest <manifest.json> [--out <report.json>]');
  process.exit(2);
}

// pnpm runs package scripts from the package directory; resolve paths from where
// the command was typed.
const cwd = process.env.INIT_CWD ?? process.cwd();
const manifestPath = resolve(cwd, values.manifest);
const manifest = evaluationManifestSchema.parse(
  JSON.parse(await readFile(manifestPath, 'utf8')) as unknown,
);
const recognizer = createRecognizer(process.env);
const { db, close } = createDatabase(requireDatabaseUrl());

try {
  if (recognizer.isMock) {
    console.warn(`Provider "${recognizer.id}" is a mock: expect every clip to be unrecognised.`);
  }
  const { summary, results } = await evaluate(manifest, {
    recognizer,
    loadClip: async (item) => {
      const bytes = new Uint8Array(await readFile(resolve(dirname(manifestPath), item.audio)));
      const type = sniffAudioType(bytes);
      if (!type) throw new Error(`${item.audio}: not a supported audio container`);
      return { bytes, mimeType: baseMimeType(type), durationMs: null };
    },
    identify: async (text) => {
      const whole = normalizeForSearch(text);
      if (whole.length < 4) return { decision: 'none', ranked: [] };
      const rows = await retrieveVerseCandidates(db, whole, phoneticKey(whole));
      const result = matchVerse(splitVerse(text), rows);
      return {
        decision: result.decision,
        ranked: [result.best, ...result.alternatives]
          .filter((entry) => entry !== null)
          .map((entry) => entry.candidate.id),
      };
    },
  });

  const report: EvaluationReport = {
    manifest: manifest.name,
    ranAt: new Date().toISOString(),
    summary,
    results,
  };
  const percent = (value: number | null) => (value === null ? '—' : `${(value * 100).toFixed(1)}%`);
  console.table({
    provider: `${summary.provider} (${summary.model})${summary.isMock ? ' [mock]' : ''}`,
    items: `${summary.items} (${summary.errors} errors)`,
    CER: percent(summary.cer),
    WER: percent(summary.wer),
    'top-1': percent(summary.top1Accuracy),
    'top-5': percent(summary.top5Accuracy),
    'no match': percent(summary.noMatchRate),
    'false verified': percent(summary.falseVerifiedRate),
    'latency p50/p95': `${summary.latencyP50Ms ?? '—'} / ${summary.latencyP95Ms ?? '—'} ms`,
  });
  if (values.out) {
    await writeFile(resolve(cwd, values.out), `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Report written to ${values.out}`);
  }
} finally {
  await close();
}
