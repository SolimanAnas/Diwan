'use client';

import { useState } from 'react';
import { AdminPostDialog } from '@/components/admin-post-dialog';
import { Button } from '@/components/ui/button';

export function RestoreHiddenPost({ postId }: { postId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
        أعِد إظهار المنشور
      </Button>
      {open ? (
        <AdminPostDialog postId={postId} intent="restore_post" onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
