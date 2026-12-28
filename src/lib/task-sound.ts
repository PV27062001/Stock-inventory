/**
 * A soft confirmation sound when a task is finished (a dose Taken, a bill Paid, milk Saved). Played
 * from one place — `DoneScreen` — so every success chimes the same, with no audio files (synthesised
 * with the Web Audio API). Off when the person turns Sound off in Settings (`veedu-sound`). The phone
 * needs one tap before audio can start (a browser rule), which the tap that finishes the task provides.
 */
const KEY = 'veedu-sound';

let ctx: AudioContext | null = null;

export function isSoundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* storage unavailable */
  }
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    } catch {
      return null;
    }
  }
  return ctx;
}

function note(freq: number, len: number, when: number, vol: number): void {
  const c = audio();
  if (!c) return;
  try {
    if (c.state === 'suspended') void c.resume();
  } catch {
    /* ignore */
  }
  const o = c.createOscillator();
  const g = c.createGain();
  const t = c.currentTime + when;
  o.type = 'sine';
  o.frequency.value = freq;
  o.connect(g);
  g.connect(c.destination);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.start(t);
  o.stop(t + len + 0.03);
}

/** A gentle rising three-note chime for a finished task. No-op when Sound is off. */
export function playTaskDone(): void {
  if (!isSoundOn()) return;
  note(587.33, 0.12, 0, 0.09); // D5
  note(880, 0.17, 0.1, 0.09); // A5
  note(1174.66, 0.2, 0.2, 0.07); // D6
}
