// Households (multi-family backend) — the data model. See docs/specs/14-households.md.
// This file is types + path builders + pure helpers only; the Firestore reads/writes that use them
// come in the onboarding/invite phases. Normalised, small docs — never one big JSON blob.
import type { Level, ModuleId, Caps } from '@/lib/family';
import { roleDefaults as familyRoleDefaults } from '@/lib/family';

export type HRole = 'head' | 'adult' | 'teen' | 'child';
export const H_ROLES: HRole[] = ['head', 'adult', 'teen', 'child'];

/** Denormalised onto the user doc so one read gives the whole family list — no query. */
export interface Membership {
  role: HRole;
  memberId: string;
  familyName: string;
}

/** users/{uid} — the single read on sign-in. */
export interface UserDoc {
  email: string;
  name?: string;
  photo?: string;
  memberships: Record<string, Membership>; // familyId -> Membership
  activeFamilyId: string | null;
  activeMemberId: string | null; // head may change it; a non-head is pinned to their own
}

/** families/{fid} */
export interface FamilyDoc {
  name: string;
  headUids: string[];
  memberCount: number;
  createdAt?: unknown; // serverTimestamp at write time
  updatedAt?: unknown;
}

/** families/{fid}/members/{memberId} — one small doc per person (id === uid for account members). */
export interface MemberDoc {
  uid: string | null; // null for a device-only child (no account)
  name: string;
  email?: string | null;
  role: HRole;
  emoji: string;
  perms: Record<ModuleId, Level>;
  caps: Caps;
  addedBy?: string;
  addedAt?: unknown;
  /** Present only transiently in the write that joins via a code; the rules check it, then it is dropped. */
  viaCode?: string;
}

export interface EmailInvite {
  familyId: string;
  role: HRole;
  invitedBy: string;
  createdAt?: unknown;
}

export interface CodeInvite {
  familyId: string;
  role: HRole;
  invitedBy: string;
  revoked: boolean;
  expiresAt: unknown; // Timestamp; the rules require it to be in the future
  createdAt?: unknown;
}

/**
 * One source of truth for every collection/document path, so reads and writes never drift apart and
 * there are no ad-hoc path strings. Household data (medicines, milk, money…) lives UNDER the family,
 * keyed by area, so switching family switches the data.
 */
export const paths = {
  user: (uid: string) => `users/${uid}`,
  family: (fid: string) => `families/${fid}`,
  members: (fid: string) => `families/${fid}/members`,
  member: (fid: string, memberId: string) => `families/${fid}/members/${memberId}`,
  // household data root; areas nest beneath, e.g. data/medicines/items/{id}, data/milk/entries/{id}
  dataArea: (fid: string, area: string) => `families/${fid}/data/${area}`,
  emailInvite: (email: string) => `invites_by_email/${email.trim().toLowerCase()}`,
  codeInvite: (code: string) => `invites_by_code/${code}`,
} as const;

// The households roles reuse the existing per-app perms/caps presets (head == the old "manager").
const ROLE_PRESET = { head: 'manager', adult: 'adult', teen: 'teen', child: 'child' } as const;
export const hRoleDefaults = (role: HRole): { perms: Record<ModuleId, Level>; caps: Caps } =>
  familyRoleDefaults(ROLE_PRESET[role]);

export const ROLE_EMOJI: Record<HRole, string> = { head: '👑', adult: '🧑', teen: '🧒', child: '👶' };

/** A short, unambiguous invite code like "K4P-9ZT" (no 0/O/1/I to avoid mis-typing). */
export function newInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `${s.slice(0, 3)}-${s.slice(3)}`;
}

/** Is this person a head of the family (drives the profile-switcher and member management)? */
export const isHead = (family: Pick<FamilyDoc, 'headUids'>, uid: string | null | undefined): boolean =>
  !!uid && family.headUids.includes(uid);
