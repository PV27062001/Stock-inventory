'use client';

import { useEffect, useState, useCallback } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { pill } from '@/components/apps/shared';
import { DataLoader } from '@/components/app/brand-loader';
import { usePowerCuts } from '@/components/app/use-power-cuts';
import { AREA_KEY, DEFAULT_AREA, areaWords, matchesArea, type PowerCut } from '@/lib/power-cuts';
import { dayKey, dayLabel, timeLabel } from '@/lib/dates';
import { apiFetch } from '@/lib/access';

type NewsItem = { title: string; link: string; pubDate: string; source: string };

const PORTAL = 'https://www.tnebltd.gov.in/outages/viewshutdown.xhtml';

// Module-level cache so shutdown news persists across navigation (no reload flash).
let newsCache: { items: NewsItem[]; ts: number } | null = null;
const CACHE_MS = 15 * 60 * 1000;

const when = (c: PowerCut) => `${timeLabel(c.from)} – ${timeLabel(c.to)}`;
const dayName = (date: string) => {
  const today = dayKey();
  const t = new Date();
  t.setDate(t.getDate() + 1);
  return date === today ? 'Today · இன்று' : date === dayKey(t) ? 'Tomorrow · நாளை' : dayLabel(date);
};

/** The area this phone watches, e.g. "Thondamuthur, Lawley Road". Kept on the phone. */
function useArea() {
  const [area, setArea] = useState(DEFAULT_AREA);
  useEffect(() => {
    try {
      setArea(localStorage.getItem(AREA_KEY) || DEFAULT_AREA);
    } catch {
      /* storage unavailable: default area */
    }
  }, []);
  const save = (value: string) => {
    const v = value.trim() || DEFAULT_AREA;
    setArea(v);
    try {
      localStorage.setItem(AREA_KEY, v);
    } catch {
      /* storage unavailable: this visit only */
    }
  };
  return [area, save] as const;
}

function OfficialCuts() {
  const { cuts, updatedAt, loading, error, refresh } = usePowerCuts();
  const [area, saveArea] = useArea();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const words = areaWords(area);
  const mine = cuts.filter((c) => matchesArea(c, words));
  const next = mine[0];
  const dates = [...new Set(cuts.map((c) => c.date))];
  const known = cuts.length > 0 || (!loading && !error);

  return (
    <div className="space-y-5">
      <div className="flex min-h-16 items-center gap-3 rounded-3xl bg-card px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background text-muted-foreground">
          <MapPin className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted-foreground">Your area · என் பகுதி</p>
          <p className="truncate text-lg font-semibold text-foreground">{area}</p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setDraft(area);
              setEditing(true);
            }}
            className={`${pill('tonal')} shrink-0`}
          >
            Change
          </button>
        )}
      </div>
      {editing && (
        <div className="space-y-2 px-1">
          <label className="block text-sm text-muted-foreground" htmlFor="power-area">
            Area or street names, separated by commas
          </label>
          <input
            id="power-area"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={120}
            className="h-14 w-full rounded-2xl bg-card px-4 text-lg text-foreground"
          />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditing(false)} className={pill('outline')}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                saveArea(draft);
                setEditing(false);
              }}
              className={pill('filled')}
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* The answer first: is there a planned cut in my area? */}
      {known && (
        <div className={`rounded-3xl p-5 ${next ? 'bg-tint text-tint-foreground' : 'bg-card text-foreground'}`}>
          {next ? (
            <>
              <p className="text-sm font-medium opacity-80">Next power cut in your area</p>
              <p className="mt-2 text-[2rem] font-semibold leading-tight tracking-tight">{dayName(next.date)}</p>
              <p className="text-xl font-semibold">{when(next)}</p>
              <p className="mt-2 text-base opacity-80">{next.substation}</p>
              {mine.length > 1 && <p className="text-sm opacity-80">{mine.length - 1} more planned later</p>}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-ok">All clear</p>
              <p className="mt-2 text-xl font-semibold text-foreground">No planned power cut in your area</p>
              <p className="mt-1 text-base text-muted-foreground">உங்கள் பகுதியில் மின்தடை இல்லை</p>
            </>
          )}
        </div>
      )}

      <div>
        <p className="px-1 pb-2 text-base font-semibold text-foreground">Planned in Coimbatore · திட்டமிட்டது</p>
        {loading && cuts.length === 0 ? (
          <DataLoader label="Checking the official TNPDCL list…" />
        ) : error && cuts.length === 0 ? (
          <div className="rounded-3xl bg-card p-5 text-center">
            <p className="font-medium text-foreground">The official list could not be loaded.</p>
            <p className="mt-1 text-sm text-muted-foreground">The TNPDCL site may be busy.</p>
            <button type="button" onClick={refresh} className={`mt-2 ${pill('tonal')}`}>
              Try again
            </button>
          </div>
        ) : cuts.length === 0 ? (
          <div className="rounded-3xl bg-card p-5 text-center">
            <p className="text-foreground">No planned power cuts listed.</p>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card">
            {dates.map((date) => (
              <div key={date} className="divide-y divide-border">
                <p className="bg-background/60 px-4 py-2 text-sm font-semibold text-muted-foreground">{dayName(date)}</p>
                {cuts
                  .filter((c) => c.date === date)
                  .map((c, i) => {
                    const yours = matchesArea(c, words);
                    return (
                      <div key={i} className="min-h-16 px-4 py-3">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-base font-semibold text-foreground">{when(c)}</p>
                          {yours && <span className="shrink-0 rounded-lg bg-background px-2.5 py-1 text-sm font-semibold text-warn">Your area</span>}
                        </div>
                        <p className="mt-0.5 text-base text-foreground">{c.substation}</p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{c.location}</p>
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between gap-3 px-1 pt-1">
          <p className="text-sm text-muted-foreground">
            {loading && cuts.length > 0
              ? 'Updating…'
              : updatedAt
                ? `Official TNPDCL list · ${new Date(updatedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
                : 'Official TNPDCL list'}
          </p>
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="min-h-12 shrink-0 px-2 text-sm font-semibold text-primary disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </div>
    </div>
  );
}

export function ShutdownInfo() {
  const [items, setItems] = useState<NewsItem[]>(newsCache?.items ?? []);
  const [loading, setLoading] = useState(!newsCache);
  const [error, setError] = useState(false);

  const load = useCallback(async (force = false) => {
    if (!force && newsCache && Date.now() - newsCache.ts < CACHE_MS) {
      setItems(newsCache.items);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const res = await apiFetch('/api/shutdown-news');
      if (!res.ok) throw new Error();
      const data = await res.json();
      newsCache = { items: data.items || [], ts: Date.now() };
      setItems(newsCache.items);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fmt = (d: string) => {
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  return (
    <div className="space-y-6">
      <OfficialCuts />

      <div>
        <p className="px-1 pb-2 text-base font-semibold text-foreground">Latest news</p>
        {loading ? (
          <DataLoader label="Checking latest updates…" />
        ) : error ? (
          <div className="rounded-3xl bg-card p-5 text-center">
            <p className="font-medium text-foreground">Could not load updates.</p>
            <button onClick={() => load(true)} className={`mt-2 ${pill('tonal')}`}>Try again</button>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card">
            {items.length === 0 && <p className="px-4 py-3 text-foreground">No recent shutdown news found.</p>}
            {items.map((it, idx) => (
              <a key={idx} href={it.link} target="_blank" rel="noopener noreferrer" className="block min-h-16 px-4 py-3">
                <p className="leading-snug text-foreground">{it.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{[it.source, fmt(it.pubDate)].filter(Boolean).join(' · ')}</p>
              </a>
            ))}
          </div>
        )}
        <a href={PORTAL} target="_blank" rel="noopener noreferrer" className={`${pill('outline')} mt-4 w-full`}>
          <ExternalLink className="h-5 w-5" aria-hidden />
          <span>Official TNPDCL page</span>
        </a>
      </div>
      <p className="px-1 text-xs text-muted-foreground">
        Planned cuts come from the official TNPDCL list and are checked every 6 hours. TNPDCL can
        change or cancel work at short notice. News is from public sources.
      </p>
    </div>
  );
}
