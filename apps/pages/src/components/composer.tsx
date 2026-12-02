'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/button';
import { FormMessage, TextAreaField, TextField } from '@/components/field';
import { Verse } from '@/components/verse';
import {
  identify,
  poemOf,
  poetOf,
  type ClientLibrary,
  type Identified,
} from '@/lib/client/library';
import { newId, updateState, type LocalPost } from '@/lib/client/store';

type Kind = LocalPost['kind'];

const KINDS: { value: Kind; label: string; hint: string }[] = [
  { value: 'verse', label: 'بيت', hint: 'اكتب بيتًا من الشعر؛ نطابقه بالمكتبة وننسبه إن وجدناه.' },
  { value: 'poem', label: 'قصيدة', hint: 'بيت في كل سطر، وافصل بين الشطرين بنجمة *.' },
  { value: 'original', label: 'من نظمي', hint: 'شعرك أنت. بيت في كل سطر، وبين الشطرين نجمة *.' },
  { value: 'thought', label: 'خاطرة', hint: 'كلمة أو فكرة في الشعر.' },
];

const MAX = 1500;

/** Writes a post (or a reply) into this browser's مجلس. */
export function Composer({
  library,
  replyTo = null,
  onDone,
}: {
  library: ClientLibrary;
  replyTo?: string | null;
  onDone: (id: string) => void;
}) {
  const [kind, setKind] = useState<Kind>(replyTo ? 'thought' : 'verse');
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [poet, setPoet] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Identified | null>(null);
  const [accepted, setAccepted] = useState(false);

  // Match a typed verse against the library as the person types.
  useEffect(() => {
    if (kind !== 'verse' || text.trim().length < 6) {
      setFound(null);
      return;
    }
    const timer = setTimeout(() => {
      setFound(identify(library, text));
      setAccepted(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [kind, text, library]);

  function publish() {
    const body = text.trim();
    if (!body) return setError('اكتب شيئًا أولًا.');
    if (body.length > MAX) return setError('النص أطول من المسموح.');
    const post: LocalPost = {
      id: newId('post'),
      kind,
      body: null,
      lines: null,
      verseId: null,
      attribution: 'unverified',
      claimedPoet: null,
      createdAt: new Date().toISOString(),
      replyTo,
    };
    if (kind === 'thought') {
      post.body = body;
      post.attribution = 'original';
    } else {
      post.lines = body.split(/\r?\n/u).filter((line) => line.trim());
      post.body = note.trim() || null;
      if (kind === 'original') post.attribution = 'original';
      else if (kind === 'verse' && found?.verse && found.decision === 'verified') {
        post.attribution = 'verified';
        post.verseId = found.verse.id;
      } else if (kind === 'verse' && found?.verse && found.decision === 'likely' && accepted) {
        post.attribution = 'likely';
        post.verseId = found.verse.id;
      } else {
        post.claimedPoet = poet.trim() || null;
      }
    }
    updateState((state) => ({ ...state, posts: [post, ...state.posts] }));
    onDone(post.id);
  }

  const suggestion = found?.verse
    ? { poet: poetOf(library, found.verse), poem: poemOf(library, found.verse) }
    : null;

  return (
    <div className="space-y-5">
      {!replyTo ? (
        <div role="radiogroup" aria-label="نوع المنشور" className="flex flex-wrap gap-2">
          {KINDS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={kind === item.value}
              onClick={() => setKind(item.value)}
              className={`min-h-11 rounded-full border px-4 text-sm ${
                kind === item.value
                  ? 'border-rubric bg-rubric/10 font-semibold text-ink'
                  : 'border-line bg-surface text-ink-soft hover:border-ink-soft'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      <TextAreaField
        label={replyTo ? 'ردّك' : 'النص'}
        hint={KINDS.find((item) => item.value === kind)!.hint}
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={MAX}
        className="font-verse text-xl"
        rows={kind === 'thought' ? 4 : 5}
      />

      {kind === 'verse' && found?.verse && found.decision !== 'none' && suggestion ? (
        <div className="manuscript-frame space-y-3 p-4">
          <p className="text-sm font-medium">
            {found.decision === 'verified'
              ? 'وجدنا هذا البيت في المكتبة، وسيُنشر موثّقًا:'
              : 'قد يكون هذا هو البيت:'}
          </p>
          <Verse sadr={found.verse.sadr} ajuz={found.verse.ajuz} className="verse-compact" />
          <p className="text-sm text-ink-soft">
            {suggestion.poet?.name ?? 'مجهول القائل'}
            {suggestion.poem.title ? ` — ${suggestion.poem.title}` : ''}
          </p>
          {found.decision === 'likely' ? (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              نعم، هذا هو البيت
            </label>
          ) : null}
        </div>
      ) : null}

      {kind === 'verse' && text.trim().length >= 6 && found && !found.verse ? (
        <TextField
          label="الشاعر (اختياري)"
          hint="لم نجد البيت في المكتبة، فسيُنشر «غير موثّق». يمكنك ذكر من تظنه قائله."
          value={poet}
          onChange={(event) => setPoet(event.target.value)}
          maxLength={60}
        />
      ) : null}

      {kind !== 'thought' && !replyTo ? (
        <TextField
          label="تعليق (اختياري)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={280}
        />
      ) : null}

      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button onClick={publish} className="w-full sm:w-auto">
        {replyTo ? 'أرسل الرد' : 'انشر'}
      </Button>
    </div>
  );
}
