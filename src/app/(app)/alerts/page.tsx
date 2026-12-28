'use client';

import { useAlerts, Alert } from '@/hooks/use-alerts';
import { AlertTriangle, Bell, CheckCircle2, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/page-header';
import { ListGroup, IconBadge } from '@/components/apps/shared';

export default function AlertsPage() {
  const { alerts } = useAlerts();
  const router = useRouter();

  const getIcon = (alert: Alert) => (alert.type === 'low-stock' ? AlertTriangle : Bell);

  return (
    <>
      <PageHeader title="Your alerts" subtitle="Here's what needs your attention today." />

      <main className="mx-auto max-w-2xl space-y-4 p-4">
        {alerts.length === 0 ? (
          <section className="rounded-3xl bg-card p-6 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-ok" aria-hidden />
            <p className="mt-2 text-xl font-semibold">All clear!</p>
            <p className="text-base text-muted-foreground">You have no alerts right now.</p>
          </section>
        ) : (
          <>
            <h2 className="px-1 text-sm font-medium text-muted-foreground">Needs attention · கவனிக்க</h2>
            <ListGroup>
              {alerts.map((alert) => (
                <li key={alert.id}>
                  <button
                    type="button"
                    onClick={() => router.push('/inventory')}
                    className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-secondary"
                  >
                    <IconBadge icon={getIcon(alert)} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold">{alert.message}</span>
                      {alert.type === 'medicine' && (
                        <span className="block text-sm text-muted-foreground">Scheduled for {alert.time}</span>
                      )}
                      {alert.type === 'low-stock' && (
                        <span className="block text-sm font-semibold text-warn">
                          Only {alert.item.quantity} {alert.item.unit || 'units'} remaining.
                        </span>
                      )}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ListGroup>
          </>
        )}
      </main>
    </>
  );
}
