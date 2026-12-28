'use client';

import { logger } from '@/lib/logger';

import { useState, useEffect, useCallback, useRef } from 'react';
import { InventoryItem } from '@/types';
import {
  addInventoryItem,
  adjustInventoryQuantity,
  updateInventoryItem,
  deleteInventoryItem,
  getInventoryItems,
} from './firestore-service';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { INVENTORY_CHANGED, inventoryChanged } from '@/lib/data-events';

let nextId = 0;

// Items kept between screens and app starts (spec 09 "Opens at once"): a screen shows them at once
// and refreshes quietly, so Medicines and Stock never show a loading screen after the first time.
export const INVENTORY_CACHE_KEY = 'inventory-cache-v1';
const kept = new Map<string, InventoryItem[]>();
const readKept = (uid: string): InventoryItem[] | undefined => {
  if (!kept.has(uid) && typeof window !== 'undefined') {
    try {
      const saved = JSON.parse(localStorage.getItem(INVENTORY_CACHE_KEY) || 'null') as { uid: string; items: InventoryItem[] } | null;
      if (saved?.uid === uid && Array.isArray(saved.items)) kept.set(uid, saved.items);
    } catch {
      /* nothing kept */
    }
  }
  return kept.get(uid);
};
/** Forgets the kept items (sign-out). */
export const clearInventoryKept = () => kept.clear();

const keep = (uid: string, items: InventoryItem[]) => {
  kept.set(uid, items);
  try {
    localStorage.setItem(INVENTORY_CACHE_KEY, JSON.stringify({ uid, items }));
  } catch {
    /* storage full or unavailable: this visit only */
  }
};

export function useInventory() {
  const { user, loading: authLoading } = useAuthUser();
  const [items, setItems] = useState<InventoryItem[]>(() => (user ? readKept(user.uid) ?? [] : []));
  const [loading, setLoading] = useState(() => !(user && readKept(user.uid)));
  // Every screen (and the alarm sync) has its own copy; a save anywhere refreshes the others.
  const self = useRef(`inv-${++nextId}`);
  // True once the items on screen came from the server or the phone's kept copy, so an empty list
  // from a failed first read is never kept as if the account had no items.
  const real = useRef(false);

  const fetchItems = useCallback(async (silent = false) => {
    if (authLoading) return; // wait for auth to resolve before deciding
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    const cached = readKept(user.uid);
    if (cached) {
      // Kept items go on screen now; the refresh below runs without a loading screen.
      silent = true;
      real.current = true;
      setItems(cached);
      setLoading(false);
    }
    if (!silent) setLoading(true);
    try {
      const userItems = await getInventoryItems(user.uid);
      real.current = true;
      keep(user.uid, userItems);
      setItems(userItems);
    } catch (error) {
      logger.error(error);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    const onChanged = (e: Event) => {
      if ((e as CustomEvent<{ source?: string }>).detail?.source !== self.current) fetchItems(true);
    };
    window.addEventListener(INVENTORY_CHANGED, onChanged);
    return () => window.removeEventListener(INVENTORY_CHANGED, onChanged);
  }, [fetchItems]);

  const addItem = async (item: Omit<InventoryItem, 'id' | 'purchaseDate' | 'userId'>) => {
    if (!user) throw new Error("User not authenticated");
    const newItem = { ...item, userId: user.uid };
    await addInventoryItem(newItem);
    await fetchItems(true); // silent refresh to pick up the new item's id
    inventoryChanged(self.current);
  };

  // Changes made on this screen are kept too, so the next screen opens with them.
  useEffect(() => {
    if (user && !loading && real.current) keep(user.uid, items);
  }, [user, loading, items]);

  /** Adds or takes away tablets / units. The screen changes at once; the server adds it to its own count. */
  const adjustQuantity = async (itemId: string, delta: number) => {
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, quantity: (i.quantity ?? 0) + delta } : i)));
    try {
      await adjustInventoryQuantity(itemId, delta);
    } catch (err) {
      setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, quantity: (i.quantity ?? 0) - delta } : i)));
      throw err;
    }
    inventoryChanged(self.current);
  };

  const updateItem = async (itemId: string, updates: Partial<InventoryItem>) => {
    // Optimistic local update — no full-screen reload.
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, ...updates } : i)));
    await updateInventoryItem(itemId, updates);
    inventoryChanged(self.current);
  };

  const deleteItem = async (itemId: string) => {
    // Optimistic local removal — no full-screen reload.
    setItems((prev) => prev.filter((i) => i.id !== itemId));
    await deleteInventoryItem(itemId);
    inventoryChanged(self.current);
  };

  return { items, loading, addItem, updateItem, adjustQuantity, deleteItem, refresh: fetchItems };
}
