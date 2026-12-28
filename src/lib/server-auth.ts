/**
 * Server only. Checks the Firebase sign-in token a request carries (Authorization: Bearer <ID token>)
 * and that the account is one of the family's (SRIAMMAN_ALLOWED_EMAILS, a server-only variable), so
 * the app's API routes can't be used by anyone else (SPEC §6 "API routes"). No package: the token is
 * a JWT signed by Google, checked with Node's crypto against Google's published certificates.
 */
import { createVerify } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isEmailAllowed } from '@/lib/allowed-users';

const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export type Family = { uid: string; email: string };
type Certs = Record<string, string>;

let certCache: { certs: Certs; until: number } | null = null;

async function googleCerts(): Promise<Certs> {
  if (certCache && Date.now() < certCache.until) return certCache.certs;
  const res = await fetch(CERTS_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(`certificates ${res.status}`);
  const age = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
  certCache = { certs: (await res.json()) as Certs, until: Date.now() + age * 1000 };
  return certCache.certs;
}

const part = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

/**
 * The token's account when it is a valid, unexpired Firebase ID token for this project with a
 * verified email; otherwise null. `certs` and `now` (seconds) are for tests.
 */
export async function verifyIdToken(
  token: string,
  opts: { projectId?: string; certs?: Certs; now?: number } = {},
): Promise<Family | null> {
  const projectId = opts.projectId ?? process.env.SRIAMMAN_FIREBASE_PROJECT_ID ?? '';
  const pieces = token.split('.');
  if (!projectId || pieces.length !== 3 || token.length > 4096) return null;
  try {
    const [h, p, sig] = pieces;
    const header = part(h);
    const claims = part(p);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
    const cert = (opts.certs ?? (await googleCerts()))[header.kid];
    if (!cert) return null;
    const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(cert, Buffer.from(sig, 'base64url'));
    if (!ok) return null;
    const now = opts.now ?? Math.floor(Date.now() / 1000);
    const skew = 300; // phones whose clock is a few minutes off
    if (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128) return null;
    if (!(claims.exp > now - skew) || !(claims.iat <= now + skew) || !(claims.auth_time <= now + skew)) return null;
    if (claims.email_verified !== true || typeof claims.email !== 'string') return null;
    return { uid: claims.sub, email: claims.email.toLowerCase() };
  } catch {
    return null;
  }
}

// A few requests a minute per account and route, kept per server instance: enough for the family,
// a hard stop for a script with a stolen token.
const hits = new Map<string, number[]>();
export function overLimit(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 500) hits.delete(hits.keys().next().value as string);
  return recent.length > max;
}

/** For a server action: throws unless the token is a family account's and under the limit. */
export async function requireFamilyToken(idToken: string, route: string): Promise<Family> {
  const who = typeof idToken === 'string' && idToken ? await verifyIdToken(idToken) : null;
  if (!who || !isEmailAllowed(who.email)) throw new Error('Sign in first');
  if (overLimit(`${route}:${who.uid}`, 10, 60_000)) throw new Error('Too many requests, try again in a minute');
  return who;
}

/**
 * For an API route: the signed-in family account, or the response to send back (401 no or bad
 * token, 403 not a family account, 429 too many requests).
 */
export async function requireFamily(
  request: Request,
  limit: { route: string; max: number; windowMs: number },
): Promise<Family | NextResponse> {
  const auth = request.headers.get('authorization') || '';
  const token = /^Bearer (.+)$/.exec(auth)?.[1];
  const who = token ? await verifyIdToken(token) : null;
  if (!who) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (!isEmailAllowed(who.email)) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  if (overLimit(`${limit.route}:${who.uid}`, limit.max, limit.windowMs)) {
    return NextResponse.json({ error: 'Too many requests, try again in a minute' }, { status: 429 });
  }
  return who;
}
