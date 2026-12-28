/** Id of one dose record: users/{uid}/medicineDoses/{date}_{itemId}_{HHMM}. Pure, so the reminder rules can be unit-tested. */
export const doseId = (date: string, itemId: string, slot: string) => `${date}_${itemId}_${slot.replace(':', '')}`;

/**
 * Taken / not-taken marks made on this phone today, kept in localStorage the moment they are tapped
 * (spec 12 "Taken stops the alarm"). A tap counts over the server's list until a server read actually
 * AGREES with it (the write has reached the server, so the mark is now redundant), or until the mark
 * is older than EXPIRE_MS (by then the write has surely propagated, so a server that still disagrees
 * was changed on another phone, which then wins). Reconciling by agreement — not by "a read started
 * after the tap" — is what makes a Taken stick: a read can finish before this phone's own write
 * reaches the server (slow signal, or taking the medicine before its time), and must not drop the tap.
 */
const LOCAL_KEY = 'doses-marked-v1';
// A tap only counts for this long before the server's answer takes over (covers write propagation).
const EXPIRE_MS = 10 * 60 * 1000;
// ids: taps on this phone (taken, time of the tap); server: the last list of today's taken doses read.
type Mark = { taken: boolean; at: number };
type Marks = { date: string; ids: Record<string, Mark>; server?: string[] };

const readMarks = (): Marks | null => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
  } catch {
    return null;
  }
};

export function rememberDose(date: string, id: string, taken: boolean) {
  try {
    const m = readMarks();
    const same = m?.date === date;
    const mark: Mark = { taken, at: Date.now() };
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ date, ids: { ...(same ? m.ids : {}), [id]: mark }, server: same ? m.server : undefined }));
  } catch {
    /* storage unavailable: the server read still decides */
  }
}

/**
 * Stores the server's list of a day's taken doses (the alarm sync falls back to it on a weak signal),
 * and clears each local tap the server now AGREES with (redundant), or that has expired. A tap the
 * server still disagrees with — because this phone's own write hasn't landed yet — is kept.
 */
export function keepServerDoses(date: string, ids: string[], now: number = Date.now()) {
  try {
    const m = readMarks();
    const has = new Set(ids);
    const left = Object.fromEntries(
      Object.entries(m?.date === date ? m.ids : {}).filter(
        ([id, k]) => has.has(id) !== k.taken && now - k.at <= EXPIRE_MS, // keep only: server disagrees AND not expired
      ),
    );
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ date, ids: left, server: ids }));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Today's taken dose ids: the server's list (or, when the read did not come back in time, the last
 * one kept), corrected by what was tapped on this phone today.
 */
export function takenToday(date: string, serverIds: Iterable<string> | null, now: number = Date.now()): Set<string> {
  const m = readMarks();
  const out = new Set(serverIds ?? (m?.date === date ? m.server ?? [] : []));
  if (m?.date === date) {
    for (const [id, k] of Object.entries(m.ids)) {
      if (now - k.at > EXPIRE_MS) continue; // expired: the server's answer decides this one
      if (k.taken) out.add(id);
      else out.delete(id);
    }
  }
  return out;
}

/** A list of the day's taken doses has been read and kept on this phone. */
export const hasKeptDoses = (date: string) => {
  const m = readMarks();
  return m?.date === date && Array.isArray(m.server);
};

/** The day's ticks as kept on this phone (dose id → '' as the taken time is not kept), for the first paint. */
export const keptTaken = (date: string) => new Map([...takenToday(date, null)].map((id) => [id, '']));
