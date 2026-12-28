import { NextResponse } from 'next/server';
import { requireFamily } from '@/lib/server-auth';

// Is the signed-in account one of the family's? The list stays on the server (never in the app's
// code), so the sign-in screen asks here (src/lib/access.ts).
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const who = await requireFamily(request, { route: 'access', max: 20, windowMs: 60_000 });
  if (who instanceof NextResponse) return who;
  return NextResponse.json({ allowed: true }, { headers: { 'Cache-Control': 'no-store' } });
}
