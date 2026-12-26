/**
 * Enlaces directos: quien abre un curso sin haber entrado vuelve a él después de iniciar sesión.
 */
const KEY = 'cordis-volver';
const DIRECT = /^\/(curso\?|classroom\/)/;

export function rememberReturn(): void {
  const here = window.location.pathname + window.location.search;
  if (DIRECT.test(here)) sessionStorage.setItem(KEY, here);
  else sessionStorage.removeItem(KEY);
}

export function takeReturn(): string {
  const saved = sessionStorage.getItem(KEY) ?? '';
  sessionStorage.removeItem(KEY);
  return DIRECT.test(saved) ? saved : '/';
}
