// SERVER ONLY (API routes, src/lib/server-auth.ts). Only these Google accounts may use the app. Set
// SRIAMMAN_ALLOWED_EMAILS on the server (Vercel, .env) as a comma-separated list. It is NOT given to
// the browser (not in next.config env), so the emails never appear in the app's code; the app asks
// /api/access (src/lib/access.ts). The database rules check the same list (Firestore config/access).
const RAW = process.env.SRIAMMAN_ALLOWED_EMAILS || '';

export const ALLOWED_EMAILS = RAW.split(',')
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export const isEmailAllowed = (email?: string | null): boolean => {
  // An empty allowlist means the gate is not configured yet, so allow everyone.
  if (ALLOWED_EMAILS.length === 0) return true;
  if (!email) return false;
  return ALLOWED_EMAILS.includes(email.toLowerCase());
};
