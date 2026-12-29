'use client';

import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { toggleSavePoem, toggleSavePoet, toggleSaveVerse } from '@/app/actions/social';
import { readerViewScope, scopedReaderValue } from '@/lib/reader-view-scope';
import { useReader } from '@/lib/use-reader';

const STORAGE_KEY = 'diwan:my-library';

export interface LocalLibraryIds {
  verseIds: string[];
  poetIds: string[];
  poemIds: string[];
}

/** Shown when a save could not be made because the saved items could not be read. */
export const SAVE_FAILED_TEXT =
  'لم يُحفظ اختيارك: تعذّر تحميل محفوظاتك. تحقّق من اتصالك ثم أعد المحاولة.';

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

type SavedKind = keyof LocalLibraryIds;

const SAVE_ACTIONS = {
  verseIds: toggleSaveVerse,
  poetIds: toggleSavePoet,
  poemIds: toggleSavePoem,
} satisfies Record<SavedKind, (id: string) => Promise<{ saved: boolean } | null>>;

/** A save pressed before the reader's saved items were read. */
interface WaitingSave {
  scope: string;
  kind: SavedKind;
  id: string;
  /** Answers the press: saved, or null when it could not be. */
  answer: (saved: true | null) => void;
}

interface LoadedLibrary {
  scope: string;
  signedIn: boolean;
  ids: LocalLibraryIds;
  /** The account's saved items could not be read, so nothing here may be changed. */
  failed: boolean;
}

/** Whether the item is saved now, or null when the change could not be made. */
type ToggleSaved = (id: string) => Promise<boolean | null>;

interface MyLibraryContextValue {
  signedIn: boolean;
  ready: boolean;
  /** The account's saved items could not be read; `retry` reads them again. */
  failed: boolean;
  retry: () => void;
  verseIds: string[];
  poetIds: string[];
  poemIds: string[];
  isVerseSaved: (id: string) => boolean;
  isPoetSaved: (id: string) => boolean;
  isPoemSaved: (id: string) => boolean;
  toggleVerse: ToggleSaved;
  togglePoet: ToggleSaved;
  togglePoem: ToggleSaved;
}

const MyLibraryContext = createContext<MyLibraryContextValue | null>(null);

export function MyLibraryProvider({ children }: { children: ReactNode }) {
  const { userId, isPending } = useReader();
  const onboarding = usePathname() === '/onboarding';
  const scope = readerViewScope(userId, isPending, onboarding);
  const [loaded, setLoaded] = useState<LoadedLibrary | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);
  const waiting = useRef<WaitingSave | null>(null);

  // Never render another account's IDs, even for the render before the effect runs.
  const current = scopedReaderValue(loaded, scope);
  const signedIn = current?.signedIn ?? false;
  const ids = current?.ids ?? EMPTY_IDS;
  const failed = current?.failed ?? false;
  const ready = current !== null && !failed && !isPending;

  useEffect(() => {
    if (isPending) return;
    let active = true;
    const controller = new AbortController();
    const local = readLocalIds();
    // A press belongs to the reader who made it, never to the account that follows.
    if (waiting.current && ![scope, 'pending'].includes(waiting.current.scope)) {
      waiting.current.answer(null);
      waiting.current = null;
    }
    const finish = (account: boolean, next: LocalLibraryIds) => {
      if (!active) return;
      const press = waiting.current;
      waiting.current = null;
      if (!press || next[press.kind].includes(press.id)) {
        setLoaded({ scope, signedIn: account, ids: next, failed: false });
        press?.answer(true);
        return;
      }
      const withPress = { ...next, [press.kind]: [press.id, ...next[press.kind]] };
      setLoaded({ scope, signedIn: account, ids: withPress, failed: false });
      if (account) void SAVE_ACTIONS[press.kind](press.id);
      else writeLocalIds(withPress);
      press.answer(true);
    };
    const fail = () => {
      if (!active) return;
      setLoaded({ scope, signedIn: false, ids: EMPTY_IDS, failed: true });
      if (!waiting.current) return;
      setSaveFailed(true);
      waiting.current.answer(null);
      waiting.current = null;
    };

    async function load() {
      if (!userId) {
        finish(false, local);
        return;
      }
      try {
        const res = await fetch('/api/library/saved', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) {
          fail();
          return;
        }
        const data = (await res.json()) as LocalLibraryIds & {
          signedIn: boolean;
        };
        if (!active) return;
        if (!data.signedIn) {
          finish(false, local);
          return;
        }
        const hasPendingLocal =
          local.verseIds.length > 0 || local.poetIds.length > 0 || local.poemIds.length > 0;
        if (hasPendingLocal) {
          const syncRes = await fetch('/api/library/saved', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(local),
            signal: controller.signal,
          });
          if (!active) return;
          if (syncRes.ok) {
            const merged = (await syncRes.json()) as LocalLibraryIds;
            if (!active) return;
            finish(true, {
              verseIds: merged.verseIds ?? [],
              poetIds: merged.poetIds ?? [],
              poemIds: merged.poemIds ?? [],
            });
            writeLocalIds(EMPTY_IDS);
            return;
          }
        }
        finish(true, {
          verseIds: data.verseIds ?? [],
          poetIds: data.poetIds ?? [],
          poemIds: data.poemIds ?? [],
        });
      } catch {
        // Network failure: leave account actions unavailable, rather than presenting
        // another account's state or writing as a guest. A replaced load is ignored.
        fail();
      }
    }
    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [isPending, userId, scope, attempt]);

  useEffect(() => {
    if (!saveFailed) return;
    const timer = setTimeout(() => setSaveFailed(false), 6_000);
    return () => clearTimeout(timer);
  }, [saveFailed]);

  const retry = useCallback(() => {
    setSaveFailed(false);
    setLoaded(null);
    setAttempt((value) => value + 1);
  }, [setAttempt, setLoaded, setSaveFailed]);

  const setIds = useCallback(
    (next: LocalLibraryIds) => {
      setLoaded((previous) => (previous?.scope === scope ? { ...previous, ids: next } : previous));
    },
    [scope, setLoaded],
  );

  const toggle = useCallback(
    async (kind: SavedKind, id: string): Promise<boolean | null> => {
      if (!ready) {
        // Hold the press until the saved items are read, and read them again if that failed.
        const answer = new Promise<true | null>((resolve) => {
          waiting.current?.answer(null);
          waiting.current = { scope, kind, id, answer: resolve };
        });
        if (failed) retry();
        return answer;
      }
      const { next, saved } = toggleId(ids[kind], id);
      const updated = { ...ids, [kind]: next };
      setIds(updated);
      if (!signedIn) {
        writeLocalIds(updated);
        return saved;
      }
      const res = await SAVE_ACTIONS[kind](id);
      return res ? res.saved : saved;
    },
    [failed, ids, ready, retry, scope, setIds, signedIn, waiting],
  );

  const value = useMemo<MyLibraryContextValue>(
    () => ({
      signedIn,
      ready,
      failed,
      retry,
      verseIds: ids.verseIds,
      poetIds: ids.poetIds,
      poemIds: ids.poemIds,
      isVerseSaved: (id: string) => ids.verseIds.includes(id),
      isPoetSaved: (id: string) => ids.poetIds.includes(id),
      isPoemSaved: (id: string) => ids.poemIds.includes(id),
      toggleVerse: (id: string) => toggle('verseIds', id),
      togglePoet: (id: string) => toggle('poetIds', id),
      togglePoem: (id: string) => toggle('poemIds', id),
    }),
    [failed, ids, ready, retry, signedIn, toggle],
  );

  return (
    <MyLibraryContext.Provider value={value}>
      {children}
      {saveFailed ? (
        <p
          role="alert"
          className="pointer-events-none fixed inset-x-4 top-20 z-60 mx-auto max-w-sm rounded-(--radius-control) border border-line bg-surface p-3 text-center text-sm text-ink shadow-md"
        >
          {SAVE_FAILED_TEXT}
        </p>
      ) : null}
    </MyLibraryContext.Provider>
  );
}

export function useMyLibrary(): MyLibraryContextValue {
  const ctx = useContext(MyLibraryContext);
  if (!ctx) {
    return {
      signedIn: false,
      ready: true,
      failed: false,
      retry: () => {},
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
