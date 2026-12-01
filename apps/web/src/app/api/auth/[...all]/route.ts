import { getAuth } from '@/lib/auth';

// All Better Auth endpoints (sign-in codes, Google OAuth, sessions) live under /api/auth.
export function GET(request: Request) {
  return getAuth().handler(request);
}

export function POST(request: Request) {
  return getAuth().handler(request);
}
