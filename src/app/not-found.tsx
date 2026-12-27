import { PageHeader } from '@/components/ui/page-header';

/** Unknown or switched-off screens (e.g. Rentals while its flag is off): always a way back. */
export default function NotFound() {
  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Not available" />
      <div className="px-6 py-12 text-center">
        <p className="text-lg font-semibold text-foreground">This screen is not available.</p>
        <p className="mt-1 text-base text-muted-foreground">இந்தத் திரை இல்லை. Tap Back to go on.</p>
      </div>
    </div>
  );
}
