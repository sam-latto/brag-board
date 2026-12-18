// The hash written into api/share.js's first line, over the source files it was
// built from. Shared by scripts/build-api.mjs and src/server/apiBundle.test.ts.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** @param {string[]} paths  Project-relative paths, in order. */
export function apiSourceHash(paths) {
  const hash = createHash('sha256');
  for (const path of paths) hash.update(path).update('\0').update(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'));
  return hash.digest('hex').slice(0, 16);
}
