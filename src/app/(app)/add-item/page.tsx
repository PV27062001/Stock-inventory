'use client';

import { logger } from '@/lib/logger';

import { useState, useEffect, useRef, Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { backTo } from '@/lib/nav-stack';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { getSharedBarcode, saveSharedBarcode } from '@/firebase/firestore/barcode-list';
import { useFileUpload } from '@/firebase/storage/use-file-upload';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { PageHeader } from '@/components/ui/page-header';
import { LoadingOverlay } from '@/components/app/loading-overlay';
import { BarcodeScanner, decodeBarcodeFromImage } from '@/components/app/barcode-scanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Timestamp } from 'firebase/firestore';
import { Pill, Utensils, Clock, ScanBarcode, Loader2, ChevronDown, ChevronRight, ImageIcon } from 'lucide-react';
import { Unit } from '@/types';
import { BrandLoader } from '@/components/app/brand-loader';
import { searchGroceries } from '@/lib/grocery-list';
import { MedicineEntry, searchMedicines } from '@/lib/medicine-search';
import { BUILT_IN_SCANNER_BUILD, getNativeBuild, isNativeApp, scanNativeBarcode } from '@/lib/native';
import { parseScannedCode } from '@/lib/scanned-code';
import { apiFetch } from '@/lib/access';

const units: Unit[] = ['g', 'kg', 'l', 'ml', 'units'];

function AddItemContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // The Medicines app opens this same form at /medicines/add: medicine first, and back to Medicines.
  const forMedicines = usePathname()?.startsWith('/medicines') ?? false;
  const homeHref = forMedicines ? '/medicines' : '/inventory';
  // Set when a scan matches an item already in stock, which opens it here for editing.
  const [scannedItemId, setScannedItemId] = useState<string | null>(null);
  const linkedId = searchParams?.get('id') ?? null;
  const editId = scannedItemId ?? linkedId;
  const { user } = useAuthUser();
  const { addItem, updateItem, items } = useInventory();
  const { upload, loading: isUploading } = useFileUpload();
  // Read through refs because a scan finishes long after the render that started it.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const prefilledIdRef = useRef<string | null>(null);
  const topUpRef = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<'Grocery' | 'Medicine'>(forMedicines ? 'Medicine' : 'Grocery');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState<Unit>('units');
  const [expiryDate, setExpiryDate] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState<number | '' >('');
  const [dosage, setDosage] = useState<number | ''>(1);
  const [dailyAlert, setDailyAlert] = useState(false);
  const [reminderTimes, setReminderTimes] = useState<string[]>(['09:00']);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [medicineSuggestions, setMedicineSuggestions] = useState<MedicineEntry[]>([]);
  const [barcode, setBarcode] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isOpeningScanner, setIsOpeningScanner] = useState(false);
  const [showTypedCode, setShowTypedCode] = useState(false);
  const [typedCode, setTypedCode] = useState('');
  const [scanNote, setScanNote] = useState('');
  const [scannerNotice, setScannerNotice] = useState('');
  // Barcode from a photo: ask first ("Allow photos"), then open the phone's picker.
  const [askPhotos, setAskPhotos] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [showMore, setShowMore] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  useEffect(() => {
    const numDosage = Number(dosage || 1);
    if (dailyAlert) {
      const newReminderTimes = Array.from({ length: numDosage }, (_, i) => {
        return reminderTimes[i] || `${String(9 + i * 2).padStart(2, '0')}:00`;
      });
      setReminderTimes(newReminderTimes);
    } else {
        setReminderTimes([]);
    }
    // Only when the dose count changes: reminderTimes is read to keep times already chosen, and
    // depending on it would reset them on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyAlert, dosage]);

  useEffect(() => {
    if (category !== 'Medicine' || !showSuggestions) {
      setMedicineSuggestions([]);
      return;
    }
    let stale = false;
    searchMedicines(name).then((results) => {
      if (!stale) setMedicineSuggestions(results);
    });
    return () => {
      stale = true;
    };
  }, [category, name, showSuggestions]);

  // Prefill the form when editing an existing item (?id=...).
  useEffect(() => {
    if (!editId || prefilledIdRef.current === editId) return;
    const it = items.find((i) => i.id === editId);
    if (!it) return;
    prefilledIdRef.current = editId;
    setCategory(it.category === 'Medicine' ? 'Medicine' : 'Grocery');
    setName(it.name || '');
    setBarcode(it.barcode || '');
    setQuantity((it.quantity ?? 1) + (topUpRef.current ? 1 : 0));
    topUpRef.current = false;
    if (it.expiryDate || it.lowStockThreshold != null || it.imageUrl) setShowMore(true);
    if (it.unit) setUnit(it.unit);
    if (it.lowStockThreshold != null) setLowStockThreshold(it.lowStockThreshold);
    if (it.dosage != null) setDosage(it.dosage);
    if (it.dailyAlert != null) setDailyAlert(it.dailyAlert);
    if (it.reminderTimes?.length) setReminderTimes(it.reminderTimes);
    if (it.expiryDate) {
      const raw = it.expiryDate as { toDate?: () => Date };
      const d = raw?.toDate ? raw.toDate() : new Date(it.expiryDate as unknown as string);
      if (!isNaN(d.getTime())) setExpiryDate(d.toISOString().slice(0, 10));
    }
  }, [editId, items]);

  const handleReminderTimeChange = (index: number, value: string) => {
    const newReminderTimes = [...reminderTimes];
    newReminderTimes[index] = value;
    setReminderTimes(newReminderTimes);
  };

  const startScan = async () => {
    if (!isNativeApp()) {
      setIsScanning(true);
      return;
    }
    setIsOpeningScanner(true);
    const build = await getNativeBuild().catch(() => null);
    if ((build ?? 0) < BUILT_IN_SCANNER_BUILD) {
      setIsOpeningScanner(false);
      setScannerNotice('Update the app for a much better scanner. This older one may not read barcodes.');
      setIsScanning(true);
      return;
    }
    const result = await scanNativeBarcode();
    setIsOpeningScanner(false);
    if (result?.code) handleScanned(result.code);
    else if (result?.typed) setShowTypedCode(true);
    else if (result?.error) {
      setShowTypedCode(true);
      setScanNote(`Scanner problem: ${result.error}. Type the number under the barcode instead.`);
    }
  };

  const readBarcodePhoto = async (file: File | undefined) => {
    if (!file) return;
    setReadingPhoto(true);
    setScanNote('');
    const code = await decodeBarcodeFromImage(file);
    setReadingPhoto(false);
    if (code) handleScanned(code);
    else {
      setShowTypedCode(true);
      setScanNote('No barcode found in that photo. Try a sharper, straight photo of the lines, or type the number under it.');
    }
  };

  const handleScanned = (raw: string) => {
    const scanned = parseScannedCode(raw);
    if (!scanned) {
      setIsScanning(false);
      setScanNote('This code has no product number. Scan the barcode with lines, or type the name.');
      return;
    }
    handleBarcode(scanned.code, scanned.expiry);
  };

  const handleBarcode = async (code: string, scannedExpiry?: string) => {
    setIsScanning(false);
    setShowTypedCode(false);
    setTypedCode('');
    // Already stocked: open that item with one more added, so it is topped up, not duplicated.
    const existing = itemsRef.current.find((item) => item.barcode === code);
    if (existing) {
      setScanNote('Already in your stock, so 1 was added. Change the quantity if needed.');
      topUpRef.current = true;
      setScannedItemId(existing.id);
      return;
    }

    setBarcode(code);
    setScanNote('');
    if (scannedExpiry) {
      setExpiryDate(scannedExpiry);
      setShowMore(true);
    }
    let found = false;
    setIsLookingUp(true);
    try {
      const shared = await getSharedBarcode(code);
      if (shared) {
        found = true;
        setName(shared.name);
        setCategory(shared.category);
        setScanNote('Found in your family list. Check the name, then add it.');
        return;
      }
      const res = await apiFetch(`/api/product-lookup?code=${code}`);
      const product = await res.json();
      if (product.found) {
        found = true;
        setName(product.name);
        setScanNote('Product found. Check the name, then add it.');
      } else if (product.unavailable) {
        setScanNote('Could not look this up right now. Type the name and the family list will remember it.');
      } else {
        setScanNote('Not in the product database. Type the name once and the family list will remember it.');
      }
    } catch {
      setScanNote('Could not look this up right now. Type the name and the family list will remember it.');
    } finally {
      setIsLookingUp(false);
      if (!found) nameRef.current?.focus();
    }
  };

  const resetForm = () => {
    setScannedItemId(null);
    prefilledIdRef.current = null;
    setName('');
    setBarcode('');
    setQuantity(1);
    setUnit('units');
    setExpiryDate('');
    setLowStockThreshold('');
    setDosage(1);
    setDailyAlert(false);
    setReceipt(null);
    setFileInputKey((key) => key + 1);
    setShowMore(false);
  };

  const saveItem = async (scanNext: boolean) => {
    if (!user || isSaving) return;
    setIsSaving(true);
    setError('');

    try {
      let imageUrl: string | undefined;
      if (receipt) {
        imageUrl = await upload(receipt, `receipts/${user.uid}/${Date.now()}_${receipt.name}`);
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- optional fields are added below
      const newItem: any = {
        name,
        quantity,
        category,
        expiryDate: expiryDate ? Timestamp.fromDate(new Date(expiryDate)) : null,
        lowStockThreshold: Number(lowStockThreshold) || null,
      };
      if (imageUrl) newItem.imageUrl = imageUrl;

      if (barcode) newItem.barcode = barcode;
      if (category === 'Grocery') {
        newItem.unit = unit;
      } else if (category === 'Medicine') {
        newItem.dosage = Number(dosage) || null;
        newItem.dailyAlert = dailyAlert;
        if(dailyAlert) {
          newItem.reminderTimes = reminderTimes;
        }
      }

      if (editId) {
        await updateItem(editId, newItem);
      } else {
        await addItem(newItem);
      }
      if (barcode) saveSharedBarcode(barcode, { name, category }, user.uid);
      if (scanNext) {
        resetForm();
        setScanNote(`${name} saved. Scan the next pack.`);
        setIsSaving(false);
        startScan();
        return;
      }
      // Land on the Inventory section (not the default Gold rates tab), or back in Medicines.
      backTo(router, homeHref);
    } catch (error) {
      logger.error("Error saving item:", error);
      setError('Item was not saved. Please check the details and try again.');
      setIsSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveItem(false);
  };

  const saveAndScanNext = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.currentTarget.form?.reportValidity()) saveItem(true);
  };

  const grocerySuggestions = category === 'Grocery' ? searchGroceries(name) : [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageHeader
        title={forMedicines ? (editId ? 'Edit medicine' : 'Add medicine') : editId ? 'Edit Inventory' : 'Add Inventory'}
        subtitle={forMedicines ? 'Medicines' : 'Home Stock'}
        backHref={homeHref}
      />
      <LoadingOverlay show={isSaving || isUploading} message="Saving inventory..." />
      {isScanning && <BarcodeScanner onDetected={handleScanned} onClose={() => setIsScanning(false)} notice={scannerNotice} />}

      <main className="px-4 py-5 pb-24">
        {error && <p className="mb-4 rounded-2xl bg-card px-4 py-3 text-base font-semibold text-destructive">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Category Selection */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-muted-foreground">What are you adding?</Label>
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="outline" aria-pressed={category === 'Grocery'} className={`h-12 gap-2 rounded-full border-transparent text-base font-semibold ${category === 'Grocery' ? 'bg-tint text-tint-foreground hover:bg-tint' : 'bg-card text-foreground'}`} onClick={() => setCategory('Grocery')}>
                <Utensils/>
                Grocery
              </Button>
              <Button type="button" variant="outline" aria-pressed={category === 'Medicine'} className={`h-12 gap-2 rounded-full border-transparent text-base font-semibold ${category === 'Medicine' ? 'bg-tint text-tint-foreground hover:bg-tint' : 'bg-card text-foreground'}`} onClick={() => setCategory('Medicine')}>
                <Pill/>
                Medicine
              </Button>
            </div>
          </div>

          <>
             {!editId && (
                <div className="space-y-2">
                  <button type="button" disabled={isLookingUp || isOpeningScanner} onClick={startScan} className="flex min-h-20 w-full items-center gap-4 rounded-3xl bg-tint p-4 text-left text-tint-foreground disabled:opacity-70">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      {isLookingUp || isOpeningScanner ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <ScanBarcode className="h-6 w-6" aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xl font-semibold">{isLookingUp ? 'Looking up product…' : isOpeningScanner ? 'Opening scanner…' : 'Scan barcode'}</span>
                      <span className="block text-sm">பார்கோடு ஸ்கேன்</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
                  </button>
                  {askPhotos ? (
                    <div className="rounded-3xl bg-card p-4">
                      <p className="text-base font-semibold">Allow access to your photos?</p>
                      <p className="text-sm text-muted-foreground">Veedu opens your gallery or files so you can pick a photo of the barcode. Nothing else is read. · படத்தைத் தேர்வு செய்ய அனுமதி</p>
                      <div className="mt-3 flex gap-2">
                        <Button type="button" variant="outline" onClick={() => setAskPhotos(false)} className="h-12 flex-1 rounded-full border-border text-base font-semibold">Not now</Button>
                        <Button
                          type="button"
                          onClick={() => {
                            setAskPhotos(false);
                            photoInputRef.current?.click();
                          }}
                          className="h-12 flex-1 rounded-full text-base font-semibold"
                        >
                          Allow
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={readingPhoto || isLookingUp}
                      onClick={() => setAskPhotos(true)}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-card text-base font-semibold disabled:opacity-60"
                    >
                      {readingPhoto ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ImageIcon className="h-5 w-5" aria-hidden />}
                      {readingPhoto ? 'Reading the photo…' : 'Barcode from a photo'}
                      <span className="text-xs font-medium text-muted-foreground">படத்திலிருந்து</span>
                    </button>
                  )}
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      readBarcodePhoto(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  {showTypedCode ? (
                    <div className="flex gap-2">
                      <Input
                        className="h-14 rounded-2xl border-transparent bg-card px-4 text-lg"
                        value={typedCode}
                        onChange={(e) => setTypedCode(e.target.value.replace(/\D/g, ''))}
                        inputMode="numeric"
                        placeholder="Number under the barcode"
                        aria-label="Barcode number"
                      />
                      <Button type="button" disabled={!/^\d{8,14}$/.test(typedCode) || isLookingUp} onClick={() => handleBarcode(typedCode)} className="h-14 shrink-0 rounded-full px-6 text-base font-semibold">Look up</Button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setShowTypedCode(true)} className="min-h-11 w-full text-sm font-semibold text-primary">Type barcode number</button>
                  )}
                </div>
              )}
              {scanNote && <p role="status" className="rounded-2xl bg-tint px-4 py-3 text-sm text-tint-foreground">{scanNote}</p>}

             {/* Common Fields */}
              <div className="space-y-2 relative">
                <Label htmlFor="name">{category} Name</Label>
                <Input
                  id="name"
                  ref={nameRef}
                  value={name}
                  onChange={(e) => { setName(e.target.value); setShowSuggestions(true); }}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                  className="h-14 rounded-2xl border-transparent bg-card px-4 text-lg"
                  placeholder={category === 'Grocery' ? 'e.g., Maida, Rava, Rice' : 'e.g., Paracetamol'}
                  autoComplete="off"
                  required
                />
                {category === 'Grocery' && showSuggestions && grocerySuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-2xl bg-card">
                    {grocerySuggestions.map((g) => (
                      <button
                        type="button"
                        key={g.name}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setName(g.name); setShowSuggestions(false); }}
                        className="flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left last:border-b-0 hover:bg-secondary"
                      >
                        <span className="text-xl">{g.emoji}</span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">{g.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{g.ta}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {showSuggestions && medicineSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-2xl bg-card">
                    {medicineSuggestions.map((m) => (
                      <button
                        type="button"
                        key={m.name}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setName(m.name); setShowSuggestions(false); }}
                        className="flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left last:border-b-0 hover:bg-secondary"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background text-muted-foreground"><Pill className="h-5 w-5" aria-hidden /></span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">{m.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{m.composition}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Grocery-Specific Fields */}
              {category === 'Grocery' && (
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="quantity">Quantity</Label>
                        <Input id="quantity" type="number" inputMode="numeric" className="h-14 rounded-2xl border-transparent bg-card text-center text-lg font-semibold" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} min="1" required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="unit">Unit</Label>
                         <Select onValueChange={(value) => setUnit(value as Unit)} value={unit}>
                            <SelectTrigger id="unit" className="h-14 rounded-2xl border-transparent bg-card px-4 text-lg">
                                <SelectValue/>
                            </SelectTrigger>
                            <SelectContent>
                                {units.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
              )}

              {/* Medicine-Specific Fields */}
              {category === 'Medicine' && (
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="quantity">Quantity (pills)</Label>
                        <Input id="quantity" type="number" inputMode="numeric" className="h-14 rounded-2xl border-transparent bg-card text-center text-lg font-semibold" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} min="1" required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="dosage">Dosage (per day)</Label>
                        <Input id="dosage" type="number" className="h-14 rounded-2xl border-transparent bg-card text-center text-lg font-semibold" value={dosage} onChange={(e) => setDosage(Number(e.target.value))} min="1" />
                    </div>
                </div>
              )}

              {category === 'Medicine' && (
                <div className="space-y-4">
                  <div className="flex min-h-14 items-center justify-between rounded-2xl bg-card px-4 py-3">
                      <div className="space-y-0.5">
                        <Label htmlFor="dailyAlert" className="font-medium">Enable consumption reminders</Label>
                        <p className="text-xs text-muted-foreground">Set reminders for each dose.</p>
                      </div>
                      <Switch id="dailyAlert" checked={dailyAlert} onCheckedChange={setDailyAlert} />
                  </div>
                  {dailyAlert && (
                     <div className="space-y-4 rounded-2xl bg-card p-4">
                        <Label>Reminder Times</Label>
                        {reminderTimes.map((time, index) => (
                            <div key={index} className="flex items-center gap-2">
                               <Clock className="w-4 h-4 text-muted-foreground"/>
                               <Input id={`reminderTime-${index}`} type="time" className="h-14 rounded-2xl border-transparent bg-background px-4 text-lg" value={time} onChange={(e) => handleReminderTimeChange(index, e.target.value)} required />
                            </div>
                        ))}
                      </div>
                  )}
                </div>
              )}

              {/* Optional details stay folded away so a pack is quick to add. */}
              <button type="button" aria-expanded={showMore} onClick={() => setShowMore((open) => !open)} className="flex min-h-11 w-full items-center justify-between text-base font-semibold text-primary">
                More details
                <ChevronDown className={`h-5 w-5 transition-transform ${showMore ? 'rotate-180' : ''}`} />
              </button>
              {showMore && (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="expiryDate">Expiry Date (Optional)</Label>
                    <Input id="expiryDate" type="date" className="h-14 rounded-2xl border-transparent bg-card px-4 text-lg" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
                    {barcode && !expiryDate && <p className="text-xs text-muted-foreground">Barcodes don&apos;t include the expiry date. Copy it from the pack.</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="lowStockThreshold">Low Stock Alert Threshold (Optional)</Label>
                    <Input id="lowStockThreshold" type="number" className="h-14 rounded-2xl border-transparent bg-card px-4 text-lg" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value === '' ? '' : Number(e.target.value))} placeholder="e.g., 5" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="receipt">Image (Optional)</Label>
                    <Input key={fileInputKey} id="receipt" type="file" accept="image/*" onChange={(e) => setReceipt(e.target.files ? e.target.files[0] : null)} className="h-14 flex-1 rounded-2xl border-transparent bg-card px-4 py-3.5" />
                  </div>
                </div>
              )}

              <Button type="submit" className="h-14 w-full rounded-full bg-primary text-lg font-semibold text-primary-foreground hover:bg-primary" disabled={isUploading || isSaving}>
                {isSaving || isUploading ? 'Saving...' : editId ? 'Update item' : `Add ${category}`}
              </Button>
              {!linkedId && (
                <Button type="button" variant="outline" onClick={saveAndScanNext} className="h-12 w-full gap-2 rounded-full border border-border text-base font-semibold text-foreground" disabled={isUploading || isSaving}>
                  <ScanBarcode className="h-5 w-5" /> Save & scan next
                </Button>
              )}
          </>
        </form>
      </main>
    </div>
  );
}

export default function AddItemPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <AddItemContent />
    </Suspense>
  );
}
