import type { MoneyType } from '@/firebase/apps/household';

/** Handed from Add to the Money screen, which shows "Saved" with Undo. */
export const MONEY_ADDED_KEY = 'money-added';
export type MoneyAdded = { id: string; amount: number; category: string; type: MoneyType };
