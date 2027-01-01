/* Dedicated Web Worker for Diwan's read-only OPFS SQLite archive. */

let sqlite3 = null;
let poolUtil = null;
let db = null;
let activeInfo = null;
let basePath = '';
let installAbort = null;

// Minimal streaming SHA-256 (0 large buffer allocations, works on 200MB+ files in Safari/mobile)
class StreamingSha256 {
  constructor() {
    this.h = new Uint32Array([
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
      0x5be0cd19,
    ]);
    this.k = new Uint32Array([
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
      0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
      0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
      0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
      0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
      0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
      0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
      0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
      0xc67178f2,
    ]);
    this.buf = new Uint8Array(64);
    this.bufLen = 0;
    this.totalBytes = 0;
    this.w = new Uint32Array(64);
  }

  compress(block, offset) {
    const w = this.w;
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] = (block[j] << 24) | (block[j + 1] << 16) | (block[j + 2] << 8) | block[j + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = this.h;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + this.k[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    this.h[0] = (this.h[0] + a) >>> 0;
    this.h[1] = (this.h[1] + b) >>> 0;
    this.h[2] = (this.h[2] + c) >>> 0;
    this.h[3] = (this.h[3] + d) >>> 0;
    this.h[4] = (this.h[4] + e) >>> 0;
    this.h[5] = (this.h[5] + f) >>> 0;
    this.h[6] = (this.h[6] + g) >>> 0;
    this.h[7] = (this.h[7] + h) >>> 0;
  }

  update(chunk) {
    this.totalBytes += chunk.byteLength;
    let offset = 0;
    if (this.bufLen > 0) {
      const take = Math.min(64 - this.bufLen, chunk.byteLength);
      this.buf.set(chunk.subarray(0, take), this.bufLen);
      this.bufLen += take;
      offset += take;
      if (this.bufLen === 64) {
        this.compress(this.buf, 0);
        this.bufLen = 0;
      }
    }
    while (offset + 64 <= chunk.byteLength) {
      this.compress(chunk, offset);
      offset += 64;
    }
    if (offset < chunk.byteLength) {
      this.buf.set(chunk.subarray(offset), 0);
      this.bufLen = chunk.byteLength - offset;
    }
  }

  digestHex() {
    const bitLen = this.totalBytes * 8;
    const padLen = this.bufLen < 56 ? 56 - this.bufLen : 120 - this.bufLen;
    const pad = new Uint8Array(padLen + 8);
    pad[0] = 0x80;
    const view = new DataView(pad.buffer);
    view.setUint32(padLen, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(padLen + 4, bitLen >>> 0, false);
    this.update(pad);
    return Array.from(this.h, (v) => v.toString(16).padStart(8, '0')).join('');
  }
}

async function getDownloadDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle('diwan-sqlite-cache', { create: true });
}

async function readJsonFile(dir, name) {
  try {
    const handle = await dir.getFileHandle(name);
    const file = await handle.getFile();
    return JSON.parse(await file.text());
  } catch {
    return null;
  }
}

async function writeJsonFile(dir, name, data) {
  const handle = await dir.getFileHandle(name, { create: true });
  const sah = await handle.createSyncAccessHandle();
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    sah.truncate(0);
    sah.write(bytes, { at: 0 });
    sah.flush();
  } finally {
    await sah.close();
  }
}

async function ensureRuntime(configuredBasePath) {
  if (configuredBasePath !== undefined) basePath = configuredBasePath;
  if (poolUtil) {
    await poolUtil.unpauseVfs();
    return;
  }

  if (!navigator.storage?.getDirectory) {
    throw new Error('OPFS غير مدعوم في هذا المتصفح أو في وضع التصفح الخاص.');
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('المتصفح لا يدعم فك ضغط gzip محليًا.');
  }

  const mod = await import(`${basePath}/sqlite/index.mjs`);
  const init = mod.default || globalThis.sqlite3InitModule;
  sqlite3 ??= await init({
    locateFile: (file) => `${basePath}/sqlite/${file}`,
  });
  poolUtil = await installPoolWithRetry();
}

// The SAH pool takes an exclusive lock on its files. A tab that was just closed or reloaded
// (or a worker still shutting down) can hold it for a moment, so a lock error is retried for a
// few seconds instead of being reported as a missing or unusable archive.
function isLockError(err) {
  const text = `${err?.name ?? ''} ${err?.message ?? ''}`;
  return /NoModificationAllowed|Access Handle|createSyncAccessHandle|locked|in use/i.test(text);
}

async function installPoolWithRetry() {
  const waits = [150, 300, 600, 1000, 1500, 2000, 2500];
  for (let attempt = 0; ; attempt++) {
    try {
      // A failed install is cached by the library; forceReinit makes the next attempt real.
      return await sqlite3.installOpfsSAHPoolVfs({
        name: 'diwan-opfs',
        initialCapacity: 4,
        preserveOnInitFailure: true,
        forceReinitIfPreviouslyFailed: true,
      });
    } catch (err) {
      if (!isLockError(err) || attempt >= waits.length) throw err;
      await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
    }
  }
}

// The newest archive schema this worker can read. A manifest or an installed
// archive with a higher number is refused instead of being queried blindly.
const SUPPORTED_SCHEMA_VERSION = 1;
// Far above the real archive (about 220 MB compressed, 640 MB unpacked).
const MAX_ARCHIVE_BYTES = 4_000_000_000;
const REQUIRED_TABLES = [
  'meta',
  'poets',
  'poems',
  'verses',
  'verses_fts',
  'sources',
  'eras',
  'meters',
];

/**
 * Check that an opened archive database is really usable: the expected tables
 * exist, its version row matches, and its row counts match what was installed
 * (a truncated or half-evicted file fails here). Returns a reason, or null.
 */
function validateOpenDb(database, expected) {
  try {
    const names = new Set(
      database
        .selectObjects("SELECT name FROM sqlite_master WHERE type IN ('table','view')")
        .map((r) => r.name),
    );
    const missing = REQUIRED_TABLES.filter((t) => !names.has(t));
    if (missing.length) return `جداول ناقصة في الأرشيف المحلي (${missing.join('، ')}).`;
    const ver = database.selectObjects("SELECT value FROM meta WHERE key = 'version'")[0];
    if (!ver || (expected.version && ver.value !== expected.version)) {
      return 'إصدار الأرشيف المحلي غير مطابق للمسجّل.';
    }
    const schema = database
      .selectObjects("SELECT value FROM meta WHERE key IN ('schema_version', 'schemaVersion')")
      .at(0);
    if (schema && Number(schema.value) > SUPPORTED_SCHEMA_VERSION) {
      return 'الأرشيف المحلي بصيغة أحدث مما يدعمه هذا التطبيق. حدّث التطبيق.';
    }
    if (expected.counts) {
      for (const table of ['poets', 'poems', 'verses']) {
        const row = database.selectObjects(`SELECT COUNT(*) AS n FROM ${table}`)[0];
        if (!row || Number(row.n) !== Number(expected.counts[table])) {
          return 'الأرشيف المحلي ناقص أو تالف (عدد السجلات لا يطابق المتوقع).';
        }
      }
    }
    return null;
  } catch (err) {
    return `تعذّر قراءة الأرشيف المحلي (${err instanceof Error ? err.message : String(err)}).`;
  }
}

// Set when the stored archive failed validation; cleared by remove or a fresh install.
let damage = null;

/** Delete database files that are not the active one (left by a crash mid-update). */
// poolUtil.unlink is synchronous and returns a boolean; cleanup must never throw.
function safeUnlink(name) {
  try {
    return poolUtil.unlink(name);
  } catch {
    return false;
  }
}

async function removeOrphanDbs(keepName) {
  if (!poolUtil || installAbort) return;
  try {
    for (const name of poolUtil.getFileNames()) {
      if (name !== keepName) safeUnlink(name);
    }
  } catch {
    // Best effort: leftovers are retried at the next start.
  }
}

async function openActiveDbIfPresent(validate = false) {
  const dir = await getDownloadDir();
  const active = await readJsonFile(dir, 'active.json');
  if (!active || !active.dbName) {
    // No active archive. Anything else in the pool is an orphan.
    damage = null;
    activeInfo = null;
    facetsCache = null;
    await removeOrphanDbs(null);
    return null;
  }
  const changed =
    !activeInfo ||
    active.installedAt !== activeInfo.installedAt ||
    active.dbName !== activeInfo.dbName;
  if (changed) facetsCache = null;
  if (Number(active.schemaVersion ?? 1) > SUPPORTED_SCHEMA_VERSION) {
    damage = 'الأرشيف المحلي بصيغة أحدث مما يدعمه هذا التطبيق. حدّث التطبيق.';
    return null;
  }
  let opened = null;
  try {
    opened = new poolUtil.OpfsSAHPoolDb(active.dbName, 'r');
  } catch (err) {
    if (isLockError(err)) throw err;
    damage = 'ملف الأرشيف المحلي مفقود (ربما حذفه المتصفح لتوفير المساحة).';
    db = null;
    activeInfo = null;
    return null;
  }
  const problem = validate || changed || damage ? validateOpenDb(opened, active) : null;
  if (problem) {
    opened.close();
    damage = problem;
    db = null;
    activeInfo = null;
    return null;
  }
  damage = null;
  db = opened;
  activeInfo = active;
  await removeOrphanDbs(active.dbName);
  return active;
}

function queryRows(sql, bind = []) {
  if (!db) throw new Error('قاعدة البيانات غير مثبّتة.');
  return db.selectObjects(sql, bind);
}

function queryOne(sql, bind = []) {
  const rows = queryRows(sql, bind);
  return rows[0] ?? null;
}

function emitProgress(payload) {
  globalThis.postMessage({ type: 'progress', payload });
}

/**
 * The manifest is downloaded, so its fields are checked before they name a file or size a
 * download. The checksum proves the archive matches the manifest, not who published it.
 */
function checkManifest(manifest) {
  const size = (value) => Number.isSafeInteger(value) && value > 0 && value <= MAX_ARCHIVE_BYTES;
  const valid =
    typeof manifest?.version === 'string' &&
    /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(manifest.version) &&
    size(manifest.compressedBytes) &&
    size(manifest.uncompressedBytes) &&
    /^[0-9a-f]{64}$/u.test(manifest.compressedSha256 ?? '');
  if (!valid) throw new Error('بيانات إصدار الأرشيف غير صالحة.');
}

async function handleInstall({ manifest, archiveUrl }) {
  if (Number(manifest.schemaVersion ?? 1) > SUPPORTED_SCHEMA_VERSION) {
    throw new Error('هذا الإصدار من الأرشيف يحتاج تحديث التطبيق أولًا.');
  }
  checkManifest(manifest);

  installAbort = new AbortController();
  const dir = await getDownloadDir();
  const partMeta = await readJsonFile(dir, 'part-meta.json');
  const partHandle = await dir.getFileHandle('diwan.db.gz.part', { create: true });
  let sah;
  let offset = 0;
  try {
    sah = await partHandle.createSyncAccessHandle();
    const existingSize = sah.getSize();
    if (
      partMeta?.version === manifest.version &&
      partMeta.compressedBytes === manifest.compressedBytes &&
      manifest.compressedSha256 &&
      partMeta.compressedSha256 === manifest.compressedSha256 &&
      existingSize > 0 &&
      existingSize <= manifest.compressedBytes
    ) {
      offset = existingSize;
    } else {
      sah.truncate(0);
      await writeJsonFile(dir, 'part-meta.json', {
        version: manifest.version,
        compressedBytes: manifest.compressedBytes,
        compressedSha256: manifest.compressedSha256,
      });
    }

    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      const available = (est.quota ?? 0) - (est.usage ?? 0);
      const remainingDownload = Math.max(0, manifest.compressedBytes - offset);
      // est.usage already includes the currently active DB and any partial .gz.part,
      // which both stay on disk until the new DB is activated, so only the remaining
      // download and the new uncompressed DB are added.
      const needed = remainingDownload + manifest.uncompressedBytes + 32_000_000;
      if (est.quota && available < needed) {
        throw new Error('المساحة التخزينية المتاحة غير كافية لتحميل المكتبة الكاملة.');
      }
    }

    if (offset < manifest.compressedBytes) {
      const headers = offset > 0 ? { Range: `bytes=${offset}-` } : {};
      const res = await fetch(archiveUrl, { headers, signal: installAbort.signal });
      if (!res.ok && res.status !== 206) {
        throw new Error(`فشل تحميل قاعدة البيانات (${res.status}).`);
      }
      if (res.status === 200 && offset > 0) {
        // Server ignored Range header; restart from 0 cleanly.
        offset = 0;
        sah.truncate(0);
      }

      const reader = res.body.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (offset + value.byteLength > manifest.compressedBytes) {
          // Not the announced file: stop instead of filling the device.
          await reader.cancel().catch(() => {});
          sah.truncate(0);
          throw new Error('حجم الملف المحمّل لا يطابق الحجم المتوقع.');
        }
        sah.write(value, { at: offset });
        offset += value.byteLength;
        emitProgress({
          phase: 'downloading',
          downloadedBytes: offset,
          totalBytes: manifest.compressedBytes,
        });
      }
      sah.flush();
    }

    emitProgress({
      phase: 'verifying',
      downloadedBytes: offset,
      totalBytes: manifest.compressedBytes,
    });

    const totalSize = sah.getSize();
    if (totalSize !== manifest.compressedBytes) {
      // Keep a short partial for the next resume; discard an oversized response.
      if (totalSize > manifest.compressedBytes) sah.truncate(0);
      throw new Error('حجم الملف المحمّل لا يطابق الحجم المتوقع.');
    }
    const hasher = new StreamingSha256();
    const readBuf = new Uint8Array(262144);
    for (let pos = 0; pos < totalSize;) {
      const n = sah.read(readBuf, { at: pos });
      if (n <= 0) break;
      hasher.update(readBuf.subarray(0, n));
      pos += n;
    }
    const actualGzSha = hasher.digestHex();
    if (manifest.compressedSha256 && actualGzSha !== manifest.compressedSha256) {
      sah.truncate(0);
      throw new Error('فشل التحقق من سلامة الملف المحمّل (SHA-256).');
    }

    emitProgress({
      phase: 'decompressing',
      downloadedBytes: 0,
      totalBytes: manifest.uncompressedBytes,
    });

    let readPos = 0;
    const compressedStream = new ReadableStream({
      pull(controller) {
        if (readPos >= totalSize) {
          controller.close();
          return;
        }
        const chunk = new Uint8Array(Math.min(262144, totalSize - readPos));
        const n = sah.read(chunk, { at: readPos });
        if (n <= 0) {
          controller.close();
          return;
        }
        readPos += n;
        controller.enqueue(n === chunk.byteLength ? chunk : chunk.subarray(0, n));
      },
    });

    const decompressedReader = compressedStream
      .pipeThrough(new DecompressionStream('gzip'))
      .getReader();

    const dbName = `/diwan-${manifest.version}-${crypto.randomUUID()}.db`;
    let writtenDbBytes = 0;
    await poolUtil.importDb(dbName, async () => {
      const { value, done } = await decompressedReader.read();
      if (done) return undefined;
      writtenDbBytes += value.byteLength;
      if (writtenDbBytes > manifest.uncompressedBytes) {
        await decompressedReader.cancel().catch(() => {});
        throw new Error('حجم قاعدة البيانات لا يطابق الحجم المتوقع.');
      }
      emitProgress({
        phase: 'decompressing',
        downloadedBytes: writtenDbBytes,
        totalBytes: manifest.uncompressedBytes,
      });
      return value;
    });

    // the downloaded .gz is already verified by SHA-256, gzip itself checks CRC32 and length while decompressing, and the meta version row is checked below, so hashing the 642 MB database again only cost time on phones.

    emitProgress({
      phase: 'activating',
      downloadedBytes: writtenDbBytes,
      totalBytes: manifest.uncompressedBytes,
    });

    const testDb = new poolUtil.OpfsSAHPoolDb(dbName, 'r');
    const problem = validateOpenDb(testDb, { version: manifest.version, counts: manifest.counts });
    if (problem) {
      testDb.close();
      safeUnlink(dbName);
      throw new Error(`بيانات قاعدة البيانات غير مطابقة للإصدار المتوقع. ${problem}`);
    }

    const oldDbName = activeInfo?.dbName;
    if (db) {
      db.close();
      db = null;
    }
    facetsCache = null;
    db = testDb;
    activeInfo = {
      dbName,
      version: manifest.version,
      schemaVersion: manifest.schemaVersion ?? 1,
      counts: manifest.counts,
      installedAt: new Date().toISOString(),
    };
    await writeJsonFile(dir, 'active.json', activeInfo);
    damage = null;
    if (oldDbName && oldDbName !== dbName) {
      safeUnlink(oldDbName);
    }
    sah.truncate(0);
    sah.close();
    sah = null;
    await dir.removeEntry('diwan.db.gz.part').catch(() => {});
    await dir.removeEntry('part-meta.json').catch(() => {});
    installAbort = null;
    await removeOrphanDbs(dbName);
    return activeInfo;
  } finally {
    installAbort = null;
    try {
      sah?.close();
    } catch {
      // ignore
    }
  }
}

async function handleRemove() {
  if (db) {
    db.close();
    db = null;
  }
  const dir = await getDownloadDir();
  if (activeInfo?.dbName && poolUtil) {
    safeUnlink(activeInfo.dbName);
  }
  activeInfo = null;
  damage = null;
  facetsCache = null;
  await removeOrphanDbs(null);
  await dir.removeEntry('active.json').catch(() => {});
  await dir.removeEntry('diwan.db.gz.part').catch(() => {});
  await dir.removeEntry('part-meta.json').catch(() => {});
  return { removed: true };
}

// attached Arabic proclitics (wa/fa/bi/li/ka/al combinations) so a word also matches when written with a prefix; exact mode matches whole words only.
const ARABIC_PREFIXES = [
  '',
  'و',
  'ف',
  'ب',
  'ل',
  'ك',
  'وب',
  'ول',
  'فب',
  'فل',
  'وك',
  'فك',
  'لل',
  'ال',
  'وال',
  'فال',
  'بال',
  'كال',
  'وبال',
  'فبال',
  'وكال',
  'ولل',
  'فلل',
];

function buildFtsMatch(normQuery, exact = false) {
  const tokens = normQuery
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/"/g, '""'));
  if (tokens.length === 0) return '';
  if (exact) return `"${tokens.join(' ')}"`;
  const [first, ...rest] = tokens;
  return ARABIC_PREFIXES.map((p) => `"${[p + first, ...rest].join(' ')}"*`).join(' OR ');
}

// Use the existing FTS index to find candidates, then require the entire normalized verse.
function handleExactVerseSource(qNorm) {
  if (typeof qNorm !== 'string' || qNorm.length < 4 || qNorm.length > 1000) return null;
  const rows = queryRows(
    `WITH candidates AS (
      SELECT pm.slug AS poemSlug, pm.title_ar AS poemTitle, v.position,
             pt.slug AS poetSlug, pt.name_ar AS poetName,
             ROW_NUMBER() OVER (
               PARTITION BY pt.id ORDER BY pm.verification_status = 'verified' DESC,
               pm.slug, v.position
             ) AS edition
      FROM verses_fts f
      JOIN verses v ON v.id = f.rowid
      JOIN poems pm ON pm.id = v.poem_id
      LEFT JOIN poets pt ON pt.id = pm.poet_id
      WHERE verses_fts MATCH ? AND v.text_norm = ?
        AND pm.verification_status <> 'rejected'
        AND pm.rights_status IN ('public_domain', 'licensed')
    )
    SELECT poemSlug, poemTitle, position, poetSlug, poetName
    FROM candidates WHERE edition = 1 LIMIT 2`,
    [buildFtsMatch(qNorm, true), qNorm],
  );
  return rows.length ? { ...rows[0], disputed: rows.length > 1 } : null;
}

function handleSearch(params) {
  const {
    qNorm = '',
    exact = false,
    wordPatterns = [],
    phraseVariants = [qNorm],
    relaxedWordPatterns = [],
    era = '',
    meter = '',
    rhyme = '',
    start = '',
    poet = '',
    verified = false,
    page = 1,
    pageSize = 25,
  } = params;
  const where = ['1 = 1'];
  const bind = [];

  if (era) {
    const filter = archiveEraFilter(era);
    where.push(filter.sql);
    bind.push(...filter.bind);
  }
  if (meter) {
    where.push('pm.meter_slug = ?');
    bind.push(meter);
  }
  if (rhyme) {
    where.push('v.rhyme_letter = ?');
    bind.push(rhyme);
  }
  if (start) {
    where.push('v.first_letter = ?');
    bind.push(start);
  }
  if (poet) {
    where.push('pt.slug = ?');
    bind.push(poet);
  }
  if (verified) {
    where.push("pm.verification_status = 'verified'");
  }

  function buildWordFts(groups) {
    return groups
      .map(
        (patterns) =>
          '(' +
          patterns
            .map((pattern) => '"' + pattern.replace(/%/g, '').trim().replace(/"/g, '""') + '"')
            .join(' OR ') +
          ')',
      )
      .join(' AND ');
  }
  for (const patterns of wordPatterns) {
    where.push('(' + patterns.map(() => "(' ' || v.text_norm || ' ') LIKE ?").join(' OR ') + ')');
    bind.push(...patterns);
  }
  const ftsQuery = wordPatterns.length
    ? buildWordFts(wordPatterns)
    : phraseVariants
        .map((variant) => buildFtsMatch(variant, exact))
        .filter(Boolean)
        .map((match) => '(' + match + ')')
        .join(' OR ');
  const joinFts = ftsQuery ? 'JOIN verses_fts f ON f.rowid = v.id' : '';
  if (ftsQuery) {
    where.push('verses_fts MATCH ?');
    bind.push(ftsQuery);
  }

  const whereSql = where.join(' AND ');
  const countSql = `
    SELECT COUNT(*) AS total
    FROM verses v
    ${joinFts}
    JOIN poems pm ON pm.id = v.poem_id
    LEFT JOIN poets pt ON pt.id = pm.poet_id
    WHERE ${whereSql}
  `;
  const total = queryOne(countSql, bind)?.total ?? 0;
  if (!total && !exact && !wordPatterns.length && qNorm.includes(' ')) {
    const relaxed = handleSearch({
      ...params,
      wordPatterns: relaxedWordPatterns.length
        ? relaxedWordPatterns
        : [...new Set(qNorm.split(/\s+/).filter(Boolean))].map((word) => ['% ' + word + ' %']),
    });
    return { ...relaxed, relaxedWords: relaxed.total > 0 };
  }

  const offset = (page - 1) * pageSize;
  const orderSql = ftsQuery
    ? 'ORDER BY f.rank, pm.slug, v.position'
    : 'ORDER BY pt.name_norm, pm.slug, v.position';
  const rowsSql = `
    SELECT v.uuid AS id, v.sadr, v.ajuz, v.position, v.source_line AS sourceLine,
           pm.slug AS poemSlug, pm.title_ar AS poemTitle, pm.verification_status AS verificationStatus,
           pt.slug AS poetSlug, pt.name_ar AS poetName, m.name_ar AS meterName
    FROM verses v
    ${joinFts}
    JOIN poems pm ON pm.id = v.poem_id
    LEFT JOIN poets pt ON pt.id = pm.poet_id
    LEFT JOIN meters m ON m.slug = pm.meter_slug
    WHERE ${whereSql}
    ${orderSql}
    LIMIT ? OFFSET ?
  `;
  const hits = queryRows(rowsSql, [...bind, pageSize, offset]);
  return { total, hits, hasMore: offset + hits.length < total };
}

// Editorial corrections are supplied by the app. The installed database stays read-only.
let poetEraCorrections = new Map();
let poetEraLabels = new Map();

function effectivePoetEra(slug) {
  const era = poetEraCorrections.get(slug);
  const details = poetEraLabels.get(era);
  return details ? { eraSlug: era, eraName: details.nameAr, eraOrder: details.order } : null;
}

function archiveEraFilter(era) {
  const incoming = [];
  const corrected = [];
  for (const [slug, target] of poetEraCorrections) {
    corrected.push(slug);
    if (target === era) incoming.push(slug);
  }
  const placeholders = (values) => values.map(() => '?').join(', ');
  const original = corrected.length
    ? `(pt.era_slug = ? AND pt.slug NOT IN (${placeholders(corrected)}))`
    : 'pt.era_slug = ?';
  return incoming.length
    ? {
        sql: `(${original} OR pt.slug IN (${placeholders(incoming)}))`,
        bind: [era, ...corrected, ...incoming],
      }
    : { sql: original, bind: [era, ...corrected] };
}

// Facet lists scan the whole archive (every verse for rhymes and first letters), so they
// are computed once per installed database and kept until it changes.
let facetsCache = null;

function handleFacets() {
  if (facetsCache) return facetsCache;
  const meters = queryRows(`
    SELECT m.slug, m.name_ar AS nameAr, COUNT(v.id) AS verseCount
    FROM meters m
    JOIN poems pm ON pm.meter_slug = m.slug
    JOIN verses v ON v.poem_id = pm.id
    GROUP BY m.slug
    ORDER BY m.sort_order
  `);
  const rhymes = queryRows(`
    SELECT rhyme_letter AS letter, COUNT(*) AS verseCount
    FROM verses WHERE rhyme_letter IS NOT NULL
    GROUP BY rhyme_letter ORDER BY rhyme_letter ASC
  `);
  const popularRhymes = queryRows(`
    SELECT v.rhyme_letter AS letter, COUNT(*) AS verseCount
    FROM verses v
    JOIN poems pm ON pm.id = v.poem_id
    WHERE v.rhyme_letter IS NOT NULL AND pm.verification_status = 'verified'
    GROUP BY v.rhyme_letter ORDER BY v.rhyme_letter ASC
  `);
  const starts = queryRows(`
    SELECT first_letter AS letter, COUNT(*) AS verseCount
    FROM verses GROUP BY first_letter ORDER BY first_letter ASC
  `);
  const popularStarts = queryRows(`
    SELECT v.first_letter AS letter, COUNT(*) AS verseCount
    FROM verses v
    JOIN poems pm ON pm.id = v.poem_id
    WHERE pm.verification_status = 'verified'
    GROUP BY v.first_letter ORDER BY v.first_letter ASC
  `);
  const poets = queryRows(`
    SELECT pt.slug, pt.name_ar AS nameAr, pt.era_slug AS eraSlug, e.name_ar AS eraName, e.sort_order AS eraOrder,
           pt.death_year_ah AS deathYearAh, pt.death_year_ce AS deathYearCe,
           COUNT(pm.id) AS poemCount
    FROM poets pt
    JOIN poems pm ON pm.poet_id = pt.id
    LEFT JOIN eras e ON e.slug = pt.era_slug
    GROUP BY pt.id
    ORDER BY pt.name_norm ASC
  `);
  const meterRows = queryRows(`
    SELECT DISTINCT pt.slug, pm.meter_slug AS meterSlug
    FROM poets pt JOIN poems pm ON pm.poet_id = pt.id
    WHERE pm.meter_slug IS NOT NULL
  `);
  const byPoet = new Map();
  for (const row of meterRows) {
    const slugs = byPoet.get(row.slug) ?? [];
    slugs.push(row.meterSlug);
    byPoet.set(row.slug, slugs);
  }
  const effectivePoets = poets.map((poet) => {
    const era = effectivePoetEra(poet.slug);
    return { ...poet, ...era, meterSlugs: byPoet.get(poet.slug) ?? [] };
  });
  const eras = [
    ...new Map(
      effectivePoets
        .filter((poet) => poet.eraSlug)
        .map((poet) => {
          return [
            poet.eraSlug,
            {
              slug: poet.eraSlug,
              nameAr: poet.eraName,
              order: poet.eraOrder ?? 999,
            },
          ];
        }),
    ).values(),
  ]
    .sort((a, b) => a.order - b.order)
    .map(({ slug, nameAr }) => ({ slug, nameAr }));
  facetsCache = {
    eras,
    meters,
    rhymes,
    popularRhymes,
    starts,
    popularStarts,
    poets: effectivePoets,
  };
  return facetsCache;
}

function handleGetPoet(slug, page, pageSize = 50) {
  const poet = queryOne(
    `SELECT pt.*, e.name_ar AS eraName FROM poets pt LEFT JOIN eras e ON e.slug = pt.era_slug WHERE pt.slug = ?`,
    [slug],
  );
  if (!poet) return null;
  const total = queryOne('SELECT COUNT(*) AS n FROM poems WHERE poet_id = ?', [poet.id])?.n ?? 0;
  // Pages sends only the slug and renders the full list. Keep that contract
  // for cached static clients; the web client always requests a page.
  const size = page === undefined ? -1 : Math.min(Math.max(Number(pageSize) || 50, 1), 200);
  const offset = page === undefined ? 0 : (Math.max(Number(page) || 1, 1) - 1) * size;
  // The page is cut first, then the per-poem counts and first verses are read for those
  // rows only, so a poet with thousands of poems costs one page of work, not all of them.
  const poems = queryRows(
    `SELECT pm.slug, pm.title_ar AS titleAr, m.name_ar AS meterName, pm.rhyme_letter AS rhymeLetter,
            pm.completeness, pm.verification_status AS verificationStatus,
            (SELECT COUNT(*) FROM verses v WHERE v.poem_id = pm.id) AS verseCount,
            (SELECT v.sadr FROM verses v WHERE v.poem_id = pm.id ORDER BY v.position LIMIT 1) AS firstSadr,
            (SELECT v.ajuz FROM verses v WHERE v.poem_id = pm.id ORDER BY v.position LIMIT 1) AS firstAjuz
     FROM (SELECT id, slug, title_ar, title_norm, meter_slug, rhyme_letter, completeness, verification_status
           FROM poems WHERE poet_id = ? ORDER BY title_norm ASC, slug ASC LIMIT ? OFFSET ?) pm
     LEFT JOIN meters m ON m.slug = pm.meter_slug
     ORDER BY pm.title_norm ASC, pm.slug ASC`,
    [poet.id, size, offset],
  );
  const era = effectivePoetEra(poet.slug);
  if (era) {
    poet.era_slug = era.eraSlug;
    poet.eraName = era.eraName;
  }
  return { poet, poems, total, hasMore: offset + poems.length < total };
}

function handleGetPoem(slug) {
  const poem = queryOne(
    `SELECT pm.*, m.name_ar AS meterName, pt.slug AS poetSlug, pt.name_ar AS poetName,
            e.name_ar AS eraName, s.title AS sourceTitle, s.url AS sourceUrl, s.license AS sourceLicense
     FROM poems pm
     LEFT JOIN meters m ON m.slug = pm.meter_slug
     LEFT JOIN poets pt ON pt.id = pm.poet_id
     LEFT JOIN eras e ON e.slug = pt.era_slug
     JOIN sources s ON s.id = pm.source_id
     WHERE pm.slug = ?`,
    [slug],
  );
  if (!poem) return null;
  const verses = queryRows(
    `SELECT uuid AS id, position, source_line AS sourceLine, sadr, ajuz FROM verses WHERE poem_id = ? ORDER BY position ASC`,
    [poem.id],
  );
  const era = effectivePoetEra(poem.poetSlug);
  if (era) poem.eraName = era.eraName;
  return { poem, verses };
}

function archiveErrorMessage(method, err) {
  const message = err instanceof Error ? err.message : String(err);
  if (
    method === 'install' &&
    (err?.name === 'QuotaExceededError' ||
      err?.code === 'ENOSPC' ||
      err?.code === 'SQLITE_FULL' ||
      err?.resultCode === 13 ||
      /\b(?:QuotaExceededError|ENOSPC|SQLITE_FULL)\b|no space left on device|database or disk is full|quota (?:has been )?exceeded|exceeded (?:the )?(?:storage )?quota/i.test(
        message,
      ))
  ) {
    return 'المساحة التخزينية غير كافية لإكمال تنزيل الأرشيف أو تحديثه. حرّر بعض المساحة ثم أعد المحاولة.';
  }
  return message;
}

// Hold the browser-wide lock only while handling a request. SQLite's pool
// must release its exclusive file handles before the next worker enters.
const BUSY_MESSAGE =
  'الأرشيف المحلي قيد الاستخدام في نافذة أخرى. أغلقها أو انتظر قليلًا ثم أعد المحاولة.';
let requestQueue = Promise.resolve();

async function withArchiveLock(task) {
  if (!globalThis.navigator?.locks) return task();
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 8000);
  try {
    return await navigator.locks.request(
      'diwan-offline-archive',
      { signal: timeout.signal },
      () => {
        clearTimeout(timer);
        return task();
      },
    );
  } catch (err) {
    if (timeout.signal.aborted) throw new Error(BUSY_MESSAGE);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function archiveRequest(method, params) {
  if (method === 'init') {
    basePath = params?.basePath ?? '';
    poetEraCorrections = new Map(Object.entries(params?.poetEraCorrections ?? {}));
    poetEraLabels = new Map(Object.entries(params?.poetEras ?? {}));
    facetsCache = null;
  }
  try {
    await ensureRuntime();
    const active = await openActiveDbIfPresent(method === 'init');
    switch (method) {
      case 'init':
        return {
          supported: true,
          installed: Boolean(active),
          ...(active ?? {}),
          ...(damage ? { damaged: true, reason: damage } : {}),
        };
      case 'install':
        return await handleInstall(params);
      case 'remove':
        return await handleRemove();
      case 'search':
        return handleSearch(params ?? {});
      case 'exactVerseSource':
        return active ? handleExactVerseSource(params?.qNorm) : null;
      case 'facets':
        return handleFacets();
      case 'poet':
        return handleGetPoet(params.slug, params.page, params.pageSize);
      case 'poem':
        return handleGetPoem(params.slug);
      default:
        throw new Error(`Unknown worker method: ${method}`);
    }
  } finally {
    installAbort = null;
    db?.close();
    db = null;
    poolUtil?.pauseVfs();
  }
}

globalThis.onmessage = async (event) => {
  const { id, method, params } = event.data;
  if (method === 'cancel') {
    installAbort?.abort();
    globalThis.postMessage({ id, ok: true, result: { cancelled: true } });
    return;
  }
  const request = requestQueue.then(() => withArchiveLock(() => archiveRequest(method, params)));
  requestQueue = request.catch(() => {});
  try {
    globalThis.postMessage({ id, ok: true, result: await request });
  } catch (err) {
    const busy = isLockError(err) || err?.message === BUSY_MESSAGE;
    globalThis.postMessage({
      id,
      ok: false,
      error: busy ? BUSY_MESSAGE : archiveErrorMessage(method, err),
      ...(busy ? { code: 'archive-busy' } : {}),
    });
  }
};
