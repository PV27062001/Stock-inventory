'use client';

import { useCallback, useEffect, useState } from 'react';
import { COIMBATORE_CIRCLES, readCode, type PowerCut } from '@/lib/power-cuts';
import { dayKey } from '@/lib/dates';
import { logger } from '@/lib/logger';
import { apiFetch } from '@/lib/access';

const CACHE_KEY = 'power-cuts-v1';
const CACHE_MS = 6 * 60 * 60 * 1000;
const ATTEMPTS = 4;

type Cache = { ts: number; cuts: PowerCut[] };
let memory: Cache | null = null;
// One lookup at a time for the whole page: the panel and the reminder sync share it.
let inflight: Promise<Cache> | null = null;

function readCache(): Cache | null {
  if (memory) return memory;
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c && typeof c.ts === 'number' && Array.isArray(c.cuts)) memory = c;
  } catch {
    /* storage unavailable: load fresh */
  }
  return memory;
}

function writeCache(c: Cache) {
  memory = c;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch {
    /* storage unavailable: kept in memory only */
  }
}

/** Reads the 6 digits from the code image (a data: URL, so the canvas can read its pixels). */
async function codeFromImage(src: string): Promise<string | null> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return readCode(data, width, height);
}

async function lookupCircle(circle: string): Promise<PowerCut[]> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const start = await apiFetch('/api/power-cuts', { cache: 'no-store' });
    if (!start.ok) throw new Error('TNPDCL unavailable');
    const { token, image } = await start.json();
    const code = await codeFromImage(image);
    if (!code) continue;
    const res = await apiFetch('/api/power-cuts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, code, circle }),
    });
    if (!res.ok) throw new Error('TNPDCL unavailable');
    const data = await res.json();
    if (data.ok) return data.cuts as PowerCut[];
  }
  throw new Error('Code not read');
}

/**
 * Planned cuts in the Coimbatore circles from today on, cached for 6 hours on this phone.
 * Circles are looked up one after another to keep the load on the TNPDCL site low.
 * `enabled: false` makes no lookup (the reminder sync, when power reminders are off).
 */
export function usePowerCuts(enabled = true) {
  const [cache, setCache] = useState<Cache | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async (force = false) => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const cached = readCache();
    if (cached) setCache(cached);
    if (!force && cached && Date.now() - cached.ts < CACHE_MS) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      inflight ??= fetchAll().finally(() => {
        inflight = null;
      });
      setCache(await inflight);
    } catch (err) {
      logger.error('Loading power cuts failed', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    load();
  }, [load]);

  const today = dayKey();
  return {
    cuts: (cache?.cuts ?? []).filter((c) => c.date >= today),
    updatedAt: cache?.ts ?? null,
    loading,
    error,
    refresh: () => load(true),
  };
}

async function fetchAll(): Promise<Cache> {
  const all: PowerCut[] = [];
  for (const c of COIMBATORE_CIRCLES) all.push(...(await lookupCircle(c.code)));
  const seen = new Set<string>();
  const cuts = all
    .filter((c) => {
      const key = `${c.date}|${c.substation}|${c.location}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from));
  const next = { ts: Date.now(), cuts };
  writeCache(next);
  return next;
}
