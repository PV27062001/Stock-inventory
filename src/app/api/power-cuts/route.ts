import { NextResponse } from 'next/server';
import { CIRCLE_CODES, type PowerCut } from '@/lib/power-cuts';

/**
 * Planned power cuts from the official TNPDCL page, which needs a 6-digit code per lookup.
 * GET starts a lookup: it opens a session and returns the code image plus a token for that
 * session. The panel reads the digits (src/lib/power-cuts.ts) and POSTs them back with one
 * Coimbatore circle; this route submits the form and returns the table rows.
 * Family use only: the panel caches results for 6 hours, so this runs a few times a day.
 */

// Run in Mumbai, close to the TNPDCL servers.
export const preferredRegion = 'bom1';
export const dynamic = 'force-dynamic';

const BASE = 'https://www.tnebltd.gov.in';
const PAGE = `${BASE}/outages/viewshutdown.xhtml`;
const IMAGE = `${BASE}/outages/captcha.jpg?pfdrid_c=true`;
const TIMEOUT_MS = 12000;
const HEADERS = { 'User-Agent': 'SriAmmanFamilyApp/1.0 (personal, low volume)' };

type Session = { cookie: string; action: string; viewState: string };

const notAllowed = (request: Request) => {
  // Other websites must not be able to run lookups through this app.
  const site = request.headers.get('sec-fetch-site');
  return Boolean(site && site !== 'same-origin');
};

const encode = (s: Session) => Buffer.from(JSON.stringify(s)).toString('base64url');
function decode(token: unknown): Session | null {
  if (typeof token !== 'string' || token.length > 2000) return null;
  try {
    const s = JSON.parse(Buffer.from(token, 'base64url').toString());
    if (/^JSESSIONID=[A-F0-9]+$/.test(s.cookie) && /^\/outages\/viewshutdown\.xhtml(;jsessionid=[A-F0-9]+)?$/.test(s.action) && typeof s.viewState === 'string') {
      return s;
    }
  } catch {
    /* fall through */
  }
  return null;
}

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

/** Table rows → cuts. Columns: Date Of Outage, Town, Substation, Feeder, Location, Type of work, From, To. */
function parseRows(html: string): PowerCut[] {
  const cuts: PowerCut[] = [];
  for (const row of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
    const cells = (row.match(/<td[^>]*>[\s\S]*?<\/td>/g) ?? []).map(text);
    const m = cells[0]?.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (!m || cells.length < 8) continue;
    cuts.push({
      date: `${m[3]}-${m[2]}-${m[1]}`,
      town: cells[1],
      substation: cells[2],
      feeder: cells[3],
      location: cells[4].replace(/\s*,\s*/g, ', ').replace(/(, )+/g, ', '),
      work: cells[5].replace(/Maintenanace/gi, 'Maintenance'),
      from: cells[6],
      to: cells[7],
    });
  }
  return cuts;
}

export async function GET(request: Request) {
  if (notAllowed(request)) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  try {
    const page = await fetch(PAGE, { headers: HEADERS, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    const html = await page.text();
    const cookie = page.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('JSESSIONID='));
    const action = html.match(/<form[^>]*action="([^"]+)"/)?.[1];
    const viewState = html.match(/name="javax\.faces\.ViewState"[^>]*value="([^"]+)"/)?.[1];
    if (!page.ok || !cookie || !action || !viewState) throw new Error('TNPDCL page changed');

    const img = await fetch(IMAGE, { headers: { ...HEADERS, Cookie: cookie }, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!img.ok) throw new Error(`Code image: ${img.status}`);
    const image = `data:image/jpeg;base64,${Buffer.from(await img.arrayBuffer()).toString('base64')}`;
    return NextResponse.json({ token: encode({ cookie, action, viewState }), image });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (notAllowed(request)) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  const body = await request.json().catch(() => null);
  const session = decode(body?.token);
  const code = String(body?.code ?? '');
  const circle = String(body?.circle ?? '');
  if (!session || !/^\d{6}$/.test(code) || !CIRCLE_CODES.includes(circle)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const form = new FormData();
  form.set('j_idt6', 'j_idt6');
  form.set('j_idt6:appcat_focus', '');
  form.set('j_idt6:appcat_input', circle);
  form.set('j_idt6:cap', code);
  form.set('j_idt6:submit3', '');
  form.set('javax.faces.ViewState', session.viewState);
  try {
    const res = await fetch(`${BASE}${session.action}`, {
      method: 'POST',
      headers: { ...HEADERS, Cookie: session.cookie },
      body: form,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const html = await res.text();
    if (!res.ok) throw new Error(`TNPDCL: ${res.status}`);
    // A wrong code returns the form again; a right one returns the table (headed "Date Of Outage").
    if (!/Date Of Outage/i.test(html)) return NextResponse.json({ ok: false, reason: 'code' });
    return NextResponse.json({ ok: true, cuts: parseRows(html) });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 502 });
  }
}
