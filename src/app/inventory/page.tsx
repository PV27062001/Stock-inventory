'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus, Search, Package, List, ScanBarcode } from 'lucide-react';
import { useLanguage } from '@/hooks/use-language';
import { InventoryItem } from '@/components/ui/inventory-item';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { ModuleHeader } from '@/components/ui/module-header';
import { useUndo } from '@/components/apps/feedback';
import { Hero, ListGroup, EmptyState, LoadingNote, chip, fieldClass, pill, BiLabel } from '@/components/apps/shared';
import type { InventoryItem as InventoryItemType } from '@/types';

const CATEGORIES = [
  { id: 'all', en: 'All', ta: 'அனைத்தும்' },
  { id: 'groceries', en: 'Groceries', ta: 'மளிகை' },
  { id: 'medicines', en: 'Medicines', ta: 'மருந்துகள்' },
  { id: 'veggies', en: 'Vegetables', ta: 'காய்கறி' },
  { id: 'kitchen', en: 'Kitchen', ta: 'சமையலறை' },
];

/** Stock home: the answer card (how many items are running low), then every item in one card. */
export default function InventoryPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { items, loading, addItem, updateItem, deleteItem } = useInventory();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');
  const undo = useUndo();

  const formatUpdated = (ts: InventoryItemType['purchaseDate']) => {
    const d = ts && typeof (ts as { toDate?: () => Date }).toDate === 'function'
      ? (ts as { toDate: () => Date }).toDate()
      : null;
    return d ? d.toLocaleDateString() : '';
  };

  const matchesCategory = (item: InventoryItemType, id: string) => {
    const c = (item.category || '').toLowerCase();
    switch (id) {
      case 'groceries': return c.startsWith('grocer');
      case 'medicines': return c.startsWith('medicin');
      case 'veggies': return c.startsWith('veg');
      case 'kitchen': return c.startsWith('kitchen');
      default: return true;
    }
  };

  const low = items.filter((i) => i.quantity <= (i.lowStockThreshold ?? 0)).length;
  const list = items.filter(
    (i) => matchesCategory(i, tab) && (!search || i.name.toLowerCase().includes(search.toLowerCase())),
  );

  const handleQtyChange = (id: string, qty: number, previous: number) => {
    updateItem(id, { quantity: qty }).catch(() => {});
    const name = items.find((i) => i.id === id)?.name ?? 'Item';
    undo.show(`${name}: ${previous} → ${qty}`, () => updateItem(id, { quantity: previous }).catch(() => {}));
  };

  const handleDeleteItem = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    deleteItem(id).catch(() => {});
    undo.show(`${item.name} deleted`, async () => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id: _id, purchaseDate: _p, userId: _u, ...rest } = item;
      await addItem(rest).catch(() => {});
    });
  };

  return (
    <main className="min-h-screen bg-background pb-32 text-foreground">
      <ModuleHeader title="Stock" subtitle="வீட்டு பொருட்கள்" />

      <section className="mx-auto max-w-2xl space-y-4 p-4">
        <Hero
          eyebrow="At home · வீட்டில்"
          title={loading ? '…' : low === 0 ? 'All stocked' : `${low} running out`}
          subtitle={loading ? undefined : low === 0 ? 'எல்லாம் இருப்பு உள்ளது' : 'குறைவாக உள்ள பொருட்கள்'}
        >
          <div className="grid grid-cols-2 gap-2">
            <Link href="/alerts" className={pill('filled')}>
              <List className="h-5 w-5" aria-hidden /> <BiLabel en="To buy" ta="வாங்க" />
            </Link>
            <Link href="/add-item" className={pill('tonal')}>
              <ScanBarcode className="h-5 w-5" aria-hidden /> <BiLabel en="Scan" ta="ஸ்கேன்" />
            </Link>
          </div>
        </Hero>

        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            className={`${fieldClass} pl-12`}
            placeholder={t('search')}
            aria-label={t('search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar">
          {CATEGORIES.map((c) => (
            <button key={c.id} onClick={() => setTab(c.id)} aria-pressed={tab === c.id} className={`${chip(tab === c.id)} whitespace-nowrap rounded-full`}>
              {c.en} · {c.ta}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingNote label={t('loading')} />
        ) : list.length === 0 ? (
          <EmptyState icon={Package} title={t('noItems')} text="Add your first item. · முதல் பொருளை சேர்." action={{ label: `+ ${t('addItem')}`, href: '/add-item' }} />
        ) : (
          <ListGroup>
            {list.map((item) => (
              <InventoryItem
                key={item.id}
                id={item.id}
                name={item.name}
                quantity={item.quantity}
                unit={item.unit || 'units'}
                category={item.category}
                lowStockThreshold={item.lowStockThreshold ?? 0}
                lastUpdated={formatUpdated(item.purchaseDate)}
                dosage={item.dosage}
                onQuantityChange={handleQtyChange}
                onEdit={(id) => router.push(`/add-item?id=${id}`)}
                onDelete={handleDeleteItem}
              />
            ))}
          </ListGroup>
        )}
      </section>

      <div className="pointer-events-none fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-40 w-full max-w-md -translate-x-1/2 px-4">
        <div className="flex justify-end">
          <Link
            href="/add-item"
            aria-label={t('addItem')}
            className={`${pill('filled', 'lg')} pointer-events-auto`}
          >
            <Plus className="h-6 w-6" aria-hidden /> <BiLabel en="Add item" ta="சேர்" />
          </Link>
        </div>
      </div>
      {undo.bar}
    </main>
  );
}
