// Copies the ONNX Runtime Web files the تسميع worker needs into public/asr/ort/ (git-ignored).
//   node scripts/sync-ort.mjs <app public dir>
// They come from the onnxruntime-web package pinned in package.json, whose integrity hash is in
// pnpm-lock.yaml, so the worker never loads code from a CDN whose bytes nothing checks.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';

const target = resolve(process.argv[2] ?? '');
if (!process.argv[2]) {
  console.error('Usage: sync-ort.mjs <app public dir>');
  process.exit(1);
}

// The package exports no package.json; find its dist/ folder from the main entry point.
let dist = dirname(createRequire(import.meta.url).resolve('onnxruntime-web'));
while (basename(dist) !== 'dist' && dirname(dist) !== dist) dist = dirname(dist);
const out = join(target, 'asr', 'ort');
mkdirSync(out, { recursive: true });
// The bundle is the module the worker imports; it loads the glue and the wasm next to itself.
for (const file of [
  'ort.wasm.bundle.min.mjs',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
]) {
  const from = join(dist, file);
  if (!existsSync(from)) throw new Error(`Missing ${from}. Run pnpm install.`);
  cpSync(from, join(out, file));
}
