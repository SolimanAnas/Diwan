import type { ReactNode } from 'react';
import { splitAtFinalLetter } from './answer-chain';

export { latestCountedVerse } from './answer-chain';

const ZWJ = '\u200D';

/**
 * The verse the player must answer, kept above the input so it stays in view while they type,
 * with its last letter marked and the required starting letter spelled out.
 */
export function AnswerVerse({
  sadr,
  ajuz,
  letter,
  label,
  footer,
}: {
  sadr: string;
  ajuz: string | null;
  letter: string;
  label: string;
  footer?: ReactNode;
}) {
  const ending = ajuz ?? sadr;
  const split = splitAtFinalLetter(ending, letter);
  const endingLine = split ? (
    <>
      {split.before ? `${split.before}${ZWJ}` : null}
      <mark className="rounded-sm bg-danger/15 text-danger" data-testid="answer-verse-letter">
        {split.before ? ZWJ : null}
        {split.mark}
        {split.after ? ZWJ : null}
      </mark>
      {split.after ? `${ZWJ}${split.after}` : null}
    </>
  ) : (
    ending
  );

  return (
    <section
      aria-label="البيت الذي تجيب عليه"
      className="rounded-(--radius-control) border border-line bg-paper px-3 py-2.5"
      data-testid="answer-verse"
    >
      <p className="text-sm text-ink-soft">{label}</p>
      <div className="mt-1 font-verse text-xl leading-loose sm:text-2xl">
        {ajuz ? (
          <>
            <p>{sadr}</p>
            <span className="sr-only"> * </span>
            <p>{endingLine}</p>
          </>
        ) : (
          <p>{endingLine}</p>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="min-w-0">{footer}</span>
        <span className="rounded-full bg-danger/10 px-2.5 py-0.5 font-medium text-danger">
          ابدأ بيتك بحرف «<span className="font-verse font-bold">{letter}</span>»
        </span>
      </div>
    </section>
  );
}
