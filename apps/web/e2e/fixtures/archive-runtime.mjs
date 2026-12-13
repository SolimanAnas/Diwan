// A test double for the SQLite pool. The real worker owns the download,
// gzip/hash, active pointer and OPFS download files. No SQLite DB is mutated.
export default async function init({ locateFile }) {
  if (
    new URL(locateFile('sqlite3.wasm'), location.origin).pathname !==
    new URL('./sqlite3.wasm', import.meta.url).pathname
  ) {
    throw new Error('Incorrect archive runtime base path');
  }
  return {
    async installOpfsSAHPoolVfs() {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('test-fixture-pool', { create: true });
      const fixtures = new Map();
      async function loadFiles() {
        fixtures.clear();
        for await (const [name, handle] of dir.entries()) {
          try {
            fixtures.set('/' + name, JSON.parse(await (await handle.getFile()).text()));
          } catch {
            // A previously removed fixture may have no contents.
          }
        }
      }
      await loadFiles();
      return {
        pauseVfs() {},
        unpauseVfs: loadFiles,
        async importDb(name, read) {
          const chunks = [];
          for (let chunk = await read(); chunk; chunk = await read()) chunks.push(chunk);
          const blob = new Blob(chunks);
          const fixture = JSON.parse(await blob.text());
          const file = await dir.getFileHandle(name.slice(1), { create: true });
          const access = await file.createSyncAccessHandle();
          try {
            access.truncate(0);
            access.write(new Uint8Array(await blob.arrayBuffer()), { at: 0 });
            access.flush();
          } finally {
            access.close();
          }
          fixtures.set(name, fixture);
        },
        getFileNames: () => [...fixtures.keys()],
        unlink(name) {
          void dir.removeEntry(name.slice(1)).catch(() => {});
          return fixtures.delete(name);
        },
        OpfsSAHPoolDb: class {
          constructor(name, mode) {
            if (mode !== 'r' || !fixtures.has(name)) throw new Error('Unavailable fixture');
            this.fixture = fixtures.get(name);
          }
          close() {
            this.fixture = null;
          }
          selectObjects(sql, bind = []) {
            const { version, verse, tables } = this.fixture;
            if (sql.includes('sqlite_master')) return tables.map((name) => ({ name }));
            if (sql.includes("key = 'version'")) return [{ value: version }];
            if (sql.includes('schema_version')) return [{ value: '1' }];
            const poems = Array.from({ length: 51 }, (_, index) => ({
              slug: 'poem-' + (index + 1),
            }));
            if (sql.startsWith('SELECT COUNT(*) AS n FROM poems')) return [{ n: poems.length }];
            if (sql.startsWith('SELECT COUNT(*) AS n FROM ')) return [{ n: 1 }];
            if (sql.startsWith('SELECT pt.*, e.name_ar')) return [{ id: 1 }];
            if (sql.startsWith('SELECT pm.slug, pm.title_ar')) {
              const [, limit, offset] = bind;
              return limit === undefined || limit === -1
                ? poems
                : poems.slice(offset, offset + limit);
            }
            if (sql.includes('COUNT(*) AS total')) return [{ total: 1 }];
            if (sql.includes('v.sadr')) return [{ sadr: verse }];
            throw new Error('Unexpected fixture query: ' + sql);
          }
        },
      };
    },
  };
}
