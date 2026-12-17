'use client';

import { useActionState, useState } from 'react';
import { createGroupAction, type NewGroupState } from '@/app/actions/groups';
import { GroupMark } from '@/components/group-mark';
import { Button } from '@/components/ui/button';
import { FormMessage, SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { formatInteger } from '@/lib/format';
import { submitKeepingInput } from '@/lib/forms';
import {
  GROUP_CATEGORIES,
  GROUP_DESCRIPTION_MAX,
  GROUP_NAME_MAX,
  groupCategoryLabel,
  isGroupCategory,
} from '@/lib/group-rules';

/** «١٢ / ٦٠», turning red near the limit. */
function Counter({ length, max }: { length: number; max: number }) {
  return (
    <span
      aria-hidden="true"
      className={`tabular-nums ${length > max * 0.9 ? 'text-danger' : 'text-ink-soft'}`}
    >
      {formatInteger(length)} / {formatInteger(max)}
    </span>
  );
}

const IDEAS = ['عشّاق المتنبي', 'شعر البادية', 'المعلّقات', 'الغزل العذري', 'شعراء الأندلس'];

export function NewGroupForm() {
  const [state, action, pending] = useActionState<NewGroupState, FormData>(createGroupAction, {});
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const categoryLabel = isGroupCategory(category) ? groupCategoryLabel(category) : null;
  const shownName = name.trim() || 'اسم مجموعتك';

  return (
    <div className="space-y-5">
      <section aria-label="معاينة المجموعة" className="overflow-hidden rounded-3xl">
        <p className="mb-2 text-xs font-medium text-ink-soft">هكذا تظهر في قائمة المجموعات</p>
        <div className="flex gap-3 rounded-3xl border border-line/80 bg-surface p-3.5 shadow-[0_8px_24px_-20px_rgb(80_55_10/0.4)]">
          <GroupMark name={shownName} />
          <div className="min-w-0 flex-1">
            <p
              className={`font-verse text-lg leading-snug font-bold wrap-anywhere ${
                name.trim() ? 'text-ink' : 'text-ink-soft'
              }`}
            >
              <bdi>{shownName}</bdi>
            </p>
            <p className="mt-0.5 text-sm text-ink-soft">
              عضو واحد · {categoryLabel ?? 'مجموعة مفتوحة'}
            </p>
            {description.trim() ? (
              <p className="mt-2 line-clamp-2 text-sm leading-6 wrap-anywhere">
                {description.trim()}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <form onSubmit={submitKeepingInput(action)} className="space-y-4" noValidate>
        <div>
          <TextField
            label="اسم المجموعة"
            name="name"
            maxLength={GROUP_NAME_MAX}
            value={name}
            onChange={(event) => setName(event.target.value)}
            hint={
              <span className="flex items-start justify-between gap-3">
                <span>اسم قصير يدل على موضوعها.</span>
                <Counter length={name.length} max={GROUP_NAME_MAX} />
              </span>
            }
            autoComplete="off"
            required
          />
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="أفكار لأسماء">
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => setName(idea)}
                className="inline-flex min-h-8 items-center rounded-full border border-line/80 bg-paper px-3 text-sm text-ink-soft transition-colors hover:border-ink-soft hover:text-ink"
              >
                {idea}
              </button>
            ))}
          </div>
        </div>
        <TextAreaField
          label="وصف قصير (اختياري)"
          name="description"
          rows={3}
          maxLength={GROUP_DESCRIPTION_MAX}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          hint={
            <span className="flex items-start justify-between gap-3">
              <span>عمّ تتحدث المجموعة، ومن يجد فيها مكانه؟</span>
              <Counter length={description.length} max={GROUP_DESCRIPTION_MAX} />
            </span>
          }
        />
        <SelectField
          label="التصنيف"
          name="category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          hint="يساعد القرّاء على إيجادها. يمكنك تغييره لاحقًا من إعدادات المجموعة."
        >
          <option value="">بلا تصنيف</option>
          {GROUP_CATEGORIES.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </SelectField>
        <p className="rounded-2xl bg-selected/60 px-4 py-3 text-sm leading-6 text-ink-soft">
          المجموعة مفتوحة: يقرؤها كل زائر، وينشر فيها من ينضم إليها. ستكون مؤسّسها وأول أعضائها،
          وتضيف الغلاف والشعار والقواعد من إعداداتها.
        </p>
        {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
        <Button type="submit" disabled={pending} className="min-h-12 w-full">
          {pending ? 'نؤسّس المجموعة…' : 'أسّس المجموعة'}
        </Button>
      </form>
    </div>
  );
}
