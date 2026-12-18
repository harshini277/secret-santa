import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: path.resolve(__dirname, '..'),
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['frontend/src/features/wishlist/__tests__/**/*.test.{ts,tsx}'],
    setupFiles: [path.resolve(__dirname, 'vitest.setup.ts')],
  },
});
