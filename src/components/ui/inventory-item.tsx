'use client';

import { useState, useEffect } from 'react';
import { Plus, Minus, Pencil, Trash2 } from 'lucide-react';
import { useLanguage } from '@/hooks/use-language';
import { cn } from '@/lib/utils';

interface InventoryItemProps {
  id?: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  lowStockThreshold: number;
  lastUpdated: string;
  dosage?: number;
  onQuantityChange?: (id: string, qty: number, previous: number) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}

/** One stock row: an `li` for a ListGroup, no card of its own. */
export function InventoryItem({ id, name, quantity, unit, category, lowStockThreshold, lastUpdated, dosage, onQuantityChange, onEdit, onDelete }: InventoryItemProps) {
  const [currentQty, setCurrentQty] = useState(quantity);
  const { t } = useLanguage();

  // Keep in sync if the persisted value changes (e.g. after a refetch).
  useEffect(() => {
    setCurrentQty(quantity);
  }, [quantity]);

  const isLowStock = currentQty <= lowStockThreshold;

  const setQty = (next: number) => {
    const q = Math.max(0, next);
    if (q === currentQty) return;
    const prev = currentQty;
    setCurrentQty(q);
    if (id) onQuantityChange?.(id, q, prev);
  };

  const stepBtn = 'flex h-12 w-12 items-center justify-center rounded-full text-foreground';
  const initial = (name.trim()[0] || '?').toUpperCase();

  return (
    <li className="px-4 py-3">
      <div className="flex min-h-16 items-center gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background font-semibold text-muted-foreground"
          aria-hidden
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold">{name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {category}
            {lastUpdated ? ` · ${lastUpdated}` : ''}
            {dosage ? ` · ${dosage} ${t('timesPerDay')}` : ''}
          </p>
          {isLowStock && (
            <p className="truncate text-sm font-semibold text-warn">{currentQty === 0 ? 'Finished' : t('lowStock')}</p>
          )}
        </div>
        <div className="flex items-center rounded-full bg-background p-0.5">
          <button onClick={() => setQty(currentQty - 1)} aria-label="Decrease" className={stepBtn}>
            <Minus className="h-5 w-5" />
          </button>
          <span className="min-w-11 text-center text-base font-semibold leading-tight tabular-nums">
            {currentQty}
            <span className="block text-xs font-medium text-muted-foreground">{unit}</span>
          </span>
          <button onClick={() => setQty(currentQty + 1)} aria-label="Increase" className={cn(stepBtn, 'bg-tint text-tint-foreground')}>
            <Plus className="h-5 w-5" />
          </button>
        </div>
      </div>
      {(onEdit || onDelete) && id && (
        <div className="flex gap-1 pl-[3.25rem]">
          {onEdit && (
            <button onClick={() => onEdit(id)} className="flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-primary">
              <Pencil className="h-4 w-4" aria-hidden /> Edit
            </button>
          )}
          {onDelete && (
            <button onClick={() => onDelete(id)} className="flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-destructive">
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </button>
          )}
        </div>
      )}
    </li>
  );
}
