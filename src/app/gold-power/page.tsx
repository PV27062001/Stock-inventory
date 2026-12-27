'use client';

import { ModuleHeader } from '@/components/ui/module-header';
import { GoldSilverRates } from '@/components/app/gold-silver-rates';
import { ShutdownInfo } from '@/components/app/shutdown-info';

const label = 'px-1 text-base font-semibold text-foreground';

/** Gold & Power: today's Gold/Silver rates, then the power-cut panel. Read-only, no login data. */
export default function GoldPowerPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <ModuleHeader title="Gold & Power" subtitle="தங்கம் & மின்சாரம்" />
      <div className="mx-auto max-w-2xl space-y-6 p-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <section className="space-y-2">
          <h2 className={label}>Gold and silver · தங்கம் &amp; வெள்ளி</h2>
          <GoldSilverRates />
        </section>
        <section className="space-y-2">
          <h2 className={label}>Power cut · மின்தடை</h2>
          <ShutdownInfo />
        </section>
      </div>
    </main>
  );
}
