'use client';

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

function ChipGroup({
  legend,
  name,
  options,
  selected,
  max,
  onChange,
}: {
  legend: string;
  name: string;
  options: Option[];
  selected: string[];
  max: number;
  onChange: (next: string[]) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        {legend} <span className="font-normal text-ink-soft">(حتى {max})</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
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
                    checked
                      ? selected.filter((s) => s !== option.slug)
                      : [...selected, option.slug],
                  )
                }
                className="sr-only"
              />
              {option.nameAr}
            </label>
          );
        })}
      </div>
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
