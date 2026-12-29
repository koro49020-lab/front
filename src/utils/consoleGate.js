// Outside production builds (which src/silenceConsole.js already silences
// everywhere): keeps the backend address and its requests out of the browser
// console when a dev build is opened from another machine. Only a page opened
// from this machine (localhost / 127.x / ::1) keeps console output, and
// debug=1 in the URL keeps it anywhere. Imported right after silenceConsole in
// index.js.
//
// This hides console output only: DevTools' Network tab still lists every
// request, which no page script can hide.
import { CONSOLE_DEBUG, silenceConsoleNow } from '../silenceConsole';

const LOCAL_HOST_RE = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1|[a-z0-9-]+\.localhost)$/i;

export const IS_LOCAL_HOST =
  typeof window !== 'undefined' && LOCAL_HOST_RE.test(window.location.hostname);

if (typeof window !== 'undefined' && !IS_LOCAL_HOST && !CONSOLE_DEBUG) silenceConsoleNow();
