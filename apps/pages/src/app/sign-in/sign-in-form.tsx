'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, buttonClass } from '@/components/button';
import { FormMessage, TextField } from '@/components/field';
import { FullAppNote } from '@/components/full-app-note';
import { checkHandle, updateState, useLocalState } from '@/lib/client/store';

export function SignInForm() {
  const router = useRouter();
  const { profile } = useLocalState();
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [error, setError] = useState<{ name?: string; handle?: string }>({});

  if (profile) {
    return (
      <div className="space-y-4">
        <FormMessage tone="success">أنت داخل باسم {profile.displayName}.</FormMessage>
        <div className="flex flex-wrap gap-3">
          <Link href="/feed/" className={buttonClass('primary')}>
            إلى المجلس
          </Link>
          <Link href="/settings/" className={buttonClass('secondary')}>
            الإعدادات
          </Link>
        </div>
      </div>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const displayName = name.trim();
    const next: { name?: string; handle?: string } = {};
    if (displayName.length < 2 || displayName.length > 40) next.name = 'من حرفين إلى 40 حرفًا.';
    const handleProblem = checkHandle(handle.trim().toLowerCase());
    if (handleProblem) next.handle = handleProblem;
    setError(next);
    if (next.name || next.handle) return;
    updateState((state) => ({
      ...state,
      profile: {
        displayName,
        handle: handle.trim().toLowerCase(),
        bio: '',
        joinedAt: new Date().toISOString(),
      },
    }));
    router.push('/feed/');
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <TextField
        label="الاسم"
        autoComplete="name"
        maxLength={40}
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={error.name}
        required
      />
      <TextField
        label="المعرّف"
        dir="ltr"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
        className="text-start"
        value={handle}
        onChange={(event) => setHandle(event.target.value.toLowerCase())}
        hint="حروف لاتينية صغيرة وأرقام وشرطة سفلية."
        error={error.handle}
        required
      />
      <Button type="submit" className="w-full">
        ادخل
      </Button>
      <FullAppNote what="الحسابات" />
    </form>
  );
}
