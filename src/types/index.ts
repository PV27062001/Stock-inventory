
import { Timestamp } from 'firebase/firestore';

export type Unit = 'g' | 'kg' | 'l' | 'ml' | 'units';

export interface InventoryItem {
  id: string;
  name: string;
  quantity: number;
  category: 'Grocery' | 'Medicine' | string; 
  purchaseDate: Timestamp;
  expiryDate?: Timestamp;
  imageUrl?: string;
  notes?: string;
  userId: string;

  // Grocery-specific fields
  unit?: Unit;
  barcode?: string; // scanned EAN / UPC, so the same product is recognised next time

  // Medicine-specific fields
  dosage?: number; // e.g., pills per day
  dailyAlert?: boolean;
  reminderTimes?: string[]; // Format: ["HH:MM", "HH:MM"]
  /** Times of day ('m' morning, 'a' afternoon, 'e' evening, 'n' night), same order as reminderTimes. */
  timesOfDay?: string[];
  /** Tablets each time: 0.5, 1 or 2 (1 when missing). */
  doseAmount?: number;
  /** Taken before or after food. */
  withFood?: 'before' | 'after';

  // Common optional field for both
  lowStockThreshold?: number;
}
