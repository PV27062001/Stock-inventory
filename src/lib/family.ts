// On-device family profiles (Stage 1). One family shares the account's data; each person is a local
// profile with a role and per-app access. Roles are a starting point — access is editable per person.
// This is about simplicity on a shared device, NOT hard security: the data itself is still the signed-in
// account's. Everything lives in this device's localStorage; nothing here changes what the account can read.
import type { ModuleId } from '@/modules/module-paths';
export type { ModuleId };

export type Level = 0 | 1 | 2 | 3; // Hidden, View, Add·edit, Full
export const LEVELS = ['Hidden', 'View', 'Add·edit', 'Full'] as const;
export type RoleId = 'manager' | 'adult' | 'teen' | 'child';
export const CAP_KEYS = ['money', 'settings', 'family'] as const;
export type CapKey = (typeof CAP_KEYS)[number];
export type Caps = Record<CapKey, boolean>;
export interface Member {
  id: string;
  name: string;
  role: RoleId;
  emoji: string;
  /** Optional: the person's email. Adding a member and inviting them is one thing — this is the invite.
   *  On a shared tablet most profiles need no email; it is for someone who will use their own phone. */
  email?: string;
  perms: Record<ModuleId, Level>;
  caps: Caps;
}

/** The home address the invite email points the person to (the live app the Android shell also loads). */
export const APP_URL = 'https://amman-samiyana-kadai.vercel.app';

/** A ready-to-send Google-sign-in invite. Opens the head's own mail app — works with no backend. */
export function inviteMailto(m: { name?: string; email?: string }): string {
  const to = encodeURIComponent(m.email ?? '');
  const subject = encodeURIComponent('Veedu — join our family');
  const body = encodeURIComponent(
    `${m.name ? m.name + ',\n\n' : ''}` +
      `You've been added to our family on Veedu (வீடு), the home app.\n\n` +
      `Open ${APP_URL} on your phone and sign in with this Google account to join.\n\n` +
      `— sent from Veedu`,
  );
  return `mailto:${to}?subject=${subject}&body=${body}`;
}
export interface FamilyState {
  members: Member[];
  activeId: string | null;
}

export const ROLE_META: Record<RoleId, { label: string; ta: string; emoji: string; desc: string }> = {
  manager: { label: 'Manager', ta: 'தலைவர்', emoji: '👑', desc: 'Family head. Full access and can manage members.' },
  adult: { label: 'Adult', ta: 'பெரியவர்', emoji: '🧑', desc: 'All apps, add & edit. Cannot manage members.' },
  teen: { label: 'Teen', ta: 'இளையவர்', emoji: '🧒', desc: 'Own medicine ticks, enter milk, see stock. No money.' },
  child: { label: 'Child', ta: 'குழந்தை', emoji: '👶', desc: 'Just tick their own medicines.' },
};

// The apps shown in the family permission editor — every launcher app, so any of them is tunable per
// person (the Ledger app is on the launcher; only its Rentals *tab* is feature-flagged off).
export const FAMILY_MODULES: { id: ModuleId; name: string; ta: string; emoji: string }[] = [
  { id: 'medicines', name: 'Medicines', ta: 'மருந்து', emoji: '💊' },
  { id: 'milk', name: 'Milk', ta: 'பால்', emoji: '🥛' },
  { id: 'money', name: 'Money', ta: 'பணம்', emoji: '💰' },
  { id: 'personal', name: 'Stock', ta: 'சரக்கு', emoji: '📦' },
  { id: 'goldpower', name: 'Gold & Power', ta: 'தங்கம்', emoji: '🪙' },
  { id: 'ledger', name: 'Ledger', ta: 'கணக்கு', emoji: '📒' },
];

const FULL: Record<ModuleId, Level> = { medicines: 3, milk: 3, money: 3, personal: 3, goldpower: 1, ledger: 3 };
export const ROLE_DEFAULTS: Record<RoleId, { perms: Record<ModuleId, Level>; caps: Caps }> = {
  manager: { perms: { ...FULL }, caps: { money: true, settings: true, family: true } },
  adult: { perms: { ...FULL }, caps: { money: true, settings: true, family: false } },
  teen: { perms: { medicines: 2, milk: 2, money: 0, personal: 1, goldpower: 1, ledger: 0 }, caps: { money: false, settings: false, family: false } },
  child: { perms: { medicines: 2, milk: 0, money: 0, personal: 0, goldpower: 0, ledger: 0 }, caps: { money: false, settings: false, family: false } },
};
export const roleDefaults = (role: RoleId) => ({ perms: { ...ROLE_DEFAULTS[role].perms }, caps: { ...ROLE_DEFAULTS[role].caps } });

const KEY = 'veedu-family-v1';
const listeners = new Set<() => void>();
let state: FamilyState = read();

function read(): FamilyState {
  if (typeof window === 'undefined') return { members: [], activeId: null };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as FamilyState;
  } catch {
    /* unreadable storage: start empty */
  }
  return { members: [], activeId: null };
}
function commit(next: FamilyState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore quota / private mode */
  }
  listeners.forEach((l) => l());
}

export const getFamily = (): FamilyState => state;
export function subscribeFamily(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Create the owner's Manager profile on first run so a single-user family just works, unchanged. */
export function ensureOwner(name: string) {
  if (state.members.length) return;
  commit({ members: [{ id: 'owner', name: name || 'You', role: 'manager', emoji: '👑', ...roleDefaults('manager') }], activeId: 'owner' });
}
export function addMember(m: Omit<Member, 'id'>): string {
  const id = 'm' + Date.now().toString(36);
  commit({ ...state, members: [...state.members, { ...m, id }] });
  return id;
}
export function updateMember(id: string, patch: Partial<Member>) {
  commit({ ...state, members: state.members.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
}
export function removeMember(id: string) {
  const members = state.members.filter((x) => x.id !== id);
  commit({ members, activeId: state.activeId === id ? members[0]?.id ?? null : state.activeId });
}
export function setActive(id: string) {
  commit({ ...state, activeId: id });
}

export const findActive = (s: FamilyState): Member | null => s.members.find((m) => m.id === s.activeId) ?? s.members[0] ?? null;

// Permission reads. With no profiles set (the default), everything is allowed, so nothing breaks.
// The family head (a Manager / anyone with `caps.family`) is the admin and is never locked out of an
// app — they always get Full. This stops "head can't open X" whenever a module's default is restrictive.
export const levelFor = (m: Member | null, module: ModuleId): Level =>
  !m ? 3 : m.caps.family ? 3 : m.perms[module] ?? 0;
export const canOpen = (m: Member | null, module: ModuleId): boolean => levelFor(m, module) > 0;
export const canEdit = (m: Member | null, module: ModuleId): boolean => levelFor(m, module) >= 2;
export const hasCap = (m: Member | null, cap: CapKey): boolean => (m ? m.caps[cap] : true);
export function isCustom(m: Member): boolean {
  const d = ROLE_DEFAULTS[m.role];
  return FAMILY_MODULES.some(({ id }) => m.perms[id] !== d.perms[id]) || CAP_KEYS.some((k) => m.caps[k] !== d.caps[k]);
}
