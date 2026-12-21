'use client';

import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, MapPin, ExternalLink, Zap, CheckCircle2, AlertTriangle, Pencil } from 'lucide-react';
import { DataLoader } from '@/components/app/brand-loader';
import { usePowerCuts } from '@/components/app/use-power-cuts';
import { AREA_KEY, DEFAULT_AREA, areaWords, matchesArea, type PowerCut } from '@/lib/power-cuts';
import { dayKey, dayLabel, timeLabel } from '@/lib/dates';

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
  const today = dayKey();
  const dates = [...new Set(cuts.map((c) => c.date))];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-warn/15">
            <Zap className="h-6 w-6 text-warn" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold text-foreground">Power cut · மின்தடை</p>
            <p className="flex items-center gap-1 truncate text-base text-muted-foreground">
              <MapPin className="h-4 w-4 shrink-0" /> {area}
            </p>
          </div>
          {!editing && (
            <button
              type="button"
              onClick={() => {
                setDraft(area);
                setEditing(true);
              }}
              className="flex min-h-12 items-center gap-1.5 rounded-xl bg-secondary px-3 font-semibold text-foreground"
            >
              <Pencil className="h-4 w-4" /> Area
            </button>
          )}
        </div>
        {editing && (
          <div className="mt-3 space-y-2">
            <label className="block text-sm font-medium text-muted-foreground" htmlFor="power-area">
              Area or street names, separated by commas · பகுதி
            </label>
            <input
              id="power-area"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={120}
              className="h-14 w-full rounded-xl border border-border bg-background px-3 text-lg text-foreground"
            />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setEditing(false)} className="min-h-12 rounded-xl bg-secondary font-semibold">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  saveArea(draft);
                  setEditing(false);
                }}
                className="min-h-12 rounded-xl bg-primary font-semibold text-primary-foreground"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>

      {/* The answer first: is there a planned cut in my area? */}
      {cuts.length > 0 || (!loading && !error) ? (
        next ? (
          <div className="rounded-2xl border-2 border-warn bg-warn/10 p-4">
            <p className="flex items-center gap-2 text-base font-bold text-warn">
              <AlertTriangle className="h-5 w-5" /> {next.date === today ? 'Power cut today in your area' : 'Power cut planned in your area'}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground">{dayName(next.date)}</p>
            <p className="text-xl font-semibold text-foreground">{when(next)}</p>
            <p className="mt-1 text-base text-muted-foreground">{next.substation} · {next.work}</p>
            {mine.length > 1 && <p className="mt-1 text-base text-muted-foreground">+{mine.length - 1} more later in your area</p>}
          </div>
        ) : (
          <div className="rounded-2xl border border-ok/40 bg-ok/10 p-4">
            <p className="flex items-center gap-2 text-lg font-bold text-ok">
              <CheckCircle2 className="h-5 w-5" /> No planned power cut in your area
            </p>
            <p className="mt-1 text-base text-muted-foreground">உங்கள் பகுதியில் மின்தடை இல்லை</p>
          </div>
        )
      ) : null}

      <div className="flex items-baseline justify-between px-1 pt-1">
        <p className="text-base font-semibold text-foreground">Planned in Coimbatore</p>
        <p className="text-sm text-muted-foreground">Official TNPDCL list</p>
      </div>

      {loading && cuts.length === 0 ? (
        <DataLoader label="Checking the official TNPDCL list…" />
      ) : error && cuts.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-4 text-center">
          <p className="font-medium text-destructive">The official list could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">The TNPDCL site may be busy. Try again, or open it below.</p>
          <button type="button" onClick={refresh} className="mt-3 min-h-12 font-semibold text-primary">
            Try again
          </button>
        </div>
      ) : cuts.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-4 text-center">
          <p className="font-medium text-foreground">No planned power cuts listed.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {dates.map((date) => (
            <div key={date} className="space-y-2">
              <p className="px-1 text-base font-bold text-foreground">{dayName(date)}</p>
              {cuts
                .filter((c) => c.date === date)
                .map((c, i) => {
                  const yours = matchesArea(c, words);
                  return (
                    <div key={i} className={`rounded-2xl border bg-card p-4 ${yours ? 'border-2 border-warn' : 'border-border'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-lg font-bold text-foreground">{when(c)}</p>
                        {yours && <span className="shrink-0 rounded-full bg-warn/15 px-2.5 py-1 text-sm font-bold text-warn">Your area</span>}
                      </div>
                      <p className="text-base font-semibold text-foreground">{c.substation}</p>
                      <p className="mt-1 text-base leading-snug text-muted-foreground">{c.location}</p>
                    </div>
                  );
                })}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {loading && cuts.length > 0
            ? 'Updating…'
            : updatedAt
              ? `Updated ${new Date(updatedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
              : ''}
        </p>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="flex min-h-12 items-center gap-1.5 rounded-xl bg-secondary px-3 text-sm font-medium text-foreground disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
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
      const res = await fetch('/api/shutdown-news');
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
    <div className="space-y-4">
      <OfficialCuts />

      <p className="px-1 pt-3 text-sm font-semibold text-foreground">Latest news</p>

      {loading ? (
        <DataLoader label="Checking latest updates…" />
      ) : error ? (
        <div className="py-8 text-center">
          <p className="text-destructive font-medium">Could not load updates.</p>
          <button onClick={() => load(true)} className="mt-3 min-h-12 text-primary font-semibold">Try again</button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-4 text-center">
          <p className="text-foreground font-medium">No recent shutdown news found.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((it, idx) => (
            <a
              key={idx}
              href={it.link}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/50"
            >
              <p className="font-medium leading-snug text-foreground">{it.title}</p>
              <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                {it.source && <span className="font-medium text-primary">{it.source}</span>}
                {it.pubDate && <span>· {fmt(it.pubDate)}</span>}
                <ExternalLink className="ml-auto h-3.5 w-3.5" />
              </div>
            </a>
          ))}
        </div>
      )}

      <a
        href={PORTAL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-12 items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground"
      >
        <span>Open official TNPDCL outage portal</span>
        <ExternalLink className="h-4 w-4 text-muted-foreground" />
      </a>
      <p className="px-1 text-xs text-muted-foreground">
        Planned cuts come from the official TNPDCL list and are checked every 6 hours. TNPDCL can
        change or cancel work at short notice. News is from public sources.
      </p>
    </div>
  );
}
