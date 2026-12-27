'use client';

import { usePathname } from 'next/navigation';
import { PageHeader } from '@/components/ui/page-header';
import { moduleIdForPath } from '@/modules/module-paths';
import { getModule } from '@/modules/registry';

/**
 * Header for an app's main screens (its home and every bottom-nav tab): Apps at the top-left goes
 * back to the launcher, Settings is always the last button at the top-right. It is the same bar on
 * every tab, so switching tabs never changes its size. The app's icon sits in a tinted circle next
 * to the title (not in the Ledger, which keeps its green bar).
 */
export function ModuleHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  const id = moduleIdForPath(usePathname());
  const icon = id && id !== 'ledger' ? getModule(id)?.icon : undefined;
  return <PageHeader nav="apps" settings title={title} subtitle={subtitle} actions={right} icon={icon} />;
}
