/**
 * After a new deploy, a phone that kept the app open still runs the old build; its next screen asks
 * for that build's files, which are gone, and the screen fails ("Application error"). These errors
 * are recognised and the page reloads once to pick up the new build (spec 01 "Errors").
 */
const KEY = 'veedu-stale-reload';

export const isStaleBuildError = (e: unknown) => {
  const text = e instanceof Error ? `${e.name} ${e.message}` : String(e ?? '');
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Failed to fetch dynamically|Importing a module script failed/i.test(text);
};

/** Reloads once per minute at most (so a real outage can't loop). Returns true when it reloads. */
export function reloadForNewBuild(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false; // storage unavailable: it could not stop a loop, so the error screen stays
  }
  window.location.reload();
  return true;
}
