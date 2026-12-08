'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { clearOfflinePages } from '@/lib/offline-pages';

export function SignOutButton() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    const { error } = await authClient.signOut();
    if (error) {
      setPending(false);
      setFailed(true);
      return;
    }
    await clearOfflinePages();
    dialog.current?.close();
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => {
          setFailed(false);
          dialog.current?.showModal();
        }}
        className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-(--radius-control) border border-danger/30 bg-danger/10 px-5 text-base font-medium text-danger transition-colors duration-150 hover:bg-danger/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        الخروج من هذا الجهاز
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="sign-out-title"
        aria-describedby="sign-out-hint"
        onClick={(event) => {
          // A click on the backdrop (the dialog element itself) dismisses it.
          if (event.target === event.currentTarget && !pending) dialog.current?.close();
        }}
        className="m-auto w-[min(92vw,24rem)] rounded-(--radius-sheet) border border-line bg-surface p-6 text-ink shadow-xl backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]"
      >
        <h2 id="sign-out-title" className="font-verse text-2xl font-bold">
          الخروج من هذا الجهاز؟
        </h2>
        <p id="sign-out-hint" className="mt-2 text-ink-soft">
          ستحتاج إلى رمز دخول جديد حين تعود. لا يُحذف شيء من حسابك.
        </p>
        {failed ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            تعذّر الخروج. تحقّق من الاتصال ثم حاول مرة أخرى.
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => dialog.current?.close()} disabled={pending}>
            ابقَ في حسابي
          </Button>
          <button
            type="button"
            onClick={signOut}
            disabled={pending}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-(--radius-control) bg-danger px-5 text-base font-medium text-white transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? 'جارٍ الخروج…' : 'اخرج'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
