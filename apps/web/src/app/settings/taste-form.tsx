'use client';

import { normalizeForSearch } from '@workspace/arabic';
import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/field';
import { submitKeepingInput } from '@/lib/forms';
import { updateTaste, type TasteState } from './actions';

interface Option {
  slug: string;
  nameAr: string;
}

const chip =
  'inline-flex min-h-10 cursor-pointer select-none items-center rounded-full border border-line bg-surface px-4 text-sm has-[:checked]:border-ink has-[:checked]:bg-action has-[:checked]:text-on-action has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus';

/** How many unchosen options a searchable group shows before the reader types. */
const SUGGESTED = 16;
/** The most matches shown for one search. */
const MATCHES_MAX = 60;

/**
 * Chips to choose from, up to `max`. A long list (the poets) gets a search box:
 * the chosen ones always stay in view, and the rest are a few suggestions until
 * the reader types. Chosen chips remain in the form, so saving is unaffected by
 * what the search currently shows.
 */
function ChipGroup({
  legend,
  name,
  options,
  selected,
  max,
  onChange,
  searchLabel,
}: {
  legend: string;
  name: string;
  options: Option[];
  selected: string[];
  max: number;
  onChange: (next: string[]) => void;
  searchLabel?: string;
}) {
  const [query, setQuery] = useState('');
  const key = normalizeForSearch(query.trim());
  const searching = key.length > 0;

  const chosen = options.filter((option) => selected.includes(option.slug));
  const rest = options.filter((option) => !selected.includes(option.slug));
  const matches = searchLabel
    ? searching
      ? rest.filter((option) => normalizeForSearch(option.nameAr).includes(key))
      : rest.slice(0, SUGGESTED)
    : rest;
  const shown = matches.slice(0, MATCHES_MAX);

  const renderChip = (option: Option) => {
    const checked = selected.includes(option.slug);
    return (
      <label key={option.slug} className={chip}>
        <input
          type="checkbox"
          name={name}
          value={option.slug}
          checked={checked}
          disabled={!checked && selected.length >= max}
          onChange={() =>
            onChange(
              checked ? selected.filter((s) => s !== option.slug) : [...selected, option.slug],
            )
          }
          className="sr-only"
        />
        {option.nameAr}
      </label>
    );
  };

  let status = '';
  if (searchLabel) {
    if (searching && shown.length === 0) status = 'لا نتائج بهذا الاسم.';
    else if (searching && matches.length > shown.length)
      status = `أول ${shown.length} من ${matches.length}. أضف حرفًا لتضيّق البحث.`;
    else if (!searching && rest.length > shown.length)
      status = `اقتراحات فقط. اكتب اسمًا لتجد غيرهم بين ${rest.length + chosen.length}.`;
  }

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">
        {legend}{' '}
        <span className="font-normal text-ink-soft">
          ({selected.length} من {max})
        </span>
      </legend>
      {searchLabel ? (
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Enter in the search box must not submit the whole form.
            if (event.key === 'Enter') event.preventDefault();
          }}
          placeholder={searchLabel}
          aria-label={searchLabel}
          autoComplete="off"
          enterKeyHint="search"
          className="border-line min-h-11 w-full rounded-(--radius-control) border bg-surface px-4 text-base placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-focus"
        />
      ) : null}
      {chosen.length > 0 ? (
        <div className="flex flex-wrap gap-2">{chosen.map(renderChip)}</div>
      ) : null}
      {shown.length > 0 ? (
        <div className="flex flex-wrap gap-2">{shown.map(renderChip)}</div>
      ) : null}
      {status ? (
        <p role="status" className="text-sm text-ink-soft">
          {status}
        </p>
      ) : null}
    </fieldset>
  );
}

export function TasteForm({
  themes,
  poets,
  initialThemes,
  initialPoets,
  max,
}: {
  themes: Option[];
  poets: Option[];
  initialThemes: string[];
  initialPoets: string[];
  max: number;
}) {
  const [state, action, pending] = useActionState<TasteState, FormData>(updateTaste, {
    status: 'idle',
  });
  const [selectedThemes, setSelectedThemes] = useState(initialThemes);
  const [selectedPoets, setSelectedPoets] = useState(initialPoets);

  return (
    <form method="post" onSubmit={submitKeepingInput(action)} className="space-y-6">
      <ChipGroup
        legend="شعراؤك المفضلون"
        searchLabel="ابحث عن شاعر…"
        name="poets"
        options={poets}
        selected={selectedPoets}
        max={max}
        onChange={setSelectedPoets}
      />
      <ChipGroup
        legend="أغراض تحبها"
        name="themes"
        options={themes}
        selected={selectedThemes}
        max={max}
        onChange={setSelectedThemes}
      />
      {state.status === 'error' ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      {state.status === 'saved' && !pending ? (
        <FormMessage tone="success">حُفظت ذائقتك.</FormMessage>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'جارٍ الحفظ…' : 'احفظ الذائقة'}
      </Button>
    </form>
  );
}
