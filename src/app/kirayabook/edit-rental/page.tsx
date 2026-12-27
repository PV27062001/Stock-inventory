'use client';

import { logger } from '@/lib/logger';
import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { backTo } from '@/lib/nav-stack';
import { getRental, updateRental, Rental, RentalItem } from '@/firebase/kirayabook/firestore-service';
import { useInventory } from '@/hooks/use-inventory';
import { Trash2, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { BrandLoader, DataLoader } from '@/components/app/brand-loader';

function EditRentalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rentalId = searchParams?.get('rentalId') || '';
  const customerId = searchParams?.get('customerId') || '';
  const { inventory, isLoading: isInventoryLoading } = useInventory();

  const [rental, setRental] = useState<Rental | null>(null);
  
  // Use the RentalItem type for the state to ensure type safety
  const [items, setItems] = useState<RentalItem[]>([{ itemId: '', name: '', quantity: 1, rate: 0 }]);
  const [rentalFrom, setRentalFrom] = useState('');
  const [advanceAmount, setAdvanceAmount] = useState(0);
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!rentalId) return;
    let isMounted = true;
    getRental(rentalId).then(rental => {
        if (!isMounted) return;
        setRental(rental);
        if (rental) {
            setItems(rental.items.map((item: RentalItem) => {
                const inventoryItem = inventory.find(i => i.name === item.name);
                return { 
                  itemId: item.itemId || inventoryItem?.id || '',
                  name: item.name,
                  quantity: item.quantity,
                  rate: item.rate ?? inventoryItem?.price ?? 0 
                };
            }));
            setRentalFrom(new Date(rental.rentalFrom).toISOString().split('T')[0]);
            setAdvanceAmount(rental.advanceAmount || 0);
            setRemarks(rental.remarks || '');
        }
    }).catch((e) => logger.error('Failed to load rental for edit:', e));
    return () => { isMounted = false; };
  }, [rentalId, inventory]);

  const handleItemChange = (index: number, field: keyof RentalItem, value: string | number) => {
    setItems((prevItems) =>
      prevItems.map((item, i) => {
        if (i !== index) return item;

        if (field === 'name') {
          const selectedItem = inventory.find((inv) => inv.name === value);
          return {
            ...item,
            name: value as string,
            itemId: selectedItem?.id || '',
            rate: selectedItem?.price || 0,
          };
        }

        if (field === 'quantity') {
          const parsed = typeof value === 'number' ? value : parseInt(value, 10);
          return { ...item, quantity: isNaN(parsed) ? 0 : parsed };
        }

        if (field === 'rate') {
          const parsed = typeof value === 'number' ? value : parseFloat(value);
          return { ...item, rate: isNaN(parsed) ? 0 : parsed };
        }

        return { ...item, [field]: value as string };
      })
    );
  };

  const addItemField = () => setItems([...items, { itemId: '', name: '', quantity: 1, rate: 0 }]);
  const removeItemField = (index: number) => setItems(items.filter((_, i) => i !== index));

  const handleUpdate = async () => {
    if (!rentalId || !customerId || items.some(i => !i.name) || !rentalFrom) {
      setError('Please fill all required fields: Rented Items and Rental Date.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const validItems = items.filter(i => i.name);
      
      await updateRental(rentalId, {
        items: validItems,
        rentalFrom: new Date(rentalFrom),
        advanceAmount,
        remarks,
      });
      backTo(router, `/kirayabook/customer/${customerId}`);
    } catch (e) {
      setError('Failed to update rental entry. Please try again.');
      logger.error(e);
    }
    setIsSaving(false);
  };
  
  if (isInventoryLoading || !rental) {
      return (
      // The header stays while loading, so Back always works.
      <div className="min-h-screen bg-background">
        <PageHeader title="Edit Rental Entry" />
        <DataLoader label="Loading rental…" />
      </div>
    );
  }

  return (
    <div className="bg-background min-h-screen text-foreground font-sans max-w-md mx-auto">
      <PageHeader title="Edit Rental Entry" />

        <main className="p-4 pb-44">
            {/* Rented Items Section */}
            <div className="mb-6">
                <h2 className="text-base font-semibold mb-3">Rented Items</h2>
                <div className="space-y-3">
                {items.map((item, index) => (
                    <div key={`${item.itemId || 'row'}-${index}`} className="flex items-center gap-2">
                         <Input
                            list="inventory-items"
                            placeholder="Item Name"
                            value={item.name}
                            onChange={(e) => handleItemChange(index, 'name', e.target.value)}
                            className="bg-card border-none rounded-lg text-base placeholder:text-muted-foreground flex-grow"
                        />
                        <Input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => handleItemChange(index, 'quantity', parseInt(e.target.value, 10))}
                            className="bg-card border-none rounded-lg text-base placeholder-gray-500 w-24"
                            min="1"
                        />
                        <Button variant='destructive' size='icon' onClick={() => removeItemField(index)}><Trash2 className="w-4 h-4"/></Button>
                    </div>
                ))}
                </div>
                <datalist id="inventory-items">
                    {inventory.map(item => <option key={item.id} value={item.name} />)}
                </datalist>
                <Button variant="outline" className='mt-4 w-full' onClick={addItemField}>+ Add Another Item</Button>
            </div>

             {/* Date Section */}
            <div className="mb-6">
                <label className='text-sm text-muted-foreground mb-2 block'>Rental From</label>
                <Input type="date" value={rentalFrom} onChange={e => setRentalFrom(e.target.value)} className="bg-card border-none rounded-lg text-base"/>
            </div>

            {/* Amount Section */}
             <div className="mb-6">
                <label className='text-sm text-muted-foreground mb-2 block'>Advance Amount</label>
                <Input type="number" placeholder='e.g. 1000' value={advanceAmount || ''} onChange={e => setAdvanceAmount(Number(e.target.value))} className="bg-card border-none rounded-lg text-base"/>
            </div>

             <div className="mb-6">
                <label className='text-sm text-muted-foreground mb-2 block'>Remarks</label>
                <Textarea value={remarks} onChange={e => setRemarks(e.target.value)} className="bg-card border-none rounded-lg text-base" placeholder="Any notes about the rental..."/>
            </div>

            {error && <p className="text-destructive text-sm mt-4 text-center mb-4">{error}</p>}

        </main>
        <div className="fixed bottom-24 inset-x-0 px-4 max-w-md mx-auto z-50">
            <Button onClick={handleUpdate} disabled={isSaving} className="w-full bg-primary hover:bg-emerald-600 text-primary-foreground font-bold h-12 rounded-xl text-base shadow-elevated">
                {isSaving ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Updating…</> : 'Update Rental Entry'}
            </Button>
        </div>
    </div>
  );
}

export default function EditRentalPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <EditRentalContent />
    </Suspense>
  );
}
