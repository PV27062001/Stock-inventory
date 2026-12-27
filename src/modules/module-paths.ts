/**
 * Which app (module) owns which routes. Plain data with no React or icons, so the root layout's
 * head script can use it before paint. The full app details live in `registry.ts`.
 * SPEC §5 Navigation: never hard-code a module list anywhere else.
 */
export type ModuleId = 'personal' | 'medicines' | 'milk' | 'money' | 'goldpower' | 'ledger';

export const MODULE_PREFIXES: { id: ModuleId; prefixes: string[] }[] = [
  { id: 'personal', prefixes: ['/inventory', '/add-item', '/add', '/alerts'] },
  { id: 'goldpower', prefixes: ['/gold-power'] },
  { id: 'medicines', prefixes: ['/medicines'] },
  { id: 'milk', prefixes: ['/milk'] },
  { id: 'money', prefixes: ['/money'] },
  { id: 'ledger', prefixes: ['/kirayabook', '/ledger'] },
];

/** Screens outside any app that still have their own colour: the Apps launcher (ink). */
export const HOME_PREFIXES = ['/apps'];

const matches = (path: string, prefix: string) => path === prefix || path.startsWith(prefix + '/');

export const moduleIdForPath = (path: string | null | undefined): ModuleId | null =>
  (path && MODULE_PREFIXES.find((m) => m.prefixes.some((p) => matches(path, p)))?.id) || null;

/** The `data-module` value for a route: its app, `home` for the launcher, else none (blue). */
export const dataModuleForPath = (path: string | null | undefined): ModuleId | 'home' | null =>
  moduleIdForPath(path) ?? (path && HOME_PREFIXES.some((p) => matches(path, p)) ? 'home' : null);

/** Head-script source that sets `data-module` before paint (same rule as `dataModuleForPath`). */
export const moduleScript = () =>
  `var m=${JSON.stringify([...MODULE_PREFIXES, { id: 'home', prefixes: HOME_PREFIXES }])},p=location.pathname;` +
  `for(var i=0;i<m.length;i++){for(var j=0;j<m[i].prefixes.length;j++){var x=m[i].prefixes[j];` +
  `if(p===x||p.indexOf(x+'/')===0){document.documentElement.dataset.module=m[i].id;}}}`;
