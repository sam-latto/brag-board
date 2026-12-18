// Builds src/server/vercelShare.ts into one plain file, api/share.js, for Vercel.
// Vercel runs files in api/ as they are, and can't follow this project's
// TypeScript imports, so the bundle is committed. Run after changing anything it
// lists in its first line; a test (src/server/apiBundle.test.ts) checks it's current.
import { writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { build } from 'vite';
import { apiSourceHash } from './apiSourceHash.mjs';

const root = process.cwd();
const result = await build({
  configFile: false,
  logLevel: 'warn',
  build: {
    ssr: 'src/server/vercelShare.ts',
    write: false,
    minify: false,
    rollupOptions: { output: { format: 'es', entryFileNames: 'share.js' } },
  },
});
const chunk = [result].flat()[0].output.find((o) => o.type === 'chunk' && o.isEntry);
const sources = chunk.moduleIds
  .map((id) => relative(root, id).replaceAll('\\', '/'))
  .filter((path) => path.startsWith('src/'))
  .sort();

const header = `// Built by \`npm run build:api\` from ${sources.join(', ')} (source ${apiSourceHash(sources)}). Don't edit.\n`;
writeFileSync('api/share.js', header + chunk.code);
console.log(`api/share.js built from ${sources.length} files`);
