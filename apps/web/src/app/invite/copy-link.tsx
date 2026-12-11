'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 3000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? 'نُسخ الرابط' : 'انسخ الرابط'}
    </Button>
  );
}
