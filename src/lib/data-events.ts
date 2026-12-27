/**
 * In-app "data changed" signals, so every part of the app sees a save straight away (spec 12
 * "Keeping alarms in step"). Without them each screen kept its own copy and the alarm sync only
 * caught up when the app came back to the front, so a dose marked Taken still rang.
 */
export const INVENTORY_CHANGED = 'inventory-changed';
export const HOUSEHOLD_CHANGED = 'household-changed';

const emit = (name: string, detail?: unknown) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name, { detail }));
};

/** An inventory item (stock or medicine) was added, changed or removed. `source` is the hook instance that did it. */
export const inventoryChanged = (source: string) => emit(INVENTORY_CHANGED, { source });
/** A dose, milk entry or milk setting was saved or removed. */
export const householdChanged = () => emit(HOUSEHOLD_CHANGED);
