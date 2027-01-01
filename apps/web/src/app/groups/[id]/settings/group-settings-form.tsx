'use client';

import { useActionState, useState } from 'react';
import {
  deleteGroupAction,
  updateGroupAction,
  type GroupSettingsState,
} from '@/app/actions/groups';
import { Button } from '@/components/ui/button';
import { FormMessage, SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { formatInteger } from '@/lib/format';
import { submitKeepingInput } from '@/lib/forms';
import {
  GROUP_CATEGORIES,
  GROUP_DESCRIPTION_MAX,
  GROUP_NAME_MAX,
  GROUP_RULE_BODY_MAX,
  GROUP_RULE_TITLE_MAX,
  GROUP_RULES_MAX,
  HOUSE_RULES,
  type GroupCategory,
  type GroupRule,
  type GroupVisibility,
} from '@/lib/group-rules';

const VISIBILITY_CHOICES: { value: GroupVisibility; title: string; body: string }[] = [
  {
    value: 'open',
    title: 'مفتوحة',
    body: 'يقرأ منشوراتها الجميع، وينضم إليها من شاء بلمسة.',
  },
  {
    value: 'private',
    title: 'خاصة',
    body: 'يجدها الجميع، لكن منشوراتها وأعضاءها لأعضائها وحدهم. يدخلها من تقبلون طلبه أو تدعونه.',
  },
];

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

type DraftRule = GroupRule & { key: number };

/** The founder's form: name, description, category and the group's own rules. */
export function GroupSettingsForm({
  groupId,
  initial,
}: {
  groupId: string;
  initial: {
    name: string;
    description: string | null;
    category: GroupCategory | null;
    rules: GroupRule[] | null;
    visibility: GroupVisibility;
  };
}) {
  const [state, action, pending] = useActionState<GroupSettingsState, FormData>(
    updateGroupAction.bind(null, groupId),
    {},
  );
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? '');
  const [visibility, setVisibility] = useState<GroupVisibility>(initial.visibility);
  const [nextKey, setNextKey] = useState((initial.rules?.length ?? 0) + 1);
  const [rules, setRules] = useState<DraftRule[]>(
    (initial.rules ?? []).map((rule, index) => ({ ...rule, key: index })),
  );

  function addRule(rule: GroupRule = { title: '', body: '' }) {
    setRules((list) => [...list, { ...rule, key: nextKey }]);
    setNextKey((key) => key + 1);
  }

  function fillHouseRules() {
    setRules(HOUSE_RULES.map((rule, index) => ({ ...rule, key: nextKey + index })));
    setNextKey((key) => key + HOUSE_RULES.length);
  }

  function edit(key: number, patch: Partial<GroupRule>) {
    setRules((list) => list.map((rule) => (rule.key === key ? { ...rule, ...patch } : rule)));
  }

  return (
    <form
      onSubmit={submitKeepingInput(action)}
      className="space-y-5"
      noValidate
      data-testid="group-settings-form"
    >
      <section className="space-y-4 rounded-3xl border border-line/80 bg-surface p-4 sm:p-5">
        <h2 className="text-base font-bold">البيانات</h2>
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
        <TextAreaField
          label="الوصف"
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
          defaultValue={initial.category ?? ''}
          hint="يساعد القرّاء على إيجادها في قائمة المجموعات."
        >
          <option value="">بلا تصنيف</option>
          {GROUP_CATEGORIES.map((category) => (
            <option key={category.key} value={category.key}>
              {category.label}
            </option>
          ))}
        </SelectField>
      </section>

      {initial.visibility === 'private' ? (
        // Opening takes a day's notice to the members: see GroupOpening below the form.
        <input type="hidden" name="visibility" value="private" />
      ) : (
        <fieldset
          className="space-y-3 rounded-3xl border border-line/80 bg-surface p-4 sm:p-5"
          data-testid="group-visibility-field"
        >
          <legend className="sr-only">من يقرأ المجموعة</legend>
          <h2 aria-hidden="true" className="text-base font-bold">
            من يقرأ المجموعة
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {VISIBILITY_CHOICES.map((choice) => (
              <label
                key={choice.value}
                className={`flex cursor-pointer gap-3 rounded-2xl border p-3 transition-colors ${
                  visibility === choice.value
                    ? 'border-ink bg-selected/60'
                    : 'border-line hover:border-ink-soft'
                }`}
              >
                <input
                  type="radio"
                  name="visibility"
                  value={choice.value}
                  checked={visibility === choice.value}
                  onChange={() => setVisibility(choice.value)}
                  className="mt-1 size-4 accent-current"
                />
                <span className="min-w-0 text-sm leading-6">
                  <span className="block font-semibold">{choice.title}</span>
                  <span className="text-ink-soft">{choice.body}</span>
                </span>
              </label>
            ))}
          </div>
          {visibility === 'private' ? (
            <p className="text-sm text-ink-soft" role="note">
              حين تجعلها خاصة لا يقرأ منشوراتها السابقة إلا أعضاؤها، ويبقى أعضاؤها الحاليون فيها.
            </p>
          ) : null}
        </fieldset>
      )}

      <section
        aria-labelledby="group-rules-heading"
        className="space-y-3 rounded-3xl border border-line/80 bg-surface p-4 sm:p-5"
      >
        <div>
          <h2 id="group-rules-heading" className="text-base font-bold">
            قواعد المجموعة
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            {rules.length === 0
              ? 'تتبع المجموعة الآداب العامة لكل المجموعات. اكتب قواعدها الخاصة إن شئت.'
              : `حتى ${formatInteger(GROUP_RULES_MAX)} قواعد، تظهر في «عن المجموعة».`}
          </p>
        </div>
        {rules.length > 0 ? (
          <ol className="space-y-3" data-testid="group-rule-list">
            {rules.map((rule, index) => (
              <li key={rule.key} className="rounded-2xl border border-line/70 bg-paper p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">القاعدة {formatInteger(index + 1)}</span>
                  <button
                    type="button"
                    onClick={() => setRules((list) => list.filter((r) => r.key !== rule.key))}
                    className="inline-flex min-h-9 items-center rounded-full px-3 text-sm text-danger hover:bg-danger/10"
                  >
                    احذف
                  </button>
                </div>
                <div className="mt-2 space-y-3">
                  <TextField
                    label="العنوان"
                    name="ruleTitle"
                    value={rule.title}
                    maxLength={GROUP_RULE_TITLE_MAX}
                    onChange={(event) => edit(rule.key, { title: event.target.value })}
                    autoComplete="off"
                  />
                  <TextAreaField
                    label="الشرح (اختياري)"
                    name="ruleBody"
                    rows={2}
                    value={rule.body}
                    maxLength={GROUP_RULE_BODY_MAX}
                    onChange={(event) => edit(rule.key, { body: event.target.value })}
                    className="min-h-20"
                  />
                </div>
              </li>
            ))}
          </ol>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {rules.length < GROUP_RULES_MAX ? (
            <button
              type="button"
              onClick={() => addRule()}
              className="inline-flex min-h-10 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium hover:border-ink-soft"
            >
              أضف قاعدة
            </button>
          ) : null}
          {rules.length === 0 ? (
            <button
              type="button"
              onClick={fillHouseRules}
              className="inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium text-rubric hover:bg-selected/60"
            >
              ابدأ من الآداب العامة
            </button>
          ) : null}
        </div>
      </section>

      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      {state.saved && !pending ? <FormMessage tone="success">حُفظت التغييرات.</FormMessage> : null}
      <Button type="submit" disabled={pending} className="min-h-12 w-full">
        {pending ? 'نحفظ…' : 'احفظ التغييرات'}
      </Button>
    </form>
  );
}

/** Deleting a group, behind typing its name. */
export function DeleteGroupForm({
  groupId,
  groupName,
  visibility,
}: {
  groupId: string;
  groupName: string;
  visibility: GroupVisibility;
}) {
  const [state, action, pending] = useActionState<GroupSettingsState, FormData>(
    deleteGroupAction.bind(null, groupId),
    {},
  );
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const matches = typed.trim().replace(/\s+/gu, ' ') === groupName;

  return (
    <section
      aria-labelledby="group-delete-heading"
      className="rounded-3xl border border-danger/40 bg-surface p-4 sm:p-5"
    >
      <h2 id="group-delete-heading" className="text-base font-bold text-danger">
        حذف المجموعة
      </h2>
      <p className="mt-1 text-sm leading-6 text-ink-soft">
        يُحذف الأعضاء والصور والقواعد، ولا يمكن التراجع.{' '}
        {visibility === 'private'
          ? 'وتُحذف معها منشوراتها والردود عليها، لأنها كُتبت للأعضاء وحدهم.'
          : 'تبقى منشوراتها في المجلس بلا اسم المجموعة، ويُحذف ما نُشر فيها حين كانت خاصة.'}
      </p>
      {open ? (
        <form onSubmit={submitKeepingInput(action)} className="mt-3 space-y-3" noValidate>
          <TextField
            label={`اكتب «${groupName}» للتأكيد`}
            name="confirmName"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
          />
          {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" disabled={!matches || pending}>
              {pending ? 'نحذف…' : 'احذف المجموعة نهائيًا'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              تراجع
            </Button>
          </div>
        </form>
      ) : (
        <Button type="button" variant="secondary" className="mt-3" onClick={() => setOpen(true)}>
          أريد حذف المجموعة
        </Button>
      )}
    </section>
  );
}
