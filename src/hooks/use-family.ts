'use client';

import { useSyncExternalStore } from 'react';
import { getFamily, subscribeFamily, findActive, type FamilyState, type Member } from '@/lib/family';

const SERVER: FamilyState = { members: [], activeId: null };

/** The family profiles for this device, with the active profile. Re-renders when either changes. */
export function useFamily(): FamilyState & { active: Member | null } {
  const state = useSyncExternalStore(subscribeFamily, getFamily, () => SERVER);
  return { ...state, active: findActive(state) };
}
