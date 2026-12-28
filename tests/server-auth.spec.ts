import { expect, test } from '@playwright/test';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { overLimit, verifyIdToken } from '@/lib/server-auth';

// The API routes' sign-in check (SPEC §6 "API routes"): only a valid Firebase ID token for this
// project, signed by Google's key, unexpired, with a verified email, is accepted.

const PROJECT = 'veedu-test';
const NOW = 1_800_000_000;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const certs = { k1: publicKey.export({ type: 'spki', format: 'pem' }).toString() };

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(claims: Record<string, unknown> = {}, opts: { kid?: string; alg?: string; key?: typeof privateKey } = {}) {
  const head = b64({ alg: opts.alg ?? 'RS256', kid: opts.kid ?? 'k1', typ: 'JWT' });
  const body = b64({
    aud: PROJECT,
    iss: `https://securetoken.google.com/${PROJECT}`,
    sub: 'uid-amma',
    iat: NOW - 60,
    auth_time: NOW - 600,
    exp: NOW + 3000,
    email: 'Amma@Example.com',
    email_verified: true,
    ...claims,
  });
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(opts.key ?? privateKey).toString('base64url');
  return `${head}.${body}.${sig}`;
}
const check = (t: string) => verifyIdToken(t, { projectId: PROJECT, certs, now: NOW });

test('a valid token gives the account (email in lower case)', async () => {
  expect(await check(token())).toEqual({ uid: 'uid-amma', email: 'amma@example.com' });
});

test('rejected: signed with another key, unknown key id, or not RS256', async () => {
  expect(await check(token({}, { key: other.privateKey }))).toBeNull();
  expect(await check(token({}, { kid: 'nope' }))).toBeNull();
  expect(await check(token({}, { alg: 'none' }))).toBeNull();
});

test('rejected: changed after signing', async () => {
  const [h, , s] = token().split('.');
  expect(await check(`${h}.${b64({ aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, sub: 'x', email: 'evil@x.com', email_verified: true, iat: NOW, auth_time: NOW, exp: NOW + 100 })}.${s}`)).toBeNull();
});

test('rejected: another project, expired, from the future, unverified email, no subject', async () => {
  expect(await check(token({ aud: 'other-project' }))).toBeNull();
  expect(await check(token({ iss: 'https://securetoken.google.com/other-project' }))).toBeNull();
  expect(await check(token({ exp: NOW - 600 }))).toBeNull();
  expect(await check(token({ iat: NOW + 3600 }))).toBeNull();
  expect(await check(token({ email_verified: false }))).toBeNull();
  expect(await check(token({ sub: '' }))).toBeNull();
});

test('rejected: garbage', async () => {
  for (const t of ['', 'abc', 'a.b.c', 'x'.repeat(5000)]) expect(await check(t)).toBeNull();
});

test('rate limit: the 4th request in the window is refused, a new window is fine', () => {
  const t0 = 1_000_000;
  expect([1, 2, 3].map((i) => overLimit('t:u1', 3, 60_000, t0 + i))).toEqual([false, false, false]);
  expect(overLimit('t:u1', 3, 60_000, t0 + 10)).toBe(true);
  expect(overLimit('t:u2', 3, 60_000, t0 + 10)).toBe(false); // another account has its own count
  expect(overLimit('t:u1', 3, 60_000, t0 + 70_000)).toBe(false);
});
