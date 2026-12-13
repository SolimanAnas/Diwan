'use client';

import { useSqliteStatus, querySqliteFacets, type SqliteStatus } from '@workspace/archive-client';
import { useEffect, useState } from 'react';

/*
 * Whether this browser holds a usable archive. getSqliteStatus asks the worker to
 * validate the real database (tables, version, row counts); the hint cookie is never
 * consulted here. An evicted or damaged archive reports "unavailable" and the client
 * has already cleared the hint, so callers fall back to the curated library.
 */
export type Gate =
  { state: 'checking' } | { state: 'ready' } | { state: 'unavailable'; status: SqliteStatus };

export function useArchiveGate(): Gate {
  const status = useSqliteStatus();
  if (!status) return { state: 'checking' };
  return status.supported && status.installed && !status.damaged
    ? { state: 'ready' }
    : { state: 'unavailable', status };
}

export type ArchiveFacetData = Awaited<ReturnType<typeof querySqliteFacets>>;

/** Archive facets (computed once per installed archive inside the worker). */
export function useArchiveFacets(enabled: boolean): ArchiveFacetData | null {
  const [facets, setFacets] = useState<ArchiveFacetData | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void querySqliteFacets()
      .then((next) => active && setFacets(next))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [enabled]);
  return facets;
}
