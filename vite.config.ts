import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Screen tests can pass 5 seconds when `npm run check` runs everything at once.
    testTimeout: 15_000,
  },
});
