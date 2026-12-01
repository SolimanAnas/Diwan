'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function SignOutButton() {
  const router = useRouter();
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
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <Button variant="secondary" onClick={signOut} disabled={pending}>
        {pending ? 'جارٍ الخروج…' : 'الخروج من هذا الجهاز'}
      </Button>
      {failed ? (
        <p role="alert" className="text-sm text-danger">
          تعذّر الخروج. تحقّق من الاتصال ثم حاول مرة أخرى.
        </p>
      ) : null}
    </div>
  );
}
