/**
 * The in-app trail of screens this tab has visited, so Back knows the real previous screen.
 * `window.history.length` can't tell (it counts pages after the current one and other sites), and
 * pushing a fixed parent made Back loop between two screens (Settings ↔ Reminders).
 * Kept in sessionStorage so it survives a reload, like the browser history it mirrors.
 */
const KEY = 'nav-stack-v1';
const MAX = 40;
let replacing = false;

const read = (): string[] => {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || '[]');
    return Array.isArray(s) ? s : [];
  } catch {
    return [];
  }
};

const write = (s: string[]) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s.slice(-MAX)));
  } catch {
    /* storage unavailable: Back falls back to the fixed parent */
  }
};

/** Called on every route change (NavTracker). A return to the previous screen pops it. */
export function recordPath(path: string) {
  const s = read();
  if (s[s.length - 1] === path) return;
  if (replacing) {
    replacing = false;
    s[s.length ? s.length - 1 : 0] = path;
  } else if (s[s.length - 2] === path) s.pop();
  else s.push(path);
  write(s);
}

/** The screen before this one, or null when this is the first screen of the visit. */
export const previousPath = (): string | null => read().at(-2) ?? null;

/** The next route change replaces the current screen instead of adding one (router.replace). */
export const markReplace = () => {
  replacing = true;
};

type Nav = { back: () => void; replace: (href: string) => void };

/**
 * Leave this screen for `href` without adding a screen: one step back when `href` is the previous
 * screen, else replace this one. Use it for Back and for "saved, return to the list", so neither
 * the Back button nor the phone's back key returns to a finished form.
 */
export function backTo(router: Nav, href: string) {
  const prev = previousPath();
  if (prev && prev === href.split('?')[0]) {
    router.back();
    return;
  }
  markReplace();
  router.replace(href);
}
