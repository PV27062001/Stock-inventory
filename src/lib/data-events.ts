/**
 * In-app "inventory changed" signal, so every screen (and the alarm sync) re-reads stock/medicine
 * items after an add, edit or delete instead of keeping a stale copy. (Doses, milk and money are now
 * live from Firestore's own cache, so they need no event — see spec 12 "One live source of truth".)
 */
export const INVENTORY_CHANGED = 'inventory-changed';

const emit = (name: string, detail?: unknown) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name, { detail }));
};

/** An inventory item (stock or medicine) was added, changed or removed. `source` is the hook instance that did it. */
export const inventoryChanged = (source: string) => emit(INVENTORY_CHANGED, { source });
