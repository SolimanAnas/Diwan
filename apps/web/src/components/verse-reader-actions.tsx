'use client';

import { useMyLibrary } from './my-library-provider';
import { ButtonLink, buttonClass } from './ui/button';

/**
 * What a signed-in reader can do with a verse. Drawn in the browser, so the verse page itself is
 * the same for everyone and asks nothing about who is reading.
 */
export function VerseReaderActions({ verseId }: { verseId: string }) {
  const { signedIn, failed, retry, isVerseSaved, toggleVerse } = useMyLibrary();
  if (failed) {
    return (
      <button
        type="button"
        onClick={retry}
        className={buttonClass('secondary', 'min-h-11 px-4 text-sm')}
      >
        تعذّر تحميل محفوظاتك. أعد المحاولة
      </button>
    );
  }
  if (!signedIn) return null;
  const saved = isVerseSaved(verseId);
  return (
    <>
      <ButtonLink href={`/compose?verse=${verseId}`} className="min-h-11 px-4 text-sm">
        انشره في المجلس
      </ButtonLink>
      <button
        type="button"
        aria-pressed={saved}
        onClick={() => void toggleVerse(verseId)}
        className={buttonClass('secondary', 'min-h-11 px-4 text-sm')}
      >
        {saved ? 'محفوظ' : 'احفظ'}
      </button>
    </>
  );
}
