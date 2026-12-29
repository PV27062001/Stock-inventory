import { expect, test } from '@playwright/test';
import {
  ROLE_DEFAULTS, FAMILY_MODULES, roleDefaults, canOpen, canEdit, levelFor, hasCap,
  type Member, type RoleId, type ModuleId,
} from '@/lib/family';
import { MODULE_PREFIXES, moduleIdForPath } from '@/modules/module-paths';

// The access rules from docs/specs/13-family-and-access.md. Pure logic, no browser.
// This is UX enforcement for a shared device — the real data boundary is firestore.rules + /api/access.

const ALL_MODULES = MODULE_PREFIXES.map((m) => m.id);
const ROLES = Object.keys(ROLE_DEFAULTS) as RoleId[];

const member = (role: RoleId, over: Partial<Member> = {}): Member => ({
  id: role, name: role, role, emoji: 'x', ...roleDefaults(role), ...over,
});

// --- Config integrity: no app can ship "Hidden by accident" (the Ledger bug, as a class) ---

test('every launcher app has an explicit level in every role', () => {
  for (const role of ROLES) {
    for (const id of ALL_MODULES) {
      expect(typeof ROLE_DEFAULTS[role].perms[id], `${role} is missing a level for ${id}`).toBe('number');
    }
  }
});

test('the family editor can tune every launcher app', () => {
  const editable = new Set(FAMILY_MODULES.map((m) => m.id));
  for (const id of ALL_MODULES) {
    expect(editable.has(id as ModuleId), `${id} is a launcher app but not tunable in the family editor`).toBe(true);
  }
});

// --- The head is never locked out (regression for the "head can't open Ledger" bug) ---

test('the family head (caps.family) can open and edit every app', () => {
  const head = member('manager');
  expect(head.caps.family).toBe(true);
  for (const id of ALL_MODULES) {
    expect(canOpen(head, id), `head cannot open ${id}`).toBe(true);
    expect(canEdit(head, id), `head cannot edit ${id}`).toBe(true);
  }
});

test('caps.family overrides restrictive per-app levels', () => {
  // A profile with everything hidden, but granted "Manage family", still gets Full everywhere.
  const custom = member('child', { caps: { money: false, settings: false, family: true } });
  expect(levelFor(custom, 'money')).toBe(3);
  expect(canOpen(custom, 'ledger')).toBe(true);
});

test('Adult (not head) gets Full Ledger from the preset', () => {
  const adult = member('adult');
  expect(adult.caps.family).toBe(false);
  expect(canOpen(adult, 'ledger')).toBe(true);
});

// --- A restricted profile is actually blocked ---

test('Child can only open their medicines', () => {
  const child = member('child');
  expect(canOpen(child, 'medicines')).toBe(true);
  expect(canOpen(child, 'money')).toBe(false);
  expect(canOpen(child, 'ledger')).toBe(false);
  expect(canOpen(child, 'milk')).toBe(false);
});

test('Teen has no money and cannot see amounts', () => {
  const teen = member('teen');
  expect(canOpen(teen, 'money')).toBe(false);
  expect(hasCap(teen, 'money')).toBe(false);
  expect(canOpen(teen, 'milk')).toBe(true); // can enter milk
});

// --- No profile set (the default single user): everything is allowed, nothing breaks ---

test('with no active profile, everything is allowed', () => {
  for (const id of ALL_MODULES) expect(canOpen(null, id)).toBe(true);
  expect(hasCap(null, 'money')).toBe(true);
});

// --- The route guard's path → module mapping (what ModuleGuard enforces on) ---

test('moduleIdForPath maps every guarded route to its app', () => {
  expect(moduleIdForPath('/money')).toBe('money');
  expect(moduleIdForPath('/money/add')).toBe('money');
  expect(moduleIdForPath('/medicines/add')).toBe('medicines');
  expect(moduleIdForPath('/inventory')).toBe('personal');
  expect(moduleIdForPath('/add-item')).toBe('personal');
  expect(moduleIdForPath('/gold-power')).toBe('goldpower');
  expect(moduleIdForPath('/kirayabook')).toBe('ledger');
  expect(moduleIdForPath('/kirayabook/customers')).toBe('ledger');
});

test('launcher and settings are not module-gated', () => {
  // These must never be blocked by the module guard (settings/family is gated by caps.family itself).
  expect(moduleIdForPath('/apps')).toBe(null);
  expect(moduleIdForPath('/settings')).toBe(null);
  expect(moduleIdForPath('/settings/family')).toBe(null);
});
