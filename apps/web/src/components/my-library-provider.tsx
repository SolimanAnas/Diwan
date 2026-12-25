'use client';

import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { toggleSavePoem, toggleSavePoet, toggleSaveVerse } from '@/app/actions/social';
import { authClient } from '@/lib/auth-client';

const STORAGE_KEY = 'diwan:my-library';

export interface LocalLibraryIds {
  verseIds: string[];
  poetIds: string[];
  poemIds: string[];
}

const EMPTY_IDS: LocalLibraryIds = {
  verseIds: [],
  poetIds: [],
  poemIds: [],
};

function readLocalIds(): LocalLibraryIds {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_IDS;
    const parsed = JSON.parse(raw) as Partial<LocalLibraryIds>;
    return {
      verseIds: Array.isArray(parsed.verseIds) ? parsed.verseIds : [],
      poetIds: Array.isArray(parsed.poetIds) ? parsed.poetIds : [],
      poemIds: Array.isArray(parsed.poemIds) ? parsed.poemIds : [],
    };
  } catch {
    return EMPTY_IDS;
  }
}

function writeLocalIds(ids: LocalLibraryIds) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

function toggleId(list: string[], id: string): { next: string[]; saved: boolean } {
  if (list.includes(id)) {
    return { next: list.filter((item) => item !== id), saved: false };
  }
  return { next: [id, ...list], saved: true };
}

interface MyLibraryContextValue {
  signedIn: boolean;
  ready: boolean;
  verseIds: string[];
  poetIds: string[];
  poemIds: string[];
  isVerseSaved: (id: string) => boolean;
  isPoetSaved: (id: string) => boolean;
  isPoemSaved: (id: string) => boolean;
  toggleVerse: (id: string) => Promise<boolean>;
  togglePoet: (id: string) => Promise<boolean>;
  togglePoem: (id: string) => Promise<boolean>;
}

const MyLibraryContext = createContext<MyLibraryContextValue | null>(null);

export function MyLibraryProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);
  const [ids, setIds] = useState<LocalLibraryIds>(EMPTY_IDS);
  const [ready, setReady] = useState(false);
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id ?? null;
  // A new account can save only once it has a profile: read again on leaving onboarding.
  const onboarding = usePathname() === '/onboarding';

  // Only a signed-in reader has saved items on the server; guests keep theirs in this browser.
  useEffect(() => {
    if (isPending) return;
    let active = true;
    const local = readLocalIds();
    const account = userId
      ? fetch('/api/library/saved', { cache: 'no-store' }).then((res) =>
          res.ok ? (res.json() as Promise<LocalLibraryIds & { signedIn: boolean }>) : null,
        )
      : Promise.resolve(null);

    account
      .then(async (data) => {
        if (!active) return;
        if (!data || !data.signedIn) {
          setSignedIn(false);
          setIds(local);
          return;
        }
        setSignedIn(true);
        const hasPendingLocal =
          local.verseIds.length > 0 || local.poetIds.length > 0 || local.poemIds.length > 0;
        if (hasPendingLocal) {
          const syncRes = await fetch('/api/library/saved', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(local),
          });
          if (!active) return;
          if (syncRes.ok) {
            const merged = (await syncRes.json()) as LocalLibraryIds;
            setIds({
              verseIds: merged.verseIds ?? [],
              poetIds: merged.poetIds ?? [],
              poemIds: merged.poemIds ?? [],
            });
            writeLocalIds(EMPTY_IDS);
            return;
          }
        }
        setIds({
          verseIds: data.verseIds ?? [],
          poetIds: data.poetIds ?? [],
          poemIds: data.poemIds ?? [],
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, [isPending, userId, onboarding]);

  const toggleVerse = useCallback(
    async (id: string): Promise<boolean> => {
      const { next, saved } = toggleId(ids.verseIds, id);
      const updated = { ...ids, verseIds: next };
      setIds(updated);
      if (!signedIn) {
        writeLocalIds(updated);
        return saved;
      }
      const res = await toggleSaveVerse(id);
      return res ? res.saved : saved;
    },
    [ids, signedIn],
  );

  const togglePoet = useCallback(
    async (id: string): Promise<boolean> => {
      const { next, saved } = toggleId(ids.poetIds, id);
      const updated = { ...ids, poetIds: next };
      setIds(updated);
      if (!signedIn) {
        writeLocalIds(updated);
        return saved;
      }
      const res = await toggleSavePoet(id);
      return res ? res.saved : saved;
    },
    [ids, signedIn],
  );

  const togglePoem = useCallback(
    async (id: string): Promise<boolean> => {
      const { next, saved } = toggleId(ids.poemIds, id);
      const updated = { ...ids, poemIds: next };
      setIds(updated);
      if (!signedIn) {
        writeLocalIds(updated);
        return saved;
      }
      const res = await toggleSavePoem(id);
      return res ? res.saved : saved;
    },
    [ids, signedIn],
  );

  const value = useMemo<MyLibraryContextValue>(
    () => ({
      signedIn,
      ready,
      verseIds: ids.verseIds,
      poetIds: ids.poetIds,
      poemIds: ids.poemIds,
      isVerseSaved: (id: string) => ids.verseIds.includes(id),
      isPoetSaved: (id: string) => ids.poetIds.includes(id),
      isPoemSaved: (id: string) => ids.poemIds.includes(id),
      toggleVerse,
      togglePoet,
      togglePoem,
    }),
    [ids, ready, signedIn, togglePoem, togglePoet, toggleVerse],
  );

  return <MyLibraryContext.Provider value={value}>{children}</MyLibraryContext.Provider>;
}

export function useMyLibrary(): MyLibraryContextValue {
  const ctx = useContext(MyLibraryContext);
  if (!ctx) {
    return {
      signedIn: false,
      ready: true,
      verseIds: [],
      poetIds: [],
      poemIds: [],
      isVerseSaved: () => false,
      isPoetSaved: () => false,
      isPoemSaved: () => false,
      toggleVerse: async () => false,
      togglePoet: async () => false,
      togglePoem: async () => false,
    };
  }
  return ctx;
}
