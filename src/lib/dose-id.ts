/** Id of one dose record: users/{uid}/medicineDoses/{date}_{itemId}_{HHMM}. Pure, so the reminder rules can be unit-tested. */
export const doseId = (date: string, itemId: string, slot: string) => `${date}_${itemId}_${slot.replace(':', '')}`;

/**
 * Taken / not-taken marks made on this phone today, kept in localStorage the moment they are tapped
 * (spec 12 "Taken stops the alarm"). A tap counts over the server's list only until a server read
 * that started after it comes back (that read includes the tap, or a later change made on another
 * phone, which then wins). So a Taken stops today's ring even offline or on a slow connection, and
 * an Undo on another phone is not overruled for the rest of the day.
 */
const LOCAL_KEY = 'doses-marked-v1';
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
 * Keeps the server's list of a day's taken doses (read started at `readAt`), for when a later read is
 * too slow, and drops the taps made before that read began: the server's answer now decides them.
 */
export function keepServerDoses(date: string, ids: string[], readAt: number) {
  try {
    const m = readMarks();
    const left = Object.fromEntries(Object.entries(m?.date === date ? m.ids : {}).filter(([, k]) => k.at >= readAt));
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ date, ids: left, server: ids }));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Today's taken dose ids: the server's list (or, when the read did not come back in time, the last
 * one kept), corrected by what was tapped on this phone today.
 */
export function takenToday(date: string, serverIds: Iterable<string> | null): Set<string> {
  const m = readMarks();
  const out = new Set(serverIds ?? (m?.date === date ? m.server ?? [] : []));
  if (m?.date === date) {
    for (const [id, k] of Object.entries(m.ids)) {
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
