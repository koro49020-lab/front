// Production builds print nothing to the console, on any host (hosted site,
// the desktop app's local pages, OBS sources). Add debug=1 to the page URL
// (?debug=1 or #...debug=1) to keep console output for troubleshooting.
//
// Must be the FIRST import of index.js (ES imports run in order, so this runs
// before any other module can log). Also imported first by the web worker
// entries (they are separate bundles). Development (`npm start`) and jest
// (NODE_ENV=test) are untouched.
//
// This hides console output only: DevTools' Network tab still lists every
// request, which no page script can hide.

const DEBUG_RE = /(?:^|[?&#/])debug=1(?:$|[&#])/;

export const CONSOLE_DEBUG = (() => {
  try {
    // `self` is the page window and the worker scope alike (CRA's eslint
    // knows it; it does not know globalThis).
    // eslint-disable-next-line no-restricted-globals
    const loc = typeof self !== 'undefined' ? self.location : undefined;
    if (!loc) return false;
    return DEBUG_RE.test(String(loc.search || '')) || DEBUG_RE.test(String(loc.hash || ''));
  } catch {
    return false;
  }
})();

const METHODS = ['log', 'info', 'debug', 'warn', 'error', 'table', 'trace', 'group', 'groupCollapsed',
  'groupEnd', 'dir', 'dirxml', 'time', 'timeEnd', 'timeLog', 'count', 'countReset', 'assert'];

export function silenceConsoleNow() {
  if (typeof console === 'undefined') return;
  const noop = () => {};
  METHODS.forEach((m) => {
    try { console[m] = noop; } catch { /* read-only console: leave it */ }
  });
}

if (process.env.NODE_ENV === 'production' && !CONSOLE_DEBUG) silenceConsoleNow();
