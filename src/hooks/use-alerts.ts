import { useState, useEffect } from 'react';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { InventoryItem } from '@/types';

export type AlertType = 'low-stock';

export interface Alert {
  id: string;
  type: AlertType;
  item: InventoryItem;
  message: string;
  time?: string;
}

/**
 * The "To buy" list: stock/medicine items at or below their low-stock threshold. Medicine REMINDERS
 * are NOT here — they are scheduled as native alarms at their time by ReminderSync (spec 12). An older
 * version of this hook also produced medicine reminder "alerts", which AlertProvider then fired as a
 * browser notification whenever inventory changed — so buying stock popped a "take your dose" notice.
 * That whole path was removed; this hook now only lists what is running low.
 */
export function useAlerts() {
  const { items } = useInventory();
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    const low = items
      .filter((item) => item.lowStockThreshold != null && item.quantity <= item.lowStockThreshold)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map<Alert>((item) => ({
        id: `low-stock-${item.id}`,
        type: 'low-stock',
        item,
        message: `${item.name} is running low (${item.quantity} left).`,
      }));
    setAlerts(low);
  }, [items]);

  return { alerts };
}
