import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/viewer';

const headers = { 'Cache-Control': 'no-store' };

export const dynamic = 'force-dynamic';

/**
 * Minimal signed-in viewer for the client header. The public shell renders
 * without auth; this endpoint hydrates the account controls after navigation.
 */
export async function GET() {
  const viewer = await getViewer();

  return NextResponse.json(
    {
      viewer: viewer
        ? {
            user: { id: viewer.user.id, role: viewer.user.role },
            profile: viewer.profile
              ? { handle: viewer.profile.handle, displayName: viewer.profile.displayName }
              : null,
          }
        : null,
    },
    { headers },
  );
}
