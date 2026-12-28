import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'docs', 'api/share.js', 'dashboard/output'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Config, scripts and tests run in Node (tests in jsdom, which has both).
    files: ['vite.config.ts', 'scripts/**/*.mjs', '**/*.test.{ts,tsx}', 'src/test/**', 'supabase/tests/**'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['scripts/**/*.mjs', 'dashboard/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['dashboard/page.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.browser },
  },
);
