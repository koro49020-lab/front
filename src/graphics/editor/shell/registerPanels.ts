// The one place the shell pulls in every area's panel registrations (owner JARVIS).
//
// Each area registers its own panels from a file it owns, as a side effect of import:
//   FRIDAY  editor/inspector/register.ts
//   ULTRON  editor/data/register.ts
//   MARK    editor/motion/register.ts
// Only the new shell (ss.designer.newShell) reads the registry; the old shell ignores it.

import '../inspector/register.ts';
import '../data/register.ts';
import '../motion/register.ts';

export {};
