import { logger } from '@/lib/logger';

import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  getDocs,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { firestore } from '@/firebase/setup';
import { InventoryItem } from '@/types';

const inventoryCollection = collection(firestore, 'inventory');

/**
 * Adds a new item to the user's inventory.
 */
export const addInventoryItem = async (item: Omit<InventoryItem, 'id' | 'purchaseDate'>) => {
  try {
    await addDoc(inventoryCollection, {
      ...item,
      purchaseDate: serverTimestamp(),
      expiryDate: item.expiryDate || null,
      imageUrl: item.imageUrl || null,
    });
  } catch (error) {
    logger.error("Error adding inventory item: ", error);
    throw new Error("Failed to add item. Please try again.");
  }
};

/**
 * Fetches all inventory items for a given user.
 */
export const getInventoryItems = async (userId: string) => {
  const q = query(inventoryCollection, where("userId", "==", userId));
  try {
    const querySnapshot = await getDocs(q);
    const items: InventoryItem[] = [];
    querySnapshot.forEach((doc) => {
      items.push({ id: doc.id, ...doc.data() } as InventoryItem);
    });
    return items;
  } catch (error) {
    logger.error("Error fetching inventory items: ", error);
    throw new Error("Failed to fetch inventory. Please try again.");
  }
};

/**
 * Updates an existing inventory item.
 */
export const updateInventoryItem = async (itemId: string, updates: Partial<InventoryItem>) => {
  const itemRef = doc(firestore, 'inventory', itemId);
  try {
    await updateDoc(itemRef, updates);
  } catch (error) {
    logger.error("Error updating inventory item: ", error);
    throw new Error("Failed to update item. Please try again.");
  }
};

/**
 * Deletes an inventory item.
 */
/**
 * Adds `delta` (negative to take away) to an item's count on the server itself, so a count kept on
 * the phone that is out of date never overwrites a newer one (spec 09 "Opens at once").
 */
export const adjustInventoryQuantity = (itemId: string, delta: number) =>
  updateDoc(doc(firestore, 'inventory', itemId), { quantity: increment(delta) });

export const deleteInventoryItem = async (itemId: string) => {
  const itemRef = doc(firestore, 'inventory', itemId);
  try {
    await deleteDoc(itemRef);
  } catch (error) {
    logger.error("Error deleting inventory item: ", error);
    throw new Error("Failed to delete item. Please try again.");
  }
};
